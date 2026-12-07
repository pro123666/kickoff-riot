// Kickoff Riot — keyboard + mouse. Produces one movement axis, aim point in
// logical canvas coordinates, and edge-triggered actions (shoot, dash,
// confirm, pause, mute). Mouse aim goes through toLogical(clientX, clientY)
// supplied by the renderer so screen scaling never skews the shot direction.
function krCreateInput(canvas, toLogical) {
  const keys = Object.create(null);
  const mouse = { x: KR_CFG.W / 2, y: KR_CFG.H / 2, down: false, rdown: false };
  const actions = []; // {name} queue drained by the game each frame

  const MOVE = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };
  const SHOOT_KEYS = { Space: 1, KeyJ: 1 };
  const DASH_KEYS = { ShiftLeft: 1, ShiftRight: 1, KeyK: 1 };

  function fire(name) {
    actions.push(name);
  }

  window.addEventListener('keydown', function (e) {
    if (MOVE[e.code] || SHOOT_KEYS[e.code] || DASH_KEYS[e.code] ||
        e.code === 'Enter' || e.code === 'KeyP' || e.code === 'Escape' || e.code === 'KeyM') {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    }
    if (!e.repeat) {
      if (SHOOT_KEYS[e.code]) fire('shoot');
      if (DASH_KEYS[e.code]) fire('dash');
      if (e.code === 'Enter') fire('confirm');
      if (e.code === 'KeyP' || e.code === 'Escape') fire('pause');
      if (e.code === 'KeyM') fire('mute');
    }
    keys[e.code] = true;
    KR_AUDIO.unlock();
  });
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });
  window.addEventListener('blur', function () {
    for (const k in keys) keys[k] = false;
    mouse.down = false;
    mouse.rdown = false;
  });

  canvas.addEventListener('mousemove', function (e) {
    const p = toLogical(e.clientX, e.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', function (e) {
    KR_AUDIO.unlock();
    if (e.button === 0) { mouse.down = true; fire('shoot'); }
    if (e.button === 2) { mouse.rdown = true; fire('dash'); }
    fire('confirm'); // menu clicks also confirm
  });
  canvas.addEventListener('mouseup', function (e) {
    if (e.button === 0) mouse.down = false;
    if (e.button === 2) mouse.rdown = false;
  });
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });

  function axis() {
    let x = 0, y = 0;
    for (const code in keys) {
      if (!keys[code]) continue;
      const d = MOVE[code];
      if (d === 'left') x -= 1;
      else if (d === 'right') x += 1;
      else if (d === 'up') y -= 1;
      else if (d === 'down') y += 1;
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x: x, y: y };
  }

  function drainActions() {
    const out = actions.slice();
    actions.length = 0;
    return out;
  }

  return {
    mouse: mouse,
    axis: axis,
    drainActions: drainActions,
    anyMoveKey: function () {
      for (const code in keys) if (keys[code] && MOVE[code]) return true;
      return false;
    },
  };
}
