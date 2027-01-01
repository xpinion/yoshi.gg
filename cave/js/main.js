// Starts the game loop and scales the canvas to fit the window.
(function () {
  const canvas = document.getElementById('game');
  const cfg = FC.CONFIG;
  canvas.width = cfg.WIDTH; canvas.height = cfg.HEIGHT;

  function fit() {
    const s = Math.min(window.innerWidth / cfg.WIDTH, window.innerHeight / cfg.HEIGHT);
    canvas.style.width = Math.floor(cfg.WIDTH * s) + 'px';
    canvas.style.height = Math.floor(cfg.HEIGHT * s) + 'px';
  }
  window.addEventListener('resize', fit); fit();

  function start() {
    // Enzo's Games account: saves are kept online for whoever is signed in (js/account.js). I or Select on the title opens it.
    EnzoAccount.init({ game: 'cave', keys: ['forgottencave_save1', 'forgottencave_online1'], title: 'The Forgotten Cave', reload: true });
    const game = new FC.Game(canvas);
    FC.game = game;
    // testing shortcut, only on this computer: index.html?play=violet jumps straight into the cave
    const local = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
    const q = new URLSearchParams(location.search);
    if (local && q.get('play')) {
      const two = !!q.get('two');
      FC.Input.setPlayers(two ? 2 : 1);
      game.save = { two, who: two ? 'violet' : q.get('play'), who2: two ? 'otis' : null, pick: true, green: +(q.get('green') || 0), blue: +(q.get('blue') || 0), tool: 'dull', items: { torch: 0, snack: 0 }, torches: [], taken: [], dug: [], notesRead: [], x: null, y: null, introDone: true };
      game.startPlay();
      if (q.get('x')) { game.player.x = +q.get('x') * cfg.TILE; game.player.y = +q.get('y') * cfg.TILE; game.updateCamera(true); }
      game.fadeA = 0;
      if (q.get('inv')) { game.state = 'inventory'; game.invSel = 0; }
    }
    const STEP = 1 / 60;
    let last = performance.now(), acc = 0;
    function frame(now) {
      acc += Math.min(0.1, (now - last) / 1000); last = now;
      while (acc >= STEP) { FC.Input.poll(); game.update(STEP); FC.Input.endFrame(); acc -= STEP; }
      game.draw();
      EnzoAccount.showChip(game.state === 'title');
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  // wait for the handwritten font so text doesn't flash in a plain font
  (document.fonts ? Promise.race([document.fonts.load('20px PatrickHand'), new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve()).then(start, start);
  window.addEventListener('pointerdown', () => FC.Audio.unlock());
})();
