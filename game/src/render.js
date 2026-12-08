// Kickoff Riot — renderer. Everything is drawn on one canvas: a pre-rendered
// static layer (stands, crowd, boards, pitch, lines, goals) blitted each
// frame, then players, ball, particles and HUD on top. No images, no fonts
// beyond system fonts — the whole look is code so the game stays one folder.
function krCreateRenderer(canvas) {
  const CFG = KR_CFG;
  const W = CFG.W, H = CFG.H;
  const P = CFG.PITCH;
  const CX = P.x + P.w / 2, CY = P.y + P.h / 2;
  const mouthHalf = CFG.GOAL.mouth / 2;
  const ctx = canvas.getContext('2d');
  const S = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * S;
  canvas.height = H * S;

  let staticLayer = null;

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // ---- static layer ------------------------------------------------------
  function buildStatic() {
    const cv = document.createElement('canvas');
    cv.width = W * S;
    cv.height = H * S;
    const c = cv.getContext('2d');
    c.setTransform(S, 0, 0, S, 0, 0);
    const rng = krRandom(20261207);
    const C = CFG.COLORS;

    // background
    c.fillStyle = C.bg;
    c.fillRect(0, 0, W, H);

    // stands: dark bands with crowd dots around the pitch margin
    c.fillStyle = C.stands;
    c.fillRect(0, 0, W, H);
    const crowdCols = ['#2a3350', '#3a2f4d', '#243b4d', '#4d3a2f', '#31405c', '#3d3352', '#2c4457'];
    function crowdBand(x0, y0, x1, y1, n) {
      for (let i = 0; i < n; i++) {
        const x = x0 + rng() * (x1 - x0);
        const y = y0 + rng() * (y1 - y0);
        c.fillStyle = crowdCols[(rng() * crowdCols.length) | 0];
        const s = 1.6 + rng() * 1.8;
        c.fillRect(x, y, s, s);
        if (rng() < 0.06) { // occasional bright phone screen
          c.fillStyle = '#cdd6e8';
          c.fillRect(x, y, 1.4, 1.4);
        }
      }
    }
    crowdBand(0, 0, W, P.y - 34, 1400);
    crowdBand(0, P.y + P.h + 30, W, H, 700);
    crowdBand(0, P.y - 34, P.x - 26, P.y + P.h + 30, 380);
    crowdBand(P.x + P.w + 26, P.y - 34, W, P.y + P.h + 30, 380);

    // apron ring
    c.fillStyle = C.apron;
    c.fillRect(P.x - 26, P.y - 26, P.w + 52, P.h + 52);

    // ad boards around the ring (bottom + top flanks + sides)
    const boardTexts = ['RIOT COLA', 'VOLT ENERGY', 'KICKOFF RIOT', 'MAKE FUN', '90 MINUTES', 'ARCADE CUP'];
    function board(x, y, w, h, txt, alt) {
      c.fillStyle = alt ? C.boardB : C.boardA;
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(x, y, w, 2);
      if (txt && w > 60) {
        c.fillStyle = C.boardText;
        c.font = 'bold 9px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(txt, x + w / 2, y + h / 2 + 0.5);
      }
    }
    // bottom board run
    let bx = P.x - 26;
    let bi = 0;
    while (bx < P.x + P.w + 26 - 40) {
      const bw = Math.min(150, P.x + P.w + 26 - bx);
      board(bx, P.y + P.h + 6, bw, 18, boardTexts[bi % boardTexts.length], bi % 2 === 0);
      bx += bw + 4;
      bi++;
    }
    // top board flanks (keep the middle clear for the scoreboard)
    for (let s = 0; s < 2; s++) {
      const x0 = s === 0 ? P.x - 26 : CX + 180;
      const x1 = s === 0 ? CX - 180 : P.x + P.w + 26;
      let tx = x0;
      let ti = s * 3;
      while (tx < x1 - 40) {
        const bw = Math.min(140, x1 - tx);
        board(tx, P.y - 24, bw, 18, boardTexts[ti % boardTexts.length], ti % 2 === 0);
        tx += bw + 4;
        ti++;
      }
    }
    // side boards (coloured panels, no text — too narrow)
    for (let s = 0; s < 2; s++) {
      const x = s === 0 ? P.x - 24 : P.x + P.w + 6;
      for (let y = P.y + 40; y < P.y + P.h - 60; y += 120) {
        board(x, y, 18, 116, null, (y / 120 | 0) % 2 === 0);
      }
    }

    // pitch stripes
    const stripes = 8;
    const sw = P.w / stripes;
    for (let i = 0; i < stripes; i++) {
      c.fillStyle = i % 2 === 0 ? C.stripeA : C.stripeB;
      c.fillRect(P.x + i * sw, P.y, sw + 0.5, P.h);
    }
    // ---- layered grass: diagonal mow bands, wear patches, blades, vignette
    c.save();
    c.beginPath();
    c.rect(P.x, P.y, P.w, P.h);
    c.clip();
    // diagonal mow bands
    c.globalAlpha = 0.05;
    c.fillStyle = '#0a3d12';
    for (let i = -6; i < 15; i++) {
      c.save();
      c.translate(P.x + i * 128, P.y);
      c.rotate(-0.42);
      c.fillRect(0, -90, 50, P.h + 240);
      c.restore();
    }
    // wear patches around penalty spots, goal mouths and the centre circle
    c.globalAlpha = 0.09;
    const wears = [
      [P.x + 92, CY], [P.x + P.w - 92, CY],
      [P.x + 24, CY], [P.x + P.w - 24, CY],
      [CX, CY],
    ];
    for (let wI = 0; wI < wears.length; wI++) {
      const wx = wears[wI][0], wy = wears[wI][1];
      for (let i = 0; i < 4; i++) {
        const ox = (rng() - 0.5) * 92, oy = (rng() - 0.5) * 92;
        const pr = 15 + rng() * 26;
        c.fillStyle = rng() < 0.5 ? '#2b7a35' : '#5cb261';
        c.beginPath();
        c.ellipse(wx + ox, wy + oy, pr, pr * (0.5 + rng() * 0.4), rng() * 3.1, 0, 6.2832);
        c.fill();
      }
    }
    // grass blades: short vertical ticks
    c.globalAlpha = 0.05;
    for (let i = 0; i < 420; i++) {
      const x = P.x + rng() * P.w;
      const y = P.y + rng() * P.h;
      c.fillStyle = rng() < 0.55 ? '#d3f9d8' : '#0b3d12';
      c.fillRect(x, y, 1.1, 2.4 + rng() * 2.2);
    }
    c.globalAlpha = 1;
    c.restore();
    // pitch edge shading: flat concentric strokes (gradient dithering would
    // blow up the PNG size past the 256 KiB screenshot cap)
    for (let i = 0; i < 3; i++) {
      const inset = 3 + i * 7;
      c.strokeStyle = 'rgba(0,0,0,' + (0.055 - i * 0.015).toFixed(3) + ')';
      c.lineWidth = 7;
      c.strokeRect(P.x + inset, P.y + inset, P.w - inset * 2, P.h - inset * 2);
    }
    // lines
    c.strokeStyle = C.line;
    c.lineWidth = 2.4;
    c.strokeRect(P.x, P.y, P.w, P.h);
    // halfway line + centre circle + spot
    c.beginPath();
    c.moveTo(CX, P.y);
    c.lineTo(CX, P.y + P.h);
    c.stroke();
    c.beginPath();
    c.arc(CX, CY, CFG.CIRCLE_R, 0, 6.2832);
    c.stroke();
    c.beginPath();
    c.arc(CX, CY, 3, 0, 6.2832);
    c.fillStyle = C.line;
    c.fill();
    // boxes
    for (let s = 0; s < 2; s++) {
      const dir = s === 0 ? 1 : -1;
      const lx = s === 0 ? P.x : P.x + P.w;
      c.strokeRect(s === 0 ? lx : lx - CFG.BOX.depth, CY - CFG.BOX.height / 2, CFG.BOX.depth, CFG.BOX.height);
      c.strokeRect(s === 0 ? lx : lx - CFG.BOX6.depth, CY - CFG.BOX6.height / 2, CFG.BOX6.depth, CFG.BOX6.height);
      // penalty spot
      const px = lx + dir * 92;
      c.beginPath();
      c.arc(px, CY, 2.6, 0, 6.2832);
      c.fill();
      // penalty arc (only the part outside the box)
      c.beginPath();
      const arcStart = s === 0 ? -0.9 : Math.PI - 0.9;
      c.arc(px, CY, 62, s === 0 ? -1.05 : Math.PI - 1.05 + 2.1, s === 0 ? 1.05 : Math.PI + 1.05, s === 0);
      c.stroke();
      // corner arcs
      for (let t = 0; t < 2; t++) {
        const cx2 = s === 0 ? P.x : P.x + P.w;
        const cy2 = t === 0 ? P.y : P.y + P.h;
        c.beginPath();
        c.arc(cx2, cy2, CFG.CORNER_R, 0, 6.2832);
        c.save();
        c.beginPath();
        c.rect(s === 0 ? cx2 : cx2 - CFG.CORNER_R, t === 0 ? cy2 : cy2 - CFG.CORNER_R, CFG.CORNER_R, CFG.CORNER_R);
        c.clip();
        c.arc(cx2, cy2, CFG.CORNER_R, 0, 6.2832);
        c.stroke();
        c.restore();
      }
    }

    // goals: net box + posts
    for (let s = 0; s < 2; s++) {
      const gx = s === 0 ? P.x : P.x + P.w;
      const dir = s === 0 ? -1 : 1; // net extends outward
      const nx = gx + dir * CFG.GOAL.depth;
      // net interior
      c.fillStyle = 'rgba(10,14,20,0.55)';
      c.fillRect(Math.min(gx, nx), CY - mouthHalf, CFG.GOAL.depth, CFG.GOAL.mouth);
      // net grid
      c.strokeStyle = C.net;
      c.lineWidth = 0.8;
      for (let i = 1; i < 6; i++) {
        const x = gx + dir * (CFG.GOAL.depth / 6) * i;
        c.beginPath();
        c.moveTo(x, CY - mouthHalf);
        c.lineTo(x, CY + mouthHalf);
        c.stroke();
      }
      for (let i = 1; i < 7; i++) {
        const y = CY - mouthHalf + (CFG.GOAL.mouth / 7) * i;
        c.beginPath();
        c.moveTo(gx, y);
        c.lineTo(nx, y);
        c.stroke();
      }
      // goal frame
      c.strokeStyle = C.post;
      c.lineWidth = CFG.GOAL.postR;
      c.beginPath();
      c.moveTo(gx, CY - mouthHalf);
      c.lineTo(nx, CY - mouthHalf);
      c.lineTo(nx, CY + mouthHalf);
      c.lineTo(gx, CY + mouthHalf);
      c.stroke();
      // posts (circles the ball can hit)
      c.fillStyle = C.post;
      for (let t = -1; t <= 1; t += 2) {
        c.beginPath();
        c.arc(gx, CY + t * mouthHalf, CFG.GOAL.postR, 0, 6.2832);
        c.fill();
      }
    }

    staticLayer = cv;
  }
  buildStatic();

  function toLogical(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) * (W / r.width),
      y: (clientY - r.top) * (H / r.height),
    };
  }

  function resize() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  resize();
  window.addEventListener('resize', resize);

  // Part 2 (dynamic draw) is appended below.
  const api = {
    ctx: ctx, S: S, W: W, H: H, CX: CX, CY: CY,
    toLogical: toLogical, resize: resize,
    roundRect: roundRect,
    staticLayer: function () { return staticLayer; },
  };
  krRenderPart2(api);
  return api;
}

// ---- render.js part 2: dynamic draw, HUD, overlays -----------------------
function krRenderPart2(api) {
  const CFG = KR_CFG;
  const W = CFG.W, H = CFG.H;
  const P = CFG.PITCH;
  const CX = api.CX, CY = api.CY;
  const C = CFG.COLORS;
  const ctx = api.ctx;
  const S = api.S;
  const rr = api.roundRect;
  const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
  const shakeOut = { x: 0, y: 0 };

  function shadowText(txt, x, y, fill, font, align, shadowCol) {
    ctx.font = font;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = shadowCol || 'rgba(0,0,0,0.55)';
    ctx.fillText(txt, x + 2.5, y + 2.5);
    ctx.fillStyle = fill;
    ctx.fillText(txt, x, y);
  }

  function drawPlayer(p, t) {
    const team = CFG.TEAMS[p.team];
    const r = CFG.PLAYER.r;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 5, r * 0.95, r * 0.7, 0, 0, 6.2832);
    ctx.fill();
    // dive: stretched body along dive direction
    if (p.diveT > 0) {
      const a = Math.atan2(p.diveY, p.diveX);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = team.kitDark;
      ctx.beginPath();
      ctx.ellipse(6, 0, r * 1.5, r * 0.72, 0, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = team.kit;
      ctx.beginPath();
      ctx.ellipse(2, 0, r * 1.2, r * 0.6, 0, 0, 6.2832);
      ctx.fill();
      ctx.restore();
      // motion lines
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i += 2) {
        ctx.beginPath();
        ctx.moveTo(p.x - p.diveX * 20 + i * 6, p.y - p.diveY * 20 + i * 6);
        ctx.lineTo(p.x - p.diveX * 40 + i * 6, p.y - p.diveY * 40 + i * 6);
        ctx.stroke();
      }
    } else {
      // dash speed lines
      const sp = Math.hypot(p.vx, p.vy);
      if (p.dashT > 0 && sp > 100) {
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        const nx = p.vx / sp, ny = p.vy / sp;
        for (let i = -1; i <= 1; i += 2) {
          ctx.beginPath();
          ctx.moveTo(p.x - nx * 16 - ny * i * 7, p.y - ny * 16 + nx * i * 7);
          ctx.lineTo(p.x - nx * 34 - ny * i * 7, p.y - ny * 34 + nx * i * 7);
          ctx.stroke();
        }
      }
      // running feet: two alternating steps under the body. The phase comes
      // from the frame clock plus a per-player offset, so shot-mode frames
      // (fixed t) stay exact while live play reads as a stride.
      if (sp > 34) {
        const ph = t * (5.5 + sp * 0.02) + p.num * 1.93;
        const nx = p.vx / sp, ny = p.vy / sp;
        const pxn = -ny, pyn = nx;
        const stride = Math.min(7, 3 + sp * 0.011);
        const fa = Math.atan2(p.fy, p.fx);
        ctx.fillStyle = 'rgba(8,12,8,0.5)';
        for (let s = -1; s <= 1; s += 2) {
          const sw = Math.sin(ph + (s > 0 ? 0 : Math.PI));
          const fxp = p.x - nx * stride * sw * 0.6 + pxn * 5.5 * s;
          const fyp = p.y - ny * stride * sw * 0.6 + pyn * 5.5 * s;
          ctx.beginPath();
          ctx.ellipse(fxp, fyp, 3.4, 2.2, fa, 0, 6.2832);
          ctx.fill();
        }
      }
      // body
      ctx.fillStyle = p.keeper ? team.kitDark : team.kit;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // kit stripe
      ctx.fillStyle = p.keeper ? team.trim : team.kitDark;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, -0.5 + Math.atan2(p.fy, p.fx) + 1.6, -0.5 + Math.atan2(p.fy, p.fx) + 3.1);
      ctx.lineTo(p.x, p.y);
      ctx.fill();
      // number
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      // keeper gloves
      if (p.keeper) {
        ctx.fillStyle = team.trim;
        const ga = Math.atan2(p.fy, p.fx);
        for (let s = -1; s <= 1; s += 2) {
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(ga + s * 0.9) * (r + 3), p.y + Math.sin(ga + s * 0.9) * (r + 3), 4, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    // user ring
    if (p.user) {
      ctx.strokeStyle = C.userRing;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -t * 22;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 6.5, 0, 6.2832);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    // stun stars
    if (p.stun > 0) {
      ctx.fillStyle = '#ffe08a';
      for (let i = 0; i < 3; i++) {
        const a = t * 7 + (i * 6.2832) / 3;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * 12, p.y - r - 8 + Math.sin(a) * 3.5, 2, 0, 6.2832);
        ctx.fill();
      }
    }
  }

  function drawBall(t) {
    const b = world_state_ref.ball;
    const r = CFG.BALL.r;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2.5, b.y + 4, r * 0.95, r * 0.65, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = C.ball;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = C.ballSeam;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // seams rotate with travel distance
    const ang = (b.x * 0.06 + b.y * 0.045);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = ang + (i * 6.2832) / 3;
      ctx.moveTo(b.x + Math.cos(a) * r * 0.75, b.y + Math.sin(a) * r * 0.75);
      ctx.lineTo(b.x + Math.cos(a + 0.9) * r * 0.3, b.y + Math.sin(a + 0.9) * r * 0.3);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.2, 0, 6.2832);
    ctx.fillStyle = C.ballSeam;
    ctx.fill();
  }

  let world_state_ref = { ball: { x: CX, y: CY } };

  function panel(x, y, w, h) {
    ctx.fillStyle = C.hudPanel;
    rr(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = C.hudBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function clockText(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function drawHUD(state, t) {
    // scoreboard
    const sx = 320, sw = 480, sy = 8, sh = 56;
    panel(sx, sy, sw, sh);
    // team chips + names
    for (let s = 0; s < 2; s++) {
      const team = CFG.TEAMS[s];
      const x = s === 0 ? sx + 18 : sx + sw - 18;
      ctx.fillStyle = team.kit;
      rr(ctx, s === 0 ? x : x - 16, sy + sh / 2 - 8, 16, 16, 4);
      ctx.fill();
      ctx.fillStyle = C.hudText;
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = s === 0 ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(team.name, s === 0 ? x + 22 : x - 22, sy + sh / 2 + 1);
    }
    // score
    shadowText(state.score[0] + '  :  ' + state.score[1], sx + sw / 2, sy + sh / 2 + 1, '#ffffff', 'bold 28px ' + FONT);
    // clock panel
    const cx2 = sx + sw + 14;
    panel(cx2, sy, 128, sh);
    const low = state.clock <= 10 && state.phase === 'play';
    shadowText(clockText(state.clock), cx2 + 64, sy + sh / 2 + 1,
      low ? (Math.floor(t * 2) % 2 === 0 ? '#ff6b6b' : C.clock) : C.clock,
      'bold 26px ' + FONT);
    // dash meter
    const u = state.user;
    panel(sx - 156, sy, 142, sh);
    ctx.fillStyle = C.hudMuted;
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('DASH', sx - 142, sy + 16);
    const frac = u ? Math.max(0, Math.min(1, 1 - u.dashCd / CFG.PLAYER.dashCd)) : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, sx - 142, sy + 26, 114, 12, 6);
    ctx.fill();
    ctx.fillStyle = frac >= 1 ? C.userRing : '#74c0fc';
    rr(ctx, sx - 142, sy + 26, 114 * frac, 12, 6);
    ctx.fill();
    // bottom hint
    if (state.phase === 'play' || state.phase === 'kickoff') {
      ctx.fillStyle = 'rgba(154,164,178,0.75)';
      ctx.font = '12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('WASD / arrows move · mouse aim · click or Space shoot · right-click or Shift dash · P pause · M mute',
        W / 2, H - 12);
    }
  }

  function drawMenu(view) {
    ctx.fillStyle = 'rgba(6,8,12,0.74)';
    ctx.fillRect(0, 0, W, H);
    const t = view.time || 0;
    shadowText('KICKOFF RIOT', W / 2, 190, '#ffd43b', 'bold 76px ' + FONT, 'center', 'rgba(0,0,0,0.7)');
    shadowText('90 seconds of five-a-side arcade football', W / 2, 250, '#e9ecef', '20px ' + FONT);
    // controls
    const rows = [
      ['MOVE', 'WASD or arrow keys'],
      ['AIM', 'mouse'],
      ['SHOOT', 'left click or Space'],
      ['DASH', 'right click or Shift'],
      ['PAUSE / MUTE', 'P or Esc / M'],
    ];
    let y = 330;
    for (let i = 0; i < rows.length; i++) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd43b';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText(rows[i][0], W / 2 - 24, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ced4da';
      ctx.font = '16px ' + FONT;
      ctx.fillText(rows[i][1], W / 2 + 24, y);
      y += 32;
    }
    const blink = 0.55 + 0.45 * Math.sin(t * 4);
    ctx.globalAlpha = blink;
    shadowText('CLICK OR PRESS ENTER TO START', W / 2, 545, '#ffffff', 'bold 24px ' + FONT);
    ctx.globalAlpha = 1;
    if (view.wins) {
      ctx.fillStyle = '#9aa4b2';
      ctx.font = '14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(view.wins, W / 2, 590);
    }
    ctx.fillStyle = 'rgba(154,164,178,0.6)';
    ctx.font = '12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('RIOT FC vs VOLT FC · you are #10 in red · made for make.fun', W / 2, 692);
  }

  function drawOverlays(state, view) {
    const t = view.time || 0;
    if (state.phase === 'kickoff' && state.phaseT > 0 && !view.menu) {
      const a = Math.min(1, state.phaseT / 0.4);
      ctx.globalAlpha = a;
      shadowText('KICK OFF', W / 2, CY - 40, '#ffffff', 'bold 52px ' + FONT);
      ctx.globalAlpha = 1;
    }
    if (state.phase === 'goal' && state.lastGoal && !view.menu) {
      const team = CFG.TEAMS[state.lastGoal.team];
      const pulse = 1 + 0.06 * Math.sin(t * 14);
      ctx.save();
      ctx.translate(W / 2, CY - 60);
      ctx.scale(pulse, pulse);
      shadowText('GOAL!', 0, 0, team.kit, 'bold 96px ' + FONT, 'center', 'rgba(0,0,0,0.75)');
      ctx.restore();
      shadowText(team.name + ' SCORES', W / 2, CY + 16, '#ffffff', 'bold 26px ' + FONT);
      shadowText(state.score[0] + ' - ' + state.score[1], W / 2, CY + 52, '#ffd43b', 'bold 22px ' + FONT);
    }
    if (state.phase === 'fulltime' && !view.menu) {
      ctx.fillStyle = 'rgba(6,8,12,0.78)';
      ctx.fillRect(0, 0, W, H);
      const px = W / 2 - 300, py = 130, pw = 600, ph = 430;
      ctx.fillStyle = C.hudPanel;
      rr(ctx, px, py, pw, ph, 16);
      ctx.fill();
      ctx.strokeStyle = C.hudBorder;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      shadowText('FULL TIME', W / 2, py + 48, '#e9ecef', 'bold 38px ' + FONT);
      shadowText(state.score[0] + '  -  ' + state.score[1], W / 2, py + 120, '#ffffff', 'bold 64px ' + FONT);
      let res = 'DRAW';
      let col = '#ffd43b';
      if (state.score[0] > state.score[1]) { res = CFG.TEAMS[0].name + ' WIN'; col = CFG.TEAMS[0].kit; }
      if (state.score[1] > state.score[0]) { res = CFG.TEAMS[1].name + ' WIN'; col = CFG.TEAMS[1].kit; }
      shadowText(res, W / 2, py + 178, col, 'bold 26px ' + FONT);
      // stats
      const pos0 = state.stats.possession[0] + state.stats.possession[1];
      const posPct = pos0 > 0 ? Math.round((state.stats.possession[0] / pos0) * 100) : 50;
      const stats = [
        ['SHOTS', state.stats.shots[0], state.stats.shots[1]],
        ['SAVES', state.stats.saves[0], state.stats.saves[1]],
        ['POSESSION %', posPct, 100 - posPct],
      ];
      let sy = py + 230;
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = C.hudMuted;
      ctx.fillText('RIOT FC', px + pw / 2 - 130, sy - 18);
      ctx.fillText('VOLT FC', px + pw / 2 + 130, sy - 18);
      for (let i = 0; i < stats.length; i++) {
        ctx.fillStyle = C.hudMuted;
        ctx.font = 'bold 13px ' + FONT;
        ctx.fillText(stats[i][0], W / 2, sy);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px ' + FONT;
        ctx.fillText(String(stats[i][1]), px + pw / 2 - 130, sy + 24);
        ctx.fillText(String(stats[i][2]), px + pw / 2 + 130, sy + 24);
        sy += 56;
      }
      const blink = 0.55 + 0.45 * Math.sin(t * 4);
      ctx.globalAlpha = blink;
      shadowText('ENTER or CLICK — rematch', W / 2, py + ph - 34, '#ffd43b', 'bold 20px ' + FONT);
      ctx.globalAlpha = 1;
    }
    if (view.paused) {
      ctx.fillStyle = 'rgba(6,8,12,0.6)';
      ctx.fillRect(0, 0, W, H);
      shadowText('PAUSED', W / 2, CY - 20, '#ffffff', 'bold 56px ' + FONT);
      shadowText('P or Esc to resume', W / 2, CY + 30, '#ced4da', '18px ' + FONT);
    }
  }

  api.draw = function (state, view) {
    world_state_ref = state;
    view = view || {};
    const t = view.time || 0;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, W, H);
    KR_FX.shakeOffset(shakeOut);
    ctx.save();
    ctx.translate(shakeOut.x, shakeOut.y);
    ctx.drawImage(api.staticLayer(), 0, 0, W, H);
    // ball trail when it is moving fast
    const b = state.ball;
    if (b.owner < 0 && Math.hypot(b.vx, b.vy) > 260) KR_FX.drawTrail(ctx);
    // players: keepers first, then field, user last
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (pass === 0 && !p.keeper) continue;
        if (pass === 1 && (p.keeper || p.user)) continue;
        if (pass === 2 && !p.user) continue;
        drawPlayer(p, t);
      }
    }
    drawBall(t);
    KR_FX.draw(ctx);
    ctx.restore();
    KR_FX.drawFlash(ctx);
    if (!view.menu) drawHUD(state, t);
    drawOverlays(state, view);
    if (view.menu) drawMenu(view);
  };
}
