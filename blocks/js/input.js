// Keyboard + mouse + game controller. Keys are KeyboardEvent.code values ("KeyW", "Space", ...).
// A controller acts like pressing keys: A = Space (jump / handbrake / skip), Y = E (car in/out),
// X = C (camera), View/Select = M (map), Start = H (help), B or left-stick click = Shift (run),
// d-pad = arrows. Left stick moves / steers, right stick looks around, RT = gas, LT = brake.
const down = new Set(), pressed = new Set();
let mdx = 0, mdy = 0, dragging = false;

addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (!e.repeat) pressed.add(e.code);
  down.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());
addEventListener('mousedown', (e) => { if (e.button === 2 || e.button === 0) dragging = true; });
addEventListener('mouseup', () => { dragging = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement || dragging) { mdx += e.movementX; mdy += e.movementY; }
});

// ---- controllers ----
const PAD = { 0: 'Space', 1: 'ShiftLeft', 2: 'KeyC', 3: 'KeyE', 8: 'KeyM', 9: 'KeyH', 10: 'ShiftLeft', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
const padDown = new Set();
const pad = { lx: 0, ly: 0, rx: 0, ry: 0, gas: 0, brake: 0, connected: false };
const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

function poll() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
  const now = new Set();
  Object.assign(pad, { lx: 0, ly: 0, rx: 0, ry: 0, gas: 0, brake: 0, connected: pads.length > 0 });
  for (const p of pads) {
    p.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > 0.5)) now.add(PAD[i]); });
    const bv = (i) => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    pad.lx += dead(p.axes[0] || 0); pad.ly += dead(p.axes[1] || 0);
    pad.rx += dead(p.axes[2] || 0); pad.ry += dead(p.axes[3] || 0);
    pad.gas = Math.max(pad.gas, bv(7)); pad.brake = Math.max(pad.brake, bv(6));
  }
  // while the sign-in box is open it has the controller (buttons still held when it closes don't count as new presses)
  if (window.EnzoAccount && EnzoAccount.isOpen) { Object.assign(pad, { lx: 0, ly: 0, rx: 0, ry: 0, gas: 0, brake: 0 }); padDown.clear(); for (const c of now) padDown.add(c); return; }
  for (const c of now) if (!padDown.has(c)) pressed.add(c);
  padDown.clear(); for (const c of now) padDown.add(c);
  // the right stick turns the camera like moving the mouse
  mdx += pad.rx * 16; mdy += pad.ry * 10;
}

const clamp1 = (v) => Math.max(-1, Math.min(1, v));
export const Input = {
  poll,
  pad,
  held: (...codes) => codes.some((c) => down.has(c) || padDown.has(c)),
  hit: (...codes) => codes.some((c) => pressed.has(c)),
  mouse() { const m = { x: mdx, y: mdy }; mdx = 0; mdy = 0; return m; },
  endFrame() { pressed.clear(); },
  // -1..1 movement axes from WASD / arrow keys / left stick
  axes() {
    return {
      x: clamp1((this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0) + pad.lx),
      y: clamp1((this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0) - pad.ly),
    };
  },
};
