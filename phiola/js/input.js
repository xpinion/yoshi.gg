// Keyboard and game-controller input. Both WASD and arrow keys work.
// A controller acts like pressing keys: A = Space+Enter (jump / ok), B = K+Backspace (dash / back),
// X = attack (and erase on the save screen), Y = I (throw), RB = Y (item), LB / Select = Q (walkie-talkie), Start = Esc (pause),
// triggers = K (dash), d-pad / left stick = move.
(function () {
  const BINDINGS = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp', 'PadUp'],
    down: ['KeyS', 'ArrowDown'],
    jump: ['KeyW', 'ArrowUp', 'Space'],
    attack: ['KeyU', 'PadX'],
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
  const PAD = { 0: ['Space', 'Enter'], 1: ['KeyK', 'Backspace'], 2: ['PadX'], 3: ['KeyI'], 4: ['KeyQ'], 5: ['KeyY'],
    6: ['KeyK'], 7: ['KeyK'], 8: ['KeyQ'], 9: ['Escape'], 12: ['PadUp'], 13: ['ArrowDown'], 14: ['ArrowLeft'], 15: ['ArrowRight'] };
  const padDown = new Set();
  let padOn = false;
  // Where each stick rests when nobody touches it: worn sticks sit a little off-centre ("drift"),
  // which must not count as walking. Learned from the first readings and whenever the stick sits still near the middle.
  const rest = {};
  function stick(pad, i) {
    const v = pad.axes[i] || 0, id = pad.index + ':' + i;
    let r = rest[id];
    if (!r) r = rest[id] = { base: Math.abs(v) < 0.45 ? v : 0, last: v, still: 0 };
    if (Math.abs(v - r.last) < 0.02 && Math.abs(v) < 0.45) { if (++r.still > 30) r.base = v; } else r.still = 0;
    r.last = v;
    return v - r.base;
  }
  function poll() {
    let pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    // some TVs list one controller twice (a proper one and a raw one): use the proper ones when there are any
    if (pads.some((p) => p.mapping === 'standard')) pads = pads.filter((p) => p.mapping === 'standard');
    const now = new Set();
    padOn = pads.length > 0;
    for (const pad of pads) {
      pad.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > 0.5)) PAD[i].forEach((c) => now.add(c)); });
      const ax = stick(pad, 0), ay = stick(pad, 1);
      if (ax < -0.5) now.add('ArrowLeft'); if (ax > 0.5) now.add('ArrowRight');
      if (ay < -0.6) now.add('PadUp'); if (ay > 0.6) now.add('ArrowDown');
    }
    // while the sign-in box is open it has the controller (buttons still held when it closes don't count as new presses)
    // (keys are forgotten too: the box hides key presses from the game, so a key held when it opened could look stuck)
    if (window.EnzoAccount && EnzoAccount.isOpen) { down.clear(); padDown.clear(); for (const c of now) padDown.add(c); return; }
    for (const c of now) if (!padDown.has(c)) { pressed.add(c); PM.Audio && PM.Audio.unlock(); }
    for (const c of padDown) if (!now.has(c)) released.add(c);
    padDown.clear(); for (const c of now) padDown.add(c);
  }
  const isDown = (c) => down.has(c) || padDown.has(c);

  // With a controller connected, on-screen hints name its buttons instead of keyboard keys
  // (Draw.text and Draw.wrap pass every string through this).
  const HINTS = [
    [/Use A \/ D or the ← \/ → arrows to walk!/g, 'Use the left stick or d-pad to walk!'],
    [/Press W, ↑ or SPACE to jump/g, 'Press A to jump'],
    [/Press S or ↓ to duck/g, 'Push the stick down to duck'],
    [/Press K or SHIFT to dash/g, 'Press B or a trigger to dash'],
    [/Press Q or TAB/g, 'Press LB'],
    [/Press ESC any time to pause/g, 'Press Start any time to pause'],
    [/S\/↓ to dive/g, 'down to dive'],
    [/Hold ← to slow down a little, → to speed up/g, 'Hold the stick left to slow down a little, right to speed up'],
    [/\(U\)/g, '(X)'], [/\b(with|Press) U\b/g, '$1 X'],
    [/\b([Hh]old) I\b/g, '$1 Y'],
    [/\bPress Y\b/g, 'Press RB'], [/\(Y to use\)/g, '(RB to use)'],
    [/\bI {2}(switch account|Sign in)/g, 'Y  $1'],
    [/ENTER \/ SPACE/g, 'A'], [/DELETE or X|DELETE\/X/g, 'X'],
    [/\bR race again/g, 'Y race again'],
    [/\bENTER\b/g, 'A'], [/\bESC: skip/g, 'Start: skip'], [/\bESC\b/g, 'B'],
    [/\barrows:/g, 'stick:'],
  ];
  const hintCache = new Map();
  function hint(s) {
    if (!padOn || typeof s !== 'string' || !/[A-Z←↓(]/.test(s)) return s;
    let r = hintCache.get(s);
    if (r === undefined) {
      r = s; for (const [re, to] of HINTS) r = r.replace(re, to);
      if (hintCache.size > 2000) hintCache.clear();
      hintCache.set(s, r);
    }
    return r;
  }

  const any = (set, action) => BINDINGS[action].some((c) => set.has(c));

  PM.Input = {
    BINDINGS,
    poll,
    hint,
    padConnected: () => padOn,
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
