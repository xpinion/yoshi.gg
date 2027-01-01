// Keyboard and game-controller input. Both WASD and arrow keys work.
// A controller acts like pressing keys: A = Space+Enter (jump / ok), B = K+Backspace (dash / back),
// X = U (attack), Y = I (throw), RB = Y (item), LB / Select = Q (walkie-talkie), Start = Esc (pause),
// triggers = K (dash), d-pad / left stick = move.
(function () {
  const BINDINGS = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp', 'PadUp'],
    down: ['KeyS', 'ArrowDown'],
    jump: ['KeyW', 'ArrowUp', 'Space'],
    attack: ['KeyU'],
    throw: ['KeyI'],
    item: ['KeyY'],
    dash: ['KeyK', 'ShiftLeft', 'ShiftRight'],
    radio: ['KeyQ', 'Tab'],
    pause: ['Escape'],
    confirm: ['Enter', 'Space', 'KeyU'],
    back: ['Escape', 'Backspace'],
  };

  const down = new Set();
  const pressed = new Set();   // pressed this frame
  const released = new Set();

  const PREVENT = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  // the numpad's Enter works exactly like the main Enter key
  const codeOf = (e) => (e.code === 'NumpadEnter' ? 'Enter' : e.code);

  window.addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(codeOf(e));
    pressed.add(codeOf(e));
    PM.Audio && PM.Audio.unlock();
  });
  window.addEventListener('keyup', (e) => {
    down.delete(codeOf(e));
    released.add(codeOf(e));
  });
  window.addEventListener('blur', () => down.clear());

  // ---- controllers: read once per frame by poll() ----
  const PAD = { 0: ['Space', 'Enter'], 1: ['KeyK', 'Backspace'], 2: ['KeyU'], 3: ['KeyI'], 4: ['KeyQ'], 5: ['KeyY'],
    6: ['KeyK'], 7: ['KeyK'], 8: ['KeyQ'], 9: ['Escape'], 12: ['PadUp'], 13: ['ArrowDown'], 14: ['ArrowLeft'], 15: ['ArrowRight'] };
  const padDown = new Set();
  function poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    const now = new Set();
    for (const pad of pads) {
      pad.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > 0.5)) PAD[i].forEach((c) => now.add(c)); });
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (ax < -0.5) now.add('ArrowLeft'); if (ax > 0.5) now.add('ArrowRight');
      if (ay < -0.6) now.add('PadUp'); if (ay > 0.6) now.add('ArrowDown');
    }
    // while the sign-in box is open it has the controller (buttons still held when it closes don't count as new presses)
    if (window.EnzoAccount && EnzoAccount.isOpen) { padDown.clear(); for (const c of now) padDown.add(c); return; }
    for (const c of now) if (!padDown.has(c)) { pressed.add(c); PM.Audio && PM.Audio.unlock(); }
    for (const c of padDown) if (!now.has(c)) released.add(c);
    padDown.clear(); for (const c of now) padDown.add(c);
  }
  const isDown = (c) => down.has(c) || padDown.has(c);

  const any = (set, action) => BINDINGS[action].some((c) => set.has(c));

  PM.Input = {
    BINDINGS,
    poll,
    held: (a) => BINDINGS[a].some(isDown),
    pressed: (a) => any(pressed, a),
    released: (a) => any(released, a),
    keyPressed: (code) => pressed.has(code),
    keyHeld: (code) => isDown(code),
    anyPressed: () => pressed.size > 0,
    pressedList: () => [...pressed],
    endFrame() { pressed.clear(); released.clear(); },
    clear() { pressed.clear(); released.clear(); },
  };
})();
