// Keyboard + mouse. Keys are KeyboardEvent.code values ("KeyW", "Space", ...).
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

export const Input = {
  held: (...codes) => codes.some((c) => down.has(c)),
  hit: (...codes) => codes.some((c) => pressed.has(c)),
  mouse() { const m = { x: mdx, y: mdy }; mdx = 0; mdy = 0; return m; },
  endFrame() { pressed.clear(); },
  // -1..1 movement axes from WASD / arrow keys
  axes() {
    return {
      x: (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0),
      y: (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0),
    };
  },
};
