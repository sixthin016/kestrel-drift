// input.js — keyboard + mouse, waypoint clicks, edge-triggered presses.
// One job: turn raw events into a stable per-frame input state. A fast tap
// that lands and lifts between two frames must still register: keys set
// `pressed` on keydown and main.js clears it once per frame via endFrame().

export function createInput() {
  return {
    thrust: false, // W / ArrowUp
    brake: false, // S / ArrowDown
    left: false, // A / ArrowLeft
    right: false, // D / ArrowRight
    scan: false, // E held
    mine: false, // F held
    pressed: {}, // edge-triggered: true from keydown until endFrame()
    click: null, // {x, y} canvas coords of the latest click, consumed by main
    anyKey: false,
  };
}

const KEYMAP = {
  KeyW: 'thrust', ArrowUp: 'thrust',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyE: 'scan',
  KeyF: 'mine',
};

export function bindInput(input, canvas, onKey) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.anyKey = true;
    const field = KEYMAP[e.code];
    if (field) {
      input[field] = true;
      e.preventDefault();
    }
    if (!input.pressed[e.code]) input.pressed[e.code] = true;
    if (onKey) onKey(e.code);
  });
  window.addEventListener('keyup', (e) => {
    const field = KEYMAP[e.code];
    if (field) input[field] = false;
  });
  window.addEventListener('blur', () => {
    input.thrust = input.brake = input.left = input.right = false;
    input.scan = input.mine = false;
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });
}

export function consumeKey(input, code) {
  if (input.pressed[code]) {
    input.pressed[code] = false;
    return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed = {};
  input.click = null;
}
