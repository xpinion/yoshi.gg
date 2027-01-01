// Keyboard and game-controller input for one or two players.
// Actions: up, down, left, right, attack, use, torch, snack, inv, pause.
// With one player, both sets of keys (and any controller) control player 1.
FC.Input = (() => {
  const KEYS = [
    // Player 1 (Violet in 2-player games): left side of the keyboard
    { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'attack', KeyF: 'attack', KeyJ: 'attack',
      KeyE: 'use', KeyK: 'use', KeyT: 'torch', KeyH: 'snack', KeyI: 'inv', Tab: 'inv', Escape: 'pause', KeyP: 'pause' },
    // Player 2 (Otis in 2-player games): arrow keys and the keys near them
    { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Slash: 'attack', ShiftRight: 'attack',
      Numpad0: 'attack', Enter: 'use', NumpadEnter: 'use', Period: 'use', Comma: 'torch', KeyM: 'snack', Backspace: 'inv' },
  ];
  // controller buttons (standard layout: A B X Y, LB RB, back/select, start, d-pad)
  const PAD = { 0: 'attack', 1: 'use', 2: 'torch', 3: 'snack', 4: 'inv', 5: 'inv', 8: 'inv', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

  let players = 1;
  const held = [new Set(), new Set()], pressed = [new Set(), new Set()];
  const padHeld = [new Set(), new Set()], padPrev = {};
  // online: the friend's key presses arrive over the internet and count as player 2
  const remoteHeld = new Set(), remotePressed = new Set();
  const target = (pi) => (players === 1 ? 0 : pi);

  addEventListener('keydown', (e) => {
    let used = false;
    KEYS.forEach((map, pi) => {
      const a = map[e.code];
      if (!a) return;
      used = true;
      if (!e.repeat) { held[target(pi)].add(a); pressed[target(pi)].add(a); }
    });
    if (used) { e.preventDefault(); if (FC.Audio) FC.Audio.unlock(); }
  });
  addEventListener('keyup', (e) => {
    KEYS.forEach((map, pi) => { const a = map[e.code]; if (a) { held[0].delete(a); held[1].delete(a); } });
  });
  addEventListener('blur', () => { held[0].clear(); held[1].clear(); });

  // read the controllers once per frame
  function poll() {
    padHeld[0].clear(); padHeld[1].clear();
    const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter((p) => p && p.connected);
    pads.forEach((pad, n) => {
      // one player: every controller is player 1. Two players with one controller: it's player 2
      // (player 1 uses the keyboard). Two controllers: first is player 1, second is player 2.
      const pi = players === 1 ? 0 : pads.length === 1 ? 1 : Math.min(n, 1);
      const now = new Set();
      pad.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > 0.5)) now.add(PAD[i]); });
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (ax < -0.45) now.add('left'); if (ax > 0.45) now.add('right');
      if (ay < -0.45) now.add('up'); if (ay > 0.45) now.add('down');
      const prev = padPrev[pad.index] || new Set();
      // while the sign-in box is open it has the controller (held buttons don't count as new presses when it closes)
      if (window.EnzoAccount && EnzoAccount.isOpen) { padPrev[pad.index] = now; return; }
      for (const a of now) { padHeld[pi].add(a); if (!prev.has(a)) { pressed[pi].add(a); if (FC.Audio) FC.Audio.unlock(); } }
      padPrev[pad.index] = now;
    });
  }

  const has = (sets, a, pi) => (pi == null ? sets[0].has(a) || sets[1].has(a) : sets[pi].has(a));
  return {
    poll,
    setPlayers(n) { players = n; held[0].clear(); held[1].clear(); },
    get players() { return players; },
    held: (a, pi) => has(held, a, pi) || has(padHeld, a, pi) || (pi !== 0 && remoteHeld.has(a)),
    pressed: (a, pi) => has(pressed, a, pi) || (pi !== 0 && remotePressed.has(a)),
    confirm(pi) { return this.pressed('use', pi) || this.pressed('attack', pi); },
    endFrame() { pressed[0].clear(); pressed[1].clear(); remotePressed.clear(); },
    // what this computer's player is pressing (sent to the host in online games)
    local() { return { held: [...new Set([...held[0], ...padHeld[0]])], pressed: [...pressed[0]] }; },
    remote(heldList, pressedList) { remoteHeld.clear(); for (const a of heldList || []) remoteHeld.add(a); for (const a of pressedList || []) remotePressed.add(a); },
    clear() { for (const s of [...held, ...pressed]) s.clear(); },
  };
})();
