// Kickoff Riot — main: boot, game loop, event → sound/fx wiring, screens.
// Shot mode (?shot=name&seed=N) fast-forwards a world with krStageShot and
// paints it twice, then sets window.__shotReady — no input, no rAF, so
// captured frames are exact. Game mode runs a fixed 1/60 s accumulator loop.
(function () {
  const CFG = KR_CFG;
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const renderer = krCreateRenderer(canvas);
  const input = krCreateInput(canvas, renderer.toLogical);

  const qs = new URLSearchParams(location.search);
  const shotName = (qs.get('shot') || '').toLowerCase();
  let seed = parseInt(qs.get('seed'), 10);
  if (!Number.isFinite(seed)) seed = ((Date.now() & 0xffffff) ^ 0x5eed) >>> 0;
  seed = seed >>> 0;

  const fxRng = krRandom((seed ^ 0x51edbee) >>> 0);
  const world = krCreateWorld(seed);
  const state = world.state;

  function winsCount() {
    try {
      const v = parseInt(localStorage.getItem(CFG.WINS_KEY) || '0', 10);
      return Number.isFinite(v) ? v : 0;
    } catch (e) { return 0; }
  }
  function saveWins(n) {
    try { localStorage.setItem(CFG.WINS_KEY, String(n)); } catch (e) {}
  }
  function winsLine() {
    const w = winsCount();
    return w > 0 ? 'Your riot record: ' + w + ' win' + (w === 1 ? '' : 's') : '';
  }

  // snapshot for the screenshot harness
  window.__kr = {
    seed: seed,
    shot: shotName || null,
    getState: function () {
      const b = state.ball;
      const u = state.user;
      return {
        phase: state.phase,
        clock: state.clock,
        score: [state.score[0], state.score[1]],
        ball: { x: b.x, y: b.y, vx: b.vx, vy: b.vy, owner: b.owner },
        user: u ? { x: u.x, y: u.y, num: u.num } : null,
        players: state.players.length,
        stats: { shots: state.stats.shots.slice(), saves: state.stats.saves.slice() },
      };
    },
  };

  function announce(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  // ---- shot mode ----------------------------------------------------------
  if (shotName) {
    let res;
    try {
      res = krStageShot(shotName, seed);
    } catch (e) {
      announce('shot staging failed: ' + e.message);
      window.__shotError = String(e && e.message || e);
      window.__shotReady = true;
      return;
    }
    const st = res.state;
    if (res.screen === 'goal' && st.lastGoal) {
      KR_FX.confettiBurst(st.lastGoal.x, st.lastGoal.y, 110, fxRng);
      KR_FX.confettiBurst(CFG.W / 2, 180, 50, fxRng);
      KR_FX.addFlash(0.45, 0.5);
    }
    if (res.screen === 'play' || res.screen === 'kickoff') {
      // a little grass around the ball so the frame is not sterile
      KR_FX.grassPuff(st.ball.x, st.ball.y, 0.7, 8, fxRng);
      // if the ball is in flight, pre-fill its trail so the frame shows one
      const sb = st.ball;
      const ssp = Math.hypot(sb.vx, sb.vy);
      if (sb.owner < 0 && ssp > 260) {
        const ux = sb.vx / ssp, uy = sb.vy / ssp;
        for (let i = 16; i >= 1; i--) {
          KR_FX.pushTrail(sb.x - ux * i * 7.5, sb.y - uy * i * 7.5);
        }
      }
    }
    const view = {
      menu: res.screen === 'menu',
      paused: false,
      time: 1.37,
      wins: winsLine(),
    };
    // two paints: the first primes layers, the second is the captured frame
    renderer.draw(st, view);
    renderer.draw(st, view);
    window.__shotReady = true;
    announce('Kickoff Riot — shot "' + shotName + '" ready (seed ' + seed + ')');
    return;
  }

  // ---- game mode ----------------------------------------------------------
  let screen = 'menu';       // menu | play
  let paused = false;
  let shootEdge = false;
  let dashEdge = false;
  let lastPhase = '';

  const ctl = { mx: 0, my: 0, shoot: false, dash: false, aimX: CFG.W / 2, aimY: CFG.H / 2 };

  function startMatch() {
    world.resetMatch();
    screen = 'play';
    paused = false;
    KR_AUDIO.unlock();
    KR_AUDIO.crowd(true);
    KR_AUDIO.ui();
    announce('Kick off! ' + CFG.TEAMS[0].name + ' vs ' + CFG.TEAMS[1].name + '. You are number 10.');
  }

  function handleActions(actions) {
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      if (a === 'mute') {
        const m = KR_AUDIO.toggleMute();
        if (!m) KR_AUDIO.crowd(true);
        announce(m ? 'Muted' : 'Sound on');
        continue;
      }
      if (a === 'pause') {
        if (screen === 'play' && state.phase !== 'fulltime') {
          paused = !paused;
          KR_AUDIO.crowd(!paused);
          announce(paused ? 'Paused' : 'Resumed');
        }
        continue;
      }
      if (a === 'confirm') {
        if (screen === 'menu') startMatch();
        else if (state.phase === 'fulltime') {
          world.resetMatch();
          KR_AUDIO.crowd(true);
          KR_AUDIO.ui();
          announce('Rematch. Kick off!');
        }
        continue;
      }
      if (a === 'shoot') shootEdge = true;
      if (a === 'dash') dashEdge = true;
    }
  }

  function handleEvents(ev, dt) {
    const b = state.ball;
    if (ev & KR_EVENT.GOAL) {
      KR_AUDIO.roar();
      KR_AUDIO.goalHorn();
      const g = state.lastGoal;
      if (g) {
        KR_FX.confettiBurst(g.x, g.y, 90, fxRng);
        KR_FX.confettiBurst(CFG.W / 2, 200, 40, fxRng);
      }
      KR_FX.addFlash(0.5, 0.45);
      KR_FX.addShake(9, 0.5);
      announce('GOAL! ' + CFG.TEAMS[state.lastGoal.team].name + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + CFG.TEAMS[state.lastGoal.team === 0 ? 1 : 0].name);
    }
    if (ev & KR_EVENT.WHISTLE) KR_AUDIO.whistle(!!(ev & KR_EVENT.FULLTIME));
    if (ev & KR_EVENT.FULLTIME) {
      KR_AUDIO.fullTime();
      KR_AUDIO.crowd(false);
      if (state.score[0] > state.score[1]) saveWins(winsCount() + 1);
      const res = state.score[0] > state.score[1] ? 'You win!'
        : state.score[1] > state.score[0] ? 'VOLT FC takes it.' : 'Draw.';
      announce('Full time. ' + state.score[0] + ' - ' + state.score[1] + '. ' + res + ' Press Enter for a rematch.');
    }
    if (ev & KR_EVENT.SHOT) {
      KR_AUDIO.shot();
      KR_FX.grassPuff(b.x, b.y, Math.atan2(b.vy, b.vx) + Math.PI, 7, fxRng);
    }
    if (ev & KR_EVENT.PASS) KR_AUDIO.pass();
    else if (ev & KR_EVENT.KICK) KR_AUDIO.kick(0.6);
    if (ev & KR_EVENT.SAVE) {
      KR_AUDIO.save();
      KR_FX.sparks(b.x, b.y, 10, fxRng, '#a5d8ff');
      KR_FX.addShake(4, 0.2);
    }
    if (ev & KR_EVENT.CATCH) KR_AUDIO.kick(0.3);
    if (ev & KR_EVENT.POST) {
      KR_AUDIO.post();
      KR_FX.sparks(b.x, b.y, 8, fxRng, '#fff3bf');
      KR_FX.addShake(6, 0.25);
    }
    if (ev & KR_EVENT.STEAL) {
      KR_AUDIO.steal();
      KR_FX.sparks(b.x, b.y, 8, fxRng, '#ffd43b');
    }
    if (ev & KR_EVENT.DASH) {
      KR_AUDIO.dash();
      const u = state.user;
      if (u) KR_FX.grassPuff(u.x, u.y, Math.atan2(u.vy, u.vx) + Math.PI, 6, fxRng);
    }
    if (ev & KR_EVENT.BOUNCE) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 140) KR_AUDIO.bounce(Math.min(1, sp / 700));
    }
    if (ev & KR_EVENT.TICK) KR_AUDIO.tick();
    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      if (state.phase === 'kickoff' && screen === 'play') announce('Kick off');
    }
  }

  function stepGame(dt) {
    const st = state;
    ctl.aimX = input.mouse.x;
    ctl.aimY = input.mouse.y;
    if (st.phase === 'play' && st.user) {
      const ax = input.axis();
      ctl.mx = ax.x;
      ctl.my = ax.y;
      ctl.shoot = shootEdge;
      ctl.dash = dashEdge;
    } else {
      ctl.mx = 0; ctl.my = 0; ctl.shoot = false; ctl.dash = false;
    }
    const ev = world.step(dt, ctl);
    shootEdge = false;
    dashEdge = false;
    handleEvents(ev, dt);
    // ball trail
    const b = st.ball;
    if (b.owner >= 0) KR_FX.clearTrail();
    else if (Math.hypot(b.vx, b.vy) > 220) KR_FX.pushTrail(b.x, b.y);
  }

  function stepAttract(dt) {
    KR_AI.autopilot(world, dt, ctl);
    ctl.shoot = false;
    ctl.dash = false;
    const ev = world.step(dt, ctl);
    handleEvents(ev, dt);
    const b = state.ball;
    if (b.owner >= 0) KR_FX.clearTrail();
    else if (Math.hypot(b.vx, b.vy) > 220) KR_FX.pushTrail(b.x, b.y);
  }

  let last = performance.now();
  let acc = 0;
  let clock = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > CFG.MAX_FRAME) dt = CFG.MAX_FRAME;
    if (dt < 0) dt = 0;
    acc += dt;
    clock += dt;

    const actions = input.drainActions();
    handleActions(actions);

    let stepped = 0;
    while (acc >= CFG.STEP && stepped < 8) {
      acc -= CFG.STEP;
      stepped++;
      if (paused) break;
      if (screen === 'menu') stepAttract(CFG.STEP);
      else stepGame(CFG.STEP);
    }
    if (stepped >= 8) acc = 0;

    KR_FX.update(dt);
    renderer.draw(state, {
      menu: screen === 'menu',
      paused: paused,
      time: clock,
      wins: winsLine(),
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && screen === 'play' && state.phase !== 'fulltime') {
      paused = true;
      KR_AUDIO.crowd(false);
    }
  });

  renderer.resize();
  announce('Kickoff Riot menu. Click or press Enter to start. WASD move, mouse aim, click shoot, Shift dash.');
  requestAnimationFrame(frame);
})();
