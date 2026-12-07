// Kickoff Riot — screenshot staging. krStageShot(name, seed) creates a fresh
// world, fast-forwards it with the REAL autopilot (same brain the AI uses),
// and hands back the state at a frame-worthy moment. Screens:
//   menu    — attract mode, a few seconds of AI football behind the title
//   kickoff — 0.6 s into the opening countdown
//   play    — mid-match with the clock past 47 s
//   goal    — ~0.5 s into a goal celebration (tries seed..seed+4 for a goal)
//   end     — full time, stats panel on screen
function krStageShot(name, seed) {
  const CFG = KR_CFG;
  const dt = CFG.STEP;
  const ctl = { mx: 0, my: 0, shoot: false, dash: false, pass: false, aimX: 0, aimY: 0 };

  function makeWorld(s) {
    return krCreateWorld(s >>> 0);
  }

  function autoStep(w) {
    KR_AI.autopilot(w, dt, ctl);
    return w.step(dt, ctl);
  }

  if (name === 'menu') {
    const w = makeWorld(seed);
    for (let i = 0; i < 240; i++) autoStep(w); // 4 s of attract football
    return { world: w, state: w.state, screen: 'menu' };
  }

  if (name === 'kickoff') {
    const w = makeWorld(seed);
    for (let i = 0; i < 54; i++) autoStep(w); // 0.9 s into the 1.5 s countdown
    return { world: w, state: w.state, screen: 'kickoff' };
  }

  if (name === 'play') {
    const w = makeWorld(seed);
    let steps = 0;
    while (w.state.clock > 47 && steps < 60 * 89) {
      autoStep(w);
      steps++;
      if (w.state.phase === 'fulltime') break;
    }
    // a handful of steps so the frame shows live motion
    for (let i = 0; i < 30; i++) autoStep(w);
    return { world: w, state: w.state, screen: 'play' };
  }

  if (name === 'goal') {
    for (let s = 0; s < 5; s++) {
      const w = s === 0 ? makeWorld(seed) : makeWorld((seed + s * 7919) >>> 0);
      let steps = 0;
      let goalSeen = false;
      while (steps < 60 * 89) {
        autoStep(w);
        steps++;
        if (w.state.phase === 'goal') {
          goalSeen = true;
          if (w.state.phaseT < CFG.GOAL_TIME - 0.55) break; // mid-celebration
        }
        if (w.state.phase === 'fulltime') break;
      }
      if (goalSeen && w.state.phase === 'goal') {
        return { world: w, state: w.state, screen: 'goal' };
      }
    }
    // no goal found in 5 seeds: fall back to a live play frame
    const w = makeWorld(seed);
    let steps = 0;
    while (w.state.clock > 47 && steps < 60 * 89) { autoStep(w); steps++; }
    return { world: w, state: w.state, screen: 'play' };
  }

  if (name === 'end') {
    const w = makeWorld(seed);
    let steps = 0;
    while (w.state.phase !== 'fulltime' && steps < 60 * 200) {
      autoStep(w);
      steps++;
    }
    for (let i = 0; i < 60; i++) autoStep(w); // settle into the panel
    return { world: w, state: w.state, screen: 'end' };
  }

  // unknown name → live play frame
  const w = makeWorld(seed);
  for (let i = 0; i < 300; i++) autoStep(w);
  return { world: w, state: w.state, screen: 'play' };
}
