// Kickoff Riot — AI brain. One function decides what every AI field player
// wants: move toward a point, or shoot/pass/dash. The same brain powers the
// screenshot autopilot, so captured frames are produced by the real AI code.
// Keeper behaviour lives in world.js (keeperStep) and is deliberately not
// here. Outputs go into a shared ctl object: {mx, my, shoot, dash, aimX, aimY}.
const KR_AI = (function () {
  const CFG = KR_CFG;

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function clampPitch(x, y, m) {
    const P = CFG.PITCH;
    return {
      x: Math.max(P.x + m, Math.min(P.x + P.w - m, x)),
      y: Math.max(P.y + m, Math.min(P.y + P.h - m, y)),
    };
  }

  // Goal centre the given team attacks.
  function attackGoal(world, team) {
    const P = CFG.PITCH;
    return {
      x: team === 0 ? P.x + P.w + 6 : P.x - 6,
      y: P.y + P.h / 2,
    };
  }

  function nearestOpponent(world, x, y, team, maxD) {
    let best = null, bd = maxD || 1e9;
    const ps = world.state.players;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (q.team === team) continue;
      const d = dist(x, y, q.x, q.y);
      if (d < bd) { bd = d; best = q; }
    }
    return { p: best, d: bd };
  }

  function mostOpenTeammate(world, p) {
    const dir = CFG.TEAMS[p.team].dir;
    let best = null, bs = -1e9;
    const ps = world.state.players;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (q.team !== p.team || q === p || q.keeper) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > CFG.AI.passRange || d < 60) continue;
      const forward = (dx * dir) / (d || 1); // 1 = straight ahead
      const near = nearestOpponent(world, q.x, q.y, p.team, 90).d;
      const openness = Math.min(1, near / 90);
      const toward = (q.x - world.state.ball.x) * dir > 0 ? 0.4 : 0;
      const s = forward * 1.4 + openness * 1.6 + toward - d / 500;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }

  // Is an opponent sitting on the corridor from `from` to `to`? Used to
  // avoid shooting through traffic and to prefer a pass when the lane clogs.
  function laneBlocked(world, from, to, margin) {
    const dx = to.x - from.x, dy = to.y - from.y;
    const len2 = dx * dx + dy * dy || 1;
    const ps = world.state.players;
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i];
      if (q.team === from.team || q.keeper) continue; // the keeper is meant to block
      const t = ((q.x - from.x) * dx + (q.y - from.y) * dy) / len2;
      if (t < 0.1 || t > 0.95) continue;
      const px = from.x + dx * t, py = from.y + dy * t;
      if (Math.hypot(q.x - px, q.y - py) < margin + CFG.PLAYER.r) return true;
    }
    return false;
  }

  // Decide for AI field player p. Fills ctl (does not clear shoot/dash —
  // caller passes a fresh object each think tick).
  function brain(world, p, ctl) {
    const rng = world.rng;
    const b = world.state.ball;
    const dir = CFG.TEAMS[p.team].dir;
    const goal = attackGoal(world, p.team);
    const CY = CFG.PITCH.y + CFG.PITCH.h / 2;
    ctl.mx = 0; ctl.my = 0; ctl.shoot = false; ctl.dash = false; ctl.pass = false;
    ctl.aimX = goal.x; ctl.aimY = goal.y;
    if (p.stun > 0) return;

    const carrierIdx = b.owner;
    const carrier = carrierIdx >= 0 ? world.state.players[carrierIdx] : null;
    if (carrier === p) {
      // On the ball: pick a shot lane, pass, or dribble.
      const dg = dist(p.x, p.y, goal.x, goal.y);
      const press = nearestOpponent(world, p.x, p.y, p.team, 95);
      const jitter = (rng() - 0.5) * CFG.AI.shootSpread;
      // Defending keeper picks the open corner: aim away from wherever they
      // are standing, inside the mouth.
      const defKeeper = world.state.players[p.team === 0 ? 5 : 0];
      const openSide = defKeeper && defKeeper.y < CY ? 1 : -1;
      const blocked = laneBlocked(world, p, goal, 24);
      const canShoot = (dg < 260 || dg < CFG.AI.shootRange) && !blocked &&
                       (dg < 260 || press.d > 45);
      if (canShoot) {
        ctl.shoot = true;
        ctl.aimY = CY + openSide * (CFG.GOAL.mouth / 2 - 20) + jitter * 0.4;
        ctl.aimX = goal.x;
        return;
      }
      if (press.d < 88 || (blocked && dg < 340)) {
        const mate = mostOpenTeammate(world, p);
        if (mate) {
          ctl.shoot = true; // world treats shoot-with-mate-aim as pass
          ctl.pass = true;
          ctl.aimX = mate.x + mate.vx * CFG.PASS.lead;
          ctl.aimY = mate.y + mate.vy * CFG.PASS.lead;
          return;
        }
      }
      // Dribble: toward goal, steering around the closest blocker.
      let tx = goal.x, ty = goal.y;
      const no = nearestOpponent(world, p.x + dir * 40, p.y, p.team, 70);
      if (no.p) {
        ty += (p.y >= no.p.y ? 1 : -1) * 70;
        tx = p.x + dir * 60;
      }
      const m = clampPitch(tx, ty, CFG.PLAYER.r + 4);
      const l = dist(p.x, p.y, m.x, m.y) || 1;
      ctl.mx = (m.x - p.x) / l;
      ctl.my = (m.y - p.y) / l;
      if (p.dashCd <= 0 && dg < 460 && rng() < 0.012) ctl.dash = true;
      return;
    }

    if (p.role === 'chaser' || (p.role === 'anchor' && carrier && carrier.team === p.team && false)) {
      // Chase the intercept point of the loose ball.
      const lead = CFG.AI.intercept;
      const ip = clampPitch(b.x + b.vx * lead, b.y + b.vy * lead, CFG.PLAYER.r + 2);
      const d = dist(p.x, p.y, ip.x, ip.y);
      if (d > 2) {
        ctl.mx = (ip.x - p.x) / d;
        ctl.my = (ip.y - p.y) / d;
      }
      if (p.dashCd <= 0 && d > 240 && rng() < 0.05) ctl.dash = true;
      // Off-ball run: if our team carries, drift into the box.
      if (carrier && carrier.team === p.team && rng() < 0.004) {
        const run = clampPitch(goal.x - dir * 240 + (rng() - 0.5) * 200, goal.y + (rng() - 0.5) * 300, 40);
        ctl.mx = (run.x - p.x) / (dist(p.x, p.y, run.x, run.y) || 1);
        ctl.my = (run.y - p.y) / (dist(p.x, p.y, run.x, run.y) || 1);
      }
      return;
    }

    // Anchor: hold formation spot, shift with the ball, press when close.
    const a = world.anchorTarget(p);
    let tx = a.x, ty = a.y;
    const db = dist(p.x, p.y, b.x, b.y);
    const ownHalf = dir === 1 ? b.x < CFG.PITCH.x + CFG.PITCH.w / 2 : b.x > CFG.PITCH.x + CFG.PITCH.w / 2;
    if (ownHalf && db < CFG.AI.pressDist && !carrier) {
      // Loose ball near our half: join the chase if we are the second closest.
      tx = b.x + b.vx * 0.18; ty = b.y + b.vy * 0.18;
    }
    tx += (rng() - 0.5) * 26 * CFG.AI.jitter;
    ty += (rng() - 0.5) * 26 * CFG.AI.jitter;
    const m = clampPitch(tx, ty, CFG.PLAYER.r + 4);
    const d2 = dist(p.x, p.y, m.x, m.y);
    if (d2 > 8) {
      ctl.mx = (m.x - p.x) / d2;
      ctl.my = (m.y - p.y) / d2;
    }
    if (p.dashCd <= 0 && d2 > 300 && rng() < 0.02) ctl.dash = true;
  }

  // Autopilot for the user player — used by attract mode and screenshots.
  function autopilot(world, dt, ctl) {
    const u = world.state.user;
    if (!u) { ctl.mx = 0; ctl.my = 0; ctl.shoot = false; ctl.dash = false; return; }
    brain(world, u, ctl);
  }

  return { brain: brain, autopilot: autopilot, attackGoal: attackGoal, nearestOpponent: nearestOpponent };
})();
