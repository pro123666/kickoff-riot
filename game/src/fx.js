// Kickoff Riot — visual effects: pooled particles (grass puffs, confetti,
// sparks), ball trail, screen shake and flash. Purely cosmetic; nothing here
// feeds back into the simulation.
const KR_FX = (function () {
  const MAX = 420;
  const parts = [];
  const trail = [];
  const shake = { amp: 0, t: 0, dur: 1 };
  const flash = { a: 0, dur: 1 };

  function spawn(p) {
    if (parts.length >= MAX) parts.shift();
    parts.push(p);
  }

  function grassPuff(x, y, ang, n, rng) {
    for (let i = 0; i < n; i++) {
      const a = ang + (rng() - 0.5) * 1.6;
      const sp = 60 + rng() * 140;
      spawn({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.3 + rng() * 0.25, max: 0.55,
        size: 1.6 + rng() * 2.2, color: rng() < 0.5 ? '#57cc5b' : '#3f9e46',
        drag: 3.2, kind: 0,
      });
    }
  }

  function confettiBurst(x, y, n, rng) {
    const cols = KR_CFG.COLORS.confetti;
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const sp = 90 + rng() * 330;
      spawn({
        x: x + (rng() - 0.5) * 30, y: y + (rng() - 0.5) * 30,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1.1 + rng() * 1.2, max: 2.3,
        size: 3 + rng() * 4, color: cols[(rng() * cols.length) | 0],
        drag: 1.4, kind: 1, rot: rng() * 6.28, vrot: (rng() - 0.5) * 12,
      });
    }
  }

  function sparks(x, y, n, rng, color) {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const sp = 140 + rng() * 260;
      spawn({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.18 + rng() * 0.2, max: 0.38,
        size: 1.4 + rng() * 1.8, color: color || '#fff3bf',
        drag: 5, kind: 2,
      });
    }
  }

  function pushTrail(x, y) {
    trail.push(x, y);
    if (trail.length > 44) trail.splice(0, trail.length - 44);
  }

  function clearTrail() {
    trail.length = 0;
  }

  function addShake(amp, dur) {
    if (amp >= shake.amp * (shake.t / shake.dur || 0)) {
      shake.amp = amp;
      shake.t = dur;
      shake.dur = dur;
    }
  }

  function addFlash(a, dur) {
    flash.a = Math.max(flash.a, a);
    flash.dur = dur;
    flash.t = dur;
  }

  function update(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const d = 1 - Math.min(1, p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 1) p.rot += p.vrot * dt;
    }
    if (shake.t > 0) shake.t -= dt;
    if (flash.t > 0) flash.t -= dt;
  }

  function shakeOffset(out) {
    if (shake.t <= 0) { out.x = 0; out.y = 0; return out; }
    const k = (shake.t / shake.dur) * shake.amp;
    out.x = (Math.random() - 0.5) * 2 * k;
    out.y = (Math.random() - 0.5) * 2 * k;
    return out;
  }

  function draw(ctx) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 1) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 2 ? a : 1), 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawTrail(ctx) {
    const n = trail.length / 2;
    if (n < 3) return;
    const r0 = KR_CFG.BALL.r;
    // ribbon: a tapered stroke fading out behind the ball
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < n; i++) {
      const t = i / n;
      ctx.strokeStyle = 'rgba(226,246,232,' + (t * t * 0.3).toFixed(3) + ')';
      ctx.lineWidth = 1.5 + t * r0 * 1.35;
      ctx.beginPath();
      ctx.moveTo(trail[(i - 1) * 2], trail[(i - 1) * 2 + 1]);
      ctx.lineTo(trail[i * 2], trail[i * 2 + 1]);
      ctx.stroke();
    }
    // ghost balls fading behind
    for (let i = 2; i < n - 1; i += 3) {
      const t = i / n;
      ctx.globalAlpha = t * 0.16;
      ctx.fillStyle = '#e9f7ef';
      ctx.beginPath();
      ctx.arc(trail[i * 2], trail[i * 2 + 1], r0 * t * 0.75, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
  }

  function drawFlash(ctx) {
    if (flash.t <= 0 || flash.a <= 0) return;
    ctx.globalAlpha = flash.a * Math.min(1, flash.t / (flash.dur * 0.5));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, KR_CFG.W, KR_CFG.H);
    ctx.globalAlpha = 1;
  }

  function reset() {
    parts.length = 0;
    trail.length = 0;
    shake.t = 0;
    flash.t = 0;
    flash.a = 0;
  }

  return {
    grassPuff: grassPuff,
    confettiBurst: confettiBurst,
    sparks: sparks,
    pushTrail: pushTrail,
    clearTrail: clearTrail,
    addShake: addShake,
    addFlash: addFlash,
    shakeOffset: shakeOffset,
    update: update,
    draw: draw,
    drawTrail: drawTrail,
    drawFlash: drawFlash,
    reset: reset,
  };
})();
