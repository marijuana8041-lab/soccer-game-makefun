// input.js — keyboard and mouse state, nothing else. The game reads this
// object each tick; the file owns key mapping, edge detection (pressed this
// frame) and the pointer position in canvas pixels.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'pass', KeyJ: 'pass',
    KeyK: 'shoot',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    KeyQ: 'switch',
    KeyP: 'pause', Escape: 'pause',
    KeyM: 'mute',
    Enter: 'start',
    KeyR: 'restart',
  };

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'pass'].includes(action)) event.preventDefault();
    if (!keys.has(action)) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    keys,
    pressed,
    mouse,
    down(action) { return keys.has(action); },
    wasPressed(action) { return pressed.has(action); },
    // Movement vector from held keys, normalised.
    moveVector() {
      let x = 0;
      let y = 0;
      if (keys.has('left')) x -= 1;
      if (keys.has('right')) x += 1;
      if (keys.has('up')) y -= 1;
      if (keys.has('down')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    // Called at the end of every tick so "pressed" lasts exactly one frame.
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
