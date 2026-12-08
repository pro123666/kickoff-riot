// Kickoff Riot — world simulation. Pure logic: positions, velocities, ball
// physics, keepers, steals, clock, phases. It emits event bitmasks; it never
// touches sound, particles or the screen (main.js does that from events).
// Everything is deterministic for a given (seed, step sequence).
const KR_EVENT = {
  GOAL: 1, KICK: 2, SHOT: 4, SAVE: 8, POST: 16, STEAL: 32, DASH: 64,
  WHISTLE: 128, TICK: 256, FULLTIME: 512, CATCH: 1024, BOUNCE: 2048, PASS: 4096,
};

function krCreateWorld(seed) {
  const rng = krRandom(seed);
  const CFG = KR_CFG;
  const P = CFG.PITCH;
  const CX = P.x + P.w / 2;
  const CY = P.y + P.h / 2;

  // ---- state -------------------------------------------------------------
  const state = {
    phase: 'kickoff',          // kickoff | play | goal | fulltime
    phaseT: 0,
    clock: CFG.MATCH_SECONDS,
    lastTick: -1,
    score: [0, 0],
    stats: { shots: [0, 0], saves: [0, 0], possession: [0, 0] },
    ball: { x: CX, y: CY, vx: 0, vy: 0, owner: -1, lastTouch: 0, pickupLock: 0 },
    players: [],
    user: null,
    kickoffTeam: 0,
    lastGoal: null,
  };

  function mkPlayer(team, num, slot, keeper) {
    return {
      team: team, num: num, slot: slot, keeper: !!keeper, user: false,
      x: CX, y: CY, vx: 0, vy: 0, fx: CFG.TEAMS[team].dir, fy: 0,
      stun: 0, dashT: 0, dashCd: 0, prevDashT: 0, role: 'anchor', think: 0,
      diveT: 0, diveX: 0, diveY: 0, diveCd: 0, holdT: 0, reactT: -1,
      homeX: CX, homeY: CY,
    };
  }

  // Anchor offsets for field players (keeper slot computed separately).
  function anchorHome(team, slot) {
    if (slot === 0) {
      return { x: team === 0 ? P.x + CFG.KEEPER.lineOff : P.x + P.w - CFG.KEEPER.lineOff, y: CY };
    }
    const a = CFG.ANCHORS[slot - 1] || CFG.USER_ANCHOR;
    const d = CFG.TEAMS[team].dir;
    // Mirror anchors 180 degrees for team 1 (rotate the offset vector).
    return { x: CX + a[0] * d, y: CY + a[1] * d };
  }

  function spawnPositions() {
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      const h = anchorHome(p.team, p.slot);
      p.homeX = h.x;
      p.homeY = h.y;
      p.x = h.x; p.y = h.y;
      p.vx = 0; p.vy = 0;
      p.fx = CFG.TEAMS[p.team].dir; p.fy = 0;
      p.stun = 0; p.dashT = 0; p.dashCd = 0; p.diveT = 0; p.diveCd = 0; p.holdT = 0;
      p.reactT = -1;
      p.role = 'anchor';
      p.think = rng() * CFG.AI.think;
    }
  }

  function buildTeams() {
    state.players.length = 0;
    for (let t = 0; t < 2; t++) {
      const nums = CFG.NUMBERS[t];
      for (let s = 0; s < 5; s++) {
        const p = mkPlayer(t, nums[s], s, s === 0);
        if (t === 0 && s === 4) { p.user = true; state.user = p; }
        state.players.push(p);
      }
    }
  }

  function resetMatch() {
    state.score[0] = 0; state.score[1] = 0;
    state.clock = CFG.MATCH_SECONDS;
    state.lastTick = -1;
    state.stats.shots[0] = 0; state.stats.shots[1] = 0;
    state.stats.saves[0] = 0; state.stats.saves[1] = 0;
    state.stats.possession[0] = 0; state.stats.possession[1] = 0;
    state.lastGoal = null;
    state.kickoffTeam = 0;
    state.whistlePending = true;
    resetKickoff();
  }

  function resetKickoff() {
    spawnPositions();
    const b = state.ball;
    b.x = CX; b.y = CY; b.vx = 0; b.vy = 0;
    b.owner = -1; b.lastTouch = 0; b.pickupLock = 0.35;
    state.phase = 'kickoff';
    state.phaseT = CFG.KICKOFF_TIME;
  }

  buildTeams();
  resetMatch();

  // ---- helpers -----------------------------------------------------------
  function anchorTarget(p) {
    const b = state.ball;
    const d = CFG.TEAMS[p.team].dir;
    let sx = (b.x - CX) * CFG.AI.shiftX;
    let sy = (b.y - CY) * CFG.AI.shiftY;
    let push = 0;
    if (b.owner >= 0) {
      const ot = state.players[b.owner].team;
      push = ot === p.team ? CFG.AI.attackPush : -CFG.AI.defendPull;
    }
    const m = CFG.PLAYER.r + 6;
    return {
      x: Math.max(P.x + m, Math.min(P.x + P.w - m, p.homeX + sx + push * d * (p.keeper ? 0.4 : 1))),
      y: Math.max(P.y + m, Math.min(P.y + P.h - m, p.homeY + sy * (p.keeper ? 0.5 : 1))),
    };
  }

  function movePlayer(p, ctl, dt) {
    const pl = CFG.PLAYER;
    if (p.stun > 0) {
      p.stun -= dt;
      p.vx *= Math.max(0, 1 - 6 * dt);
      p.vy *= Math.max(0, 1 - 6 * dt);
    } else if (p.diveT > 0) {
      p.diveT -= dt;
      p.vx = p.diveX * CFG.KEEPER.diveSpeed;
      p.vy = p.diveY * CFG.KEEPER.diveSpeed;
    } else {
      let tx = 0, ty = 0;
      const mx = ctl.mx || 0, my = ctl.my || 0;
      const len = Math.hypot(mx, my);
      if (len > 0.01) {
        let sp = pl.speed * (p.keeper ? CFG.KEEPER.speed / pl.speed : 1);
        if (p.dashT > 0) { sp = pl.dashSpeed; p.dashT -= dt; }
        tx = (mx / len) * sp;
        ty = (my / len) * sp;
        p.fx = mx / len; p.fy = my / len;
        if (ctl.dash && p.dashCd <= 0 && p.keeper !== true) {
          p.dashT = pl.dashTime;
          p.dashCd = pl.dashCd;
        }
      } else if (p.dashT > 0) {
        p.dashT -= dt;
        tx = p.fx * pl.dashSpeed;
        ty = p.fy * pl.dashSpeed;
      }
      if (p.dashCd > 0) p.dashCd -= dt;
      const k = Math.min(1, pl.accel * dt);
      p.vx += (tx - p.vx) * k;
      p.vy += (ty - p.vy) * k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const r = pl.r;
    if (p.x < P.x + r) { p.x = P.x + r; p.vx = Math.abs(p.vx) * 0.3; }
    if (p.x > P.x + P.w - r) { p.x = P.x + P.w - r; p.vx = -Math.abs(p.vx) * 0.3; }
    if (p.y < P.y + r) { p.y = P.y + r; p.vy = Math.abs(p.vy) * 0.3; }
    if (p.y > P.y + P.h - r) { p.y = P.y + P.h - r; p.vy = -Math.abs(p.vy) * 0.3; }
  }

  function separate() {
    const pl = state.players;
    const minD = CFG.PLAYER.sep;
    for (let i = 0; i < pl.length; i++) {
      for (let j = i + 1; j < pl.length; j++) {
        const a = pl[i], b = pl[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD || d < 0.001) continue;
        if (a.keeper && b.keeper) continue;
        const push = (minD - d) / 2;
        dx /= d; dy /= d;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }

  function assignRoles() {
    const b = state.ball;
    for (let t = 0; t < 2; t++) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (p.team !== t || p.keeper) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < bd) { bd = d; best = i; }
      }
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (p.team !== t || p.keeper) continue;
        p.role = (i === best) ? 'chaser' : 'anchor';
      }
    }
  }

  // Exposed world object (step + keeper logic appended below).
  const world = {
    rng: rng, state: state, CFG: CFG,
    CX: CX, CY: CY,
    resetMatch: resetMatch, resetKickoff: resetKickoff,
    anchorTarget: anchorTarget, movePlayer: movePlayer,
    separate: separate, assignRoles: assignRoles,
    attackGoal: function (team) {
      return { x: team === 0 ? P.x + P.w + 6 : P.x - 6, y: CY };
    },
  };
  krWorldStepPart(world);
  return world;
}

// ---- world.js part 2: step loop, ball physics, keeper, steals, goals -----
function krWorldStepPart(world) {
  const CFG = KR_CFG;
  const P = CFG.PITCH;
  const CX = world.CX, CY = world.CY;
  const state = world.state;
  const rng = world.rng;
  const mouthHalf = CFG.GOAL.mouth / 2;
  const keeperIdx = [0, 5]; // team 0 slot 0 → players[0], team 1 slot 0 → players[5]

  const ZERO = { mx: 0, my: 0, dash: false, shoot: false, pass: false, aimX: CX, aimY: CY };
  const scratch = { mx: 0, my: 0, dash: false, shoot: false, pass: false, aimX: CX, aimY: CY };
  // per-player AI control objects
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    p.ctl = { mx: 0, my: 0, dash: false, shoot: false, pass: false, aimX: CX, aimY: CY };
    p.kctl = { mx: 0, my: 0, dash: false, shoot: false, pass: false, aimX: CX, aimY: CY };
  }
  state.whistlePending = true;

  function ballSpeed() {
    const b = state.ball;
    return Math.hypot(b.vx, b.vy);
  }

  function applyKick(from, aimX, aimY, speed, spread) {
    const b = state.ball;
    let dx = aimX - b.x, dy = aimY - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const a = Math.atan2(dy, dx) + (rng() - 0.5) * (spread || 0);
    b.vx = Math.cos(a) * speed;
    b.vy = Math.sin(a) * speed;
    b.owner = -1;
    b.lastTouch = from.team;
    b.pickupLock = CFG.CONTROL.pickupDelay;
    from.fx = dx / d;
    from.fy = dy / d;
  }

  function anchorCtl(p) {
    const a = world.anchorTarget(p);
    const dx = a.x - p.x, dy = a.y - p.y;
    const d = Math.hypot(dx, dy);
    scratch.mx = d > 6 ? dx / d : 0;
    scratch.my = d > 6 ? dy / d : 0;
    scratch.dash = false;
    return scratch;
  }

  function goalScored(team) {
    state.score[team]++;
    const b = state.ball;
    state.lastGoal = { team: team, x: b.x, y: b.y };
    state.phase = 'goal';
    state.phaseT = CFG.GOAL_TIME;
    state.kickoffTeam = 1 - team;
    return KR_EVENT.GOAL | KR_EVENT.WHISTLE;
  }

  function postCollide(px, py) {
    const b = state.ball;
    const dx = b.x - px, dy = b.y - py;
    const d = Math.hypot(dx, dy);
    const minD = CFG.BALL.r + CFG.GOAL.postR;
    if (d < minD && d > 0.001) {
      const nx = dx / d, ny = dy / d;
      b.x = px + nx * minD;
      b.y = py + ny * minD;
      const dot = b.vx * nx + b.vy * ny;
      b.vx = (b.vx - 2 * dot * nx) * CFG.BALL.postKick;
      b.vy = (b.vy - 2 * dot * ny) * CFG.BALL.postKick;
      return KR_EVENT.POST;
    }
    return 0;
  }

  function keeperContact(ev) {
    const b = state.ball;
    for (let t = 0; t < 2; t++) {
      const k = state.players[keeperIdx[t]];
      const diving = k.diveT > 0;
      const reach = (diving ? CFG.KEEPER.reach : CFG.PLAYER.r + 4) + CFG.BALL.r;
      const d = Math.hypot(k.x - b.x, k.y - b.y);
      if (d >= reach || b.owner >= 0) continue;
      if (diving && k.diveCd > 0 && k.diveT <= 0) continue;
      const sp = ballSpeed();
      if (sp < CFG.KEEPER.holdSpeed) {
        // caught
        b.owner = keeperIdx[t];
        b.vx = 0; b.vy = 0;
        k.holdT = CFG.KEEPER.hold;
        k.diveT = 0;
        if (sp > 240) { state.stats.saves[t]++; ev |= KR_EVENT.SAVE; }
        ev |= KR_EVENT.CATCH;
      } else {
        // parry clear
        const nx = (b.x - k.x) / (d || 1), ny = (b.y - k.y) / (d || 1);
        b.vx = nx * sp * 0.45 + (rng() - 0.5) * 90;
        b.vy = ny * sp * 0.45 + (rng() - 0.5) * 90;
        b.x = k.x + nx * reach;
        b.y = k.y + ny * reach;
        b.pickupLock = 0.2;
        state.stats.saves[t]++;
        ev |= KR_EVENT.SAVE;
      }
    }
    return ev;
  }

  function keeperStep(p, dt) {
    const b = state.ball;
    const ki = state.players.indexOf(p);
    const lineX = p.team === 0 ? P.x + CFG.KEEPER.lineOff : P.x + P.w - CFG.KEEPER.lineOff;
    const c = p.kctl;
    c.mx = 0; c.my = 0; c.dash = false; c.shoot = false; c.pass = false;
    if (p.diveCd > 0) p.diveCd -= dt;

    if (b.owner === ki) {
      p.x += (lineX - p.x) * Math.min(1, 4 * dt);
      p.y += (CY - p.y) * Math.min(1, 4 * dt);
      p.holdT -= dt;
      if (p.holdT <= 0) {
        // clearance to the most advanced teammate
        const dir = CFG.TEAMS[p.team].dir;
        let best = null, bf = -1e9;
        for (let i = 0; i < state.players.length; i++) {
          const q = state.players[i];
          if (q.team !== p.team || q.keeper) continue;
          const f = q.x * dir;
          if (f > bf) { bf = f; best = q; }
        }
        let tx = CX + dir * 520, ty = CY + (rng() - 0.5) * 260;
        if (best) { tx = best.x + best.vx * 0.3; ty = best.y + best.vy * 0.3; }
        applyKick(p, tx, ty, 640, 0.24);
        ev2 = KR_EVENT.KICK;
      }
      return;
    }

    if (p.diveT > 0) { return; } // movePlayer integrates the dive

    // positioning: angle play — the keeper stands on the ball↔goal-centre
    // line so it narrows the shooting angle instead of just tracking b.y.
    const goalX = p.team === 0 ? P.x : P.x + P.w;
    const dgx = b.x - goalX, dgy = b.y - CY;
    const dgl = Math.hypot(dgx, dgy) || 1;
    const off = Math.min(CFG.KEEPER.lineOff + 16, dgl * 0.45);
    let tx = goalX + (dgx / dgl) * off;
    let ty = CY + (dgy / dgl) * off;
    ty = Math.max(CY - mouthHalf - 4, Math.min(CY + mouthHalf + 4, ty));
    tx = Math.max(P.x - 8, Math.min(P.x + P.w + 8, tx));
    // rush the carrier inside the box
    const carrier = b.owner >= 0 ? state.players[b.owner] : null;
    if (carrier && carrier.team !== p.team) {
      const depth = CFG.BOX.depth + 20;
      const inBox = p.team === 0 ? carrier.x < P.x + depth : carrier.x > P.x + P.w - depth;
      if (inBox && Math.abs(carrier.y - CY) < CFG.BOX.height / 2 + 30) {
        tx = carrier.x; ty = carrier.y;
      }
    }
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 3) { c.mx = dx / d; c.my = dy / d; }

    // dive trigger: fast loose ball heading for this goal, gated by a small
    // seeded reaction delay — a screamer can wrong-foot the keeper, and the
    // keeper gets a second look at slower shots as the ball nears the line.
    const sp = ballSpeed();
    const towardGoal = b.owner < 0 && ((p.team === 0 && b.vx < -60) || (p.team === 1 && b.vx > 60));
    const onTarget = towardGoal && sp > 300;
    if (onTarget) {
      if (p.reactT < 0) p.reactT = 0.05 + rng() * 0.13; // react once per shot
      else if (p.reactT > 0) p.reactT -= dt;
      if (p.reactT <= 0 && p.diveCd <= 0 && sp > 220) {
        const tLine = Math.abs((lineX - b.x) / (b.vx || 0.001));
        if (tLine < 0.6) {
          const py = b.y + b.vy * tLine;
          const dyv = py - p.y;
          if (Math.abs(dyv) < 170) {
            const ddx = lineX - p.x, ddy = py - p.y;
            const dd = Math.hypot(ddx, ddy) || 1;
            p.diveX = ddx / dd; p.diveY = ddy / dd;
            p.diveT = CFG.KEEPER.diveTime;
            p.diveCd = CFG.KEEPER.diveCd;
            p.reactT = -1;
          }
        }
      }
    } else if (b.owner >= 0 || sp < 160 || !towardGoal) {
      p.reactT = -1; // shot over — re-arm for the next one
    }
  }
  let ev2 = 0;

  function pickupAndSteal(dt) {
    let ev = 0;
    const b = state.ball;
    if (b.owner >= 0) {
      const o = state.players[b.owner];
      for (let i = 0; i < state.players.length; i++) {
        const q = state.players[i];
        if (q.team === o.team || q.stun > 0) continue;
        const d = Math.hypot(q.x - b.x, q.y - b.y);
        if (d < CFG.CONTROL.radius - 6) {
          const qs = Math.hypot(q.vx, q.vy);
          const os = Math.hypot(o.vx, o.vy);
          if (qs > os + 60 || o.stun > 0 || q.dashT > 0) {
            o.stun = CFG.PLAYER.stunTime;
            b.owner = i;
            b.lastTouch = q.team;
            b.pickupLock = CFG.CONTROL.pickupDelay;
            ev |= KR_EVENT.STEAL;
            break;
          }
        }
      }
    } else if (b.pickupLock <= 0 && ballSpeed() < 520) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < state.players.length; i++) {
        const q = state.players[i];
        if (q.stun > 0) continue;
        const d = Math.hypot(q.x - b.x, q.y - b.y);
        if (d < CFG.CONTROL.radius && d < bd) { bd = d; best = i; }
      }
      if (best >= 0) {
        b.owner = best;
        b.lastTouch = state.players[best].team;
      }
    }
    return ev;
  }

  function updateBall(dt) {
    let ev = 0;
    const b = state.ball;
    const pl = CFG.PLAYER, bl = CFG.BALL;

    if (b.owner >= 0) {
      const o = state.players[b.owner];
      if (o.stun > 0) {
        b.owner = -1;
        b.pickupLock = 0.2;
        b.vx = o.vx * 0.4;
        b.vy = o.vy * 0.4;
      } else {
        const sp = Math.hypot(o.vx, o.vy);
        const fx = sp > 5 ? o.vx / sp : o.fx;
        const fy = sp > 5 ? o.vy / sp : o.fy;
        const lead = pl.r + bl.r + CFG.CONTROL.dribble * 0.55;
        const tp = {
          x: Math.max(P.x + bl.r, Math.min(P.x + P.w - bl.r, o.x + fx * lead)),
          y: Math.max(P.y + bl.r, Math.min(P.y + P.h - bl.r, o.y + fy * lead)),
        };
        const f = Math.min(1, CFG.CONTROL.spring * dt);
        const px = b.x, py = b.y;
        b.x += (tp.x - b.x) * f;
        b.y += (tp.y - b.y) * f;
        b.vx = (b.x - px) / dt;
        b.vy = (b.y - py) / dt;
        state.stats.possession[o.team] += dt;
      }
    }

    if (b.owner < 0) {
      const damp = Math.max(0, 1 - bl.fric * dt * 0.55);
      b.vx *= damp; b.vy *= damp;
      const sp = ballSpeed();
      if (sp > bl.maxSpeed) { b.vx *= bl.maxSpeed / sp; b.vy *= bl.maxSpeed / sp; }
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const inMouthY = Math.abs(b.y - CY) < mouthHalf;
      let bounced = false;
      // boards (top/bottom always; sides bounce unless inside the mouth)
      if (b.x - bl.r < P.x && !inMouthY) { b.x = P.x + bl.r; b.vx = Math.abs(b.vx) * bl.bounce; bounced = true; }
      if (b.x + bl.r > P.x + P.w && !inMouthY) { b.x = P.x + P.w - bl.r; b.vx = -Math.abs(b.vx) * bl.bounce; bounced = true; }
      if (b.y - bl.r < P.y) { b.y = P.y + bl.r; b.vy = Math.abs(b.vy) * bl.bounce; bounced = true; }
      if (b.y + bl.r > P.y + P.h) { b.y = P.y + P.h - bl.r; b.vy = -Math.abs(b.vy) * bl.bounce; bounced = true; }
      if (bounced) ev |= KR_EVENT.BOUNCE;

      // goal areas
      if (b.x < P.x && inMouthY) {
        if (state.phase === 'play' && b.x < P.x - bl.r * 0.5) {
          ev |= goalScored(1);
        }
        const back = P.x - CFG.GOAL.depth + bl.r;
        if (b.x < back) { b.x = back; b.vx = Math.abs(b.vx) * 0.25; b.vy *= 0.5; }
        const top = CY - mouthHalf + bl.r, bot = CY + mouthHalf - bl.r;
        if (b.y < top) { b.y = top; b.vy = Math.abs(b.vy) * 0.3; }
        if (b.y > bot) { b.y = bot; b.vy = -Math.abs(b.vy) * 0.3; }
      } else if (b.x < P.x) {
        b.x = P.x + bl.r; b.vx = Math.abs(b.vx) * bl.bounce;
      }
      if (b.x > P.x + P.w && inMouthY) {
        if (state.phase === 'play' && b.x > P.x + P.w + bl.r * 0.5) {
          ev |= goalScored(0);
        }
        const back = P.x + P.w + CFG.GOAL.depth - bl.r;
        if (b.x > back) { b.x = back; b.vx = -Math.abs(b.vx) * 0.25; b.vy *= 0.5; }
        const top = CY - mouthHalf + bl.r, bot = CY + mouthHalf - bl.r;
        if (b.y < top) { b.y = top; b.vy = Math.abs(b.vy) * 0.3; }
        if (b.y > bot) { b.y = bot; b.vy = -Math.abs(b.vy) * 0.3; }
      } else if (b.x > P.x + P.w) {
        b.x = P.x + P.w - bl.r; b.vx = -Math.abs(b.vx) * bl.bounce;
      }

      // posts
      ev |= postCollide(P.x, CY - mouthHalf);
      ev |= postCollide(P.x, CY + mouthHalf);
      ev |= postCollide(P.x + P.w, CY - mouthHalf);
      ev |= postCollide(P.x + P.w, CY + mouthHalf);

      ev |= keeperContact(ev);
      ev |= pickupAndSteal(dt);
    }
    if (b.pickupLock > 0) b.pickupLock -= dt;
    return ev;
  }

  function aiThink(dt) {
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (p.keeper || p.user) continue;
      p.think -= dt;
      if (p.think > 0) continue;
      p.think += CFG.AI.think + rng() * 0.06;
      const c = p.ctl;
      KR_AI.brain(world, p, c);
      if (state.ball.owner === i) {
        if (c.shoot) {
          const b = state.ball;
          const dx = c.aimX - b.x, dy = c.aimY - b.y;
          const d = Math.hypot(dx, dy) || 1;
          if (c.pass) {
            applyKick(p, c.aimX, c.aimY, CFG.PASS.speed, 0.08);
            ev2 |= KR_EVENT.PASS | KR_EVENT.KICK;
          } else {
            const power = Math.max(CFG.SHOOT.minSpeed, Math.min(CFG.SHOOT.maxSpeed, d * 1.9));
            applyKick(p, c.aimX, c.aimY, power, CFG.SHOOT.spread);
            state.stats.shots[p.team]++;
            ev2 |= KR_EVENT.SHOT;
          }
          c.shoot = false; c.pass = false;
        }
      } else {
        c.shoot = false; c.pass = false;
      }
    }
  }

  function applyUserActions(uc) {
    const b = state.ball;
    if (b.owner < 0) return 0;
    const o = state.players[b.owner];
    if (!o.user || !uc.shoot) return 0;
    const dx = uc.aimX - b.x, dy = uc.aimY - b.y;
    const d = Math.hypot(dx, dy) || 1;
    if (uc.pass) {
      applyKick(o, uc.aimX, uc.aimY, CFG.PASS.speed, 0.08);
      return KR_EVENT.PASS | KR_EVENT.KICK;
    }
    const power = Math.max(CFG.SHOOT.minSpeed, Math.min(CFG.SHOOT.maxSpeed, d * 1.9));
    applyKick(o, uc.aimX, uc.aimY, power, CFG.SHOOT.spread);
    state.stats.shots[0]++;
    return KR_EVENT.SHOT;
  }

  // main step
  world.step = function (dt, controls) {
    let ev = 0;
    if (state.whistlePending) { ev |= KR_EVENT.WHISTLE; state.whistlePending = false; }
    ev2 = 0;

    if (state.phase === 'kickoff' || state.phase === 'goal') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.phase === 'goal') world.resetKickoff();
        else state.phase = 'play';
      }
    }

    if (state.phase === 'play') {
      state.clock -= dt;
      const sec = Math.ceil(state.clock);
      if (state.clock <= 5.0 && state.clock > 0 && sec !== state.lastTick) {
        state.lastTick = sec;
        ev |= KR_EVENT.TICK;
      }
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = 'fulltime';
        ev |= KR_EVENT.WHISTLE | KR_EVENT.FULLTIME;
      }
    }

    const uc = {
      mx: controls.mx || 0, my: controls.my || 0, dash: !!controls.dash,
      shoot: !!controls.shoot, pass: !!controls.pass,
      aimX: controls.aimX || CX, aimY: controls.aimY || CY,
    };

    aiThink(dt);
    ev |= ev2; ev2 = 0;

    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (p.keeper) {
        keeperStep(p, dt);
        ev |= ev2; ev2 = 0;
        if (p.diveT > 0 || p.stun > 0) world.movePlayer(p, ZERO, dt);
        else world.movePlayer(p, p.kctl, dt);
      } else if (p.user && state.phase === 'play') {
        world.movePlayer(p, uc, dt);
      } else if (state.phase === 'play') {
        world.movePlayer(p, p.ctl, dt);
      } else {
        world.movePlayer(p, anchorCtl(p), dt);
      }
      if (p.dashT > 0 && p.prevDashT <= 0) ev |= KR_EVENT.DASH;
      p.prevDashT = p.dashT;
    }

    ev |= applyUserActions(uc);
    world.separate();
    world.assignRoles();
    ev |= updateBall(dt);
    return ev;
  };
}
