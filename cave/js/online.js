// Online games with an invite code.
// The HOST (Violet) runs the whole game. The FRIEND (Otis) sends their key presses to the host
// and shows what the host sends back about 30 times a second, so both screens match.
(() => {
  const G = FC.Game.prototype, Net = FC.Net;
  const isHost = () => Net.role === 'host' && Net.connected;

  // ------------------------------------------------------------ menus
  G.onlineItems = function () {
    return FC.Save.load('online') ? ['Host a new game', 'Host your saved game', 'Join a friend', 'Back'] : ['Host a game', 'Join a friend', 'Back'];
  };
  G.updateOnlineMenu = function () {
    const I = FC.Input, items = this.onlineItems();
    this.onlineSel = Math.min(this.onlineSel || 0, items.length - 1);
    if (I.pressed('up')) { this.onlineSel = (this.onlineSel + items.length - 1) % items.length; FC.Audio.sfx('select'); }
    if (I.pressed('down')) { this.onlineSel = (this.onlineSel + 1) % items.length; FC.Audio.sfx('select'); }
    if (I.pressed('pause')) { this.state = 'title'; return; }
    if (!I.confirm()) return;
    FC.Audio.sfx('confirm');
    const item = items[this.onlineSel];
    if (item === 'Back') this.state = 'title';
    else if (item === 'Join a friend') { this.state = 'join'; this.codeTyped = ''; this.netMsg = null; this.joining = false; }
    else { this.hostSaved = item === 'Host your saved game'; this.startHosting(); }
  };

  // ------------------------------------------------------------ hosting
  G.startHosting = function () {
    this.state = 'lobby'; this.code = null; this.netMsg = 'Getting an invite code...';
    Net.host(Net.makeCode(), {
      ready: (code) => { this.code = code; this.netMsg = 'Waiting for your friend to join...'; },
      connected: () => this.friendJoined(),
      data: (m) => { if (m && m.type === 'input') FC.Input.remote(m.held, m.pressed); },
      closed: () => this.friendLeft(),
      error: (e) => {
        if (e && e.type === 'unavailable-id' && this.state === 'lobby') { this.startHosting(); return; }
        if (!Net.connected) this.netMsg = Net.friendly(e);   // errors after connecting don't matter: the link is direct
      },
    });
  };
  G.friendJoined = function () {
    FC.Audio.sfx('item');
    const saved = FC.Save.load('online');
    if (this.hostSaved && saved) { this.save = saved; this.fadeTo(() => this.startPlay()); }
    else { this.newGame('violet', true, true); this.fadeTo(() => this.startIntro(0)); }
  };
  G.friendLeft = function () {
    FC.Input.remote([], []);
    if (Net.role === 'guest') { this.leaveOnline("Lost connection to your friend's game."); return; }
    Net.leave();
    if (this.state === 'lobby') { this.state = 'online'; return; }
    if (this.players && this.players.length > 1) this.players.splice(1);   // keep playing on your own
    this.showHint('Your friend left the game. Your progress is saved.');
    this.writeSave();
  };
  G.leaveOnline = function (notice) {
    if (Net.role === 'host' && this.save) this.writeSave();
    Net.leave();
    FC.Input.remote([], []); FC.Input.setPlayers(1);
    this.guest = false; this.world = null; this.players = null; this.dialog = null; this.save = null;
    this.saved = FC.Save.load(); this.state = 'title'; this.menu = 0; this.fadeA = 1;
    this.notice = notice || null;
  };

  // after every game update the host sends what's happening to the friend
  G.netAfterUpdate = function () {
    if (!isHost()) return;
    this.netFrame = (this.netFrame || 0) + 1;
    if (this.netFrame % 2 === 0) Net.send(this.snapshot());
  };
  const r1 = (v) => Math.round((v || 0) * 10) / 10;
  G.snapshot = function () {
    const s = this.save;
    return {
      type: 'snap', st: this.state, fade: r1(this.fadeA), shake: r1(this.shake), wake: r1(this.wakeT), over: r1(this.overT),
      sc: this.scene, sct: r1(this.sceneT), crack: this.crackAt != null, isel: this.invSel || 0, imsg: this.invMsg || null,
      save: s && { online: true, two: true, who: s.who, who2: s.who2, pick: s.pick, green: s.green, blue: s.blue, tool: s.tool, items: s.items, torches: s.torches },
      dlg: this.dialog && { lines: this.dialog.lines, i: this.dialog.i, shown: r1(this.dialog.shown) },
      ban: this.banner, hint: this.hint, fl: this.floaters,
      pl: (this.players || []).map((p) => ({ x: r1(p.x), y: r1(p.y), who: p.who, index: p.index, dir: p.dir, walk: r1(p.walk), moving: p.moving,
        atk: r1(p.atk), inv: r1(p.inv), sharp: !!p.sharp, down: !!p.down, downT: r1(p.downT), hp: p.hp, maxHp: p.maxHp, bw: p.bw, bh: p.bh,
        f: p.facing ? p.facing.label : null })),
      en: (this.state === 'play' || this.state === 'pause' || this.state === 'inventory' || this.state === 'gameover') ? (this.enemies || []).map((e) => ({
        id: e.id, kind: e.kind, x: r1(e.x), y: r1(e.y), state: e.state, hopping: r1(e.hopping), hopLen: e.hopLen, hopT: r1(e.hopT),
        hurtT: r1(e.hurtT), seed: r1(e.seed), faceX: e.faceX || 0 })) : [],
      pk: (this.pickups || []).map((k) => ({ kind: k.kind, x: r1(k.x), y: r1(k.y), t: r1(k.t), life: k.life === Infinity ? 1e9 : r1(k.life), value: k.value })),
      dmg: this.world ? this.world.damage : {},
    };
  };
  G.sendWorld = function () { if (isHost() && this.world) Net.send({ type: 'world', rows: this.world.rows.map((r) => r.join('')) }); };

  // the host tells the friend about dug blocks, sparkles and sounds as they happen
  const set = FC.World.prototype.set;
  FC.World.prototype.set = function (tx, ty, ch) {
    set.call(this, tx, ty, ch);
    if (isHost() && FC.game && this === FC.game.world) Net.send({ type: 'tile', tx, ty, ch });
  };
  const burst = G.burst;
  G.burst = function (x, y, color, n, up) {
    burst.call(this, x, y, color, n, up);
    if (isHost()) Net.send({ type: 'burst', x: r1(x), y: r1(y), color, n, up: !!up });
  };
  const sfx = FC.Audio.sfx;
  FC.Audio.sfx = (n) => { sfx(n); if (isHost() && n !== 'text' && n !== 'drip') Net.send({ type: 'sfx', n }); };

  // ------------------------------------------------------------ joining
  G.updateJoin = function () {
    if (this.joining && !Net.connected && this.t - this.joinStart > 20) {
      Net.leave(); this.joining = false; this.netMsg = "Couldn't connect. Check the code, or ask your friend to host again.";
    }
  };
  G.typeCode = function (e) {
    if (this.joining) return;
    if (e.key === 'Backspace') this.codeTyped = this.codeTyped.slice(0, -1);
    else if (e.key === 'Enter' && this.codeTyped.length === 4) this.connectTo(this.codeTyped);
    else if (/^[a-zA-Z0-9]$/.test(e.key) && this.codeTyped.length < 4) this.codeTyped = Net.cleanCode(this.codeTyped + e.key);
    else return;
    FC.Audio.sfx('select');
  };
  G.connectTo = function (code) {
    this.joining = true; this.joinStart = this.t; this.netMsg = 'Connecting...';
    Net.join(code, {
      connected: () => { this.netMsg = 'Connected! Waiting for the host to start...'; },
      data: (m) => this.guestGotData(m),
      closed: () => this.friendLeft(),
      error: (e) => { if (!Net.connected) { Net.leave(); this.joining = false; this.netMsg = Net.friendly(e); } },
    });
  };
  addEventListener('keydown', (e) => {
    const g = FC.game;
    if (!g) return;
    if (g.state === 'join') {
      if (e.key === 'Escape') { Net.leave(); g.state = 'online'; g.joining = false; return; }   // (letters like P must not count as pause here)
      g.typeCode(e);
    }
    // L on the pause screen leaves an online game
    if (e.code === 'KeyL' && g.state === 'pause' && (Net.role || (g.save && g.save.online))) g.leaveOnline();
  });

  // ------------------------------------------------------------ the friend's side
  G.guestGotData = function (m) {
    if (!m) return;
    if (m.type === 'full') { Net.leave(); this.joining = false; this.netMsg = 'That game already has two players.'; return; }
    if (m.type === 'world') {
      const w = new FC.World(FC.CAVE, []);
      w.rows = m.rows.map((r) => r.split('')); w.renderAll();
      this.world = w; this.cam = this.cam || { x: 0, y: 0 }; this.camSnap = true;
    } else if (m.type === 'tile') { if (this.world) this.world.set(m.tx, m.ty, m.ch); }
    else if (m.type === 'burst') this.burst(m.x, m.y, m.color, m.n, m.up);
    else if (m.type === 'sfx') FC.Audio.sfx(m.n);
    else if (m.type === 'snap') { this.guest = true; this.applySnapshot(m); }
  };
  G.applySnapshot = function (s) {
    const E = FC.Entities;
    Object.assign(this, { state: s.st, fadeA: s.fade, shake: s.shake, wakeT: s.wake, overT: s.over, scene: s.sc, sceneT: s.sct,
      crackAt: s.crack ? 1 : null, invSel: s.isel, invMsg: s.imsg, save: s.save, dialog: s.dlg, banner: s.ban, hint: s.hint, floaters: s.fl || [] });
    this.online = true;
    const old = this.players || [];
    this.players = s.pl.map((d, i) => {
      let p = old[i];
      const fresh = !p || p.who !== d.who;
      if (fresh) p = Object.create(E.Player.prototype);
      const { x, y, f, ...rest } = d;
      Object.assign(p, rest, { facing: f ? { label: f } : null, gx: x, gy: y });
      if (fresh || Math.hypot(p.x - x, p.y - y) > 200) { p.x = x; p.y = y; }
      return p;
    });
    const before = new Map((this.enemies || []).map((e) => [e.id, e]));
    this.enemies = s.en.map((d) => {
      let e = before.get(d.id);
      if (!e || e.kind !== d.kind) { e = Object.create((d.kind === 'bat' ? E.Bat : E.Slime).prototype); e.x = d.x; e.y = d.y; }
      const { x, y, ...rest } = d;
      return Object.assign(e, rest, { gx: x, gy: y });
    });
    this.pickups = s.pk.map((d) => Object.assign(Object.create(E.Pickup.prototype), d, { bw: 18, bh: 18 }));
    if (this.world) this.world.damage = s.dmg || {};
  };
  G.guestUpdate = function (dt) {
    this.t += dt;
    // send my key presses to the host
    const mine = FC.Input.local(), heldKey = mine.held.sort().join();
    this.hb = (this.hb || 0) + 1;
    if (mine.pressed.length || heldKey !== this.lastHeld || this.hb > 20) { Net.send({ type: 'input', held: mine.held, pressed: mine.pressed }); this.lastHeld = heldKey; this.hb = 0; }
    // glide everyone toward where the host says they are
    for (const e of [...(this.players || []), ...(this.enemies || [])]) if (e.gx != null) { e.x += (e.gx - e.x) * 0.45; e.y += (e.gy - e.y) * 0.45; }
    for (const k of this.pickups || []) k.t += dt;
    for (const q of this.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav || 0) * dt; q.life -= dt; }
    this.particles = this.particles.filter((q) => q.life > 0);
    if (this.world && this.players && this.players.length) { this.updateCamera(this.camSnap); this.camSnap = false; }
  };

  // ------------------------------------------------------------ screens
  const box = (ctx, D, x, y, w, h) => { D.rr(ctx, x, y, w, h, 16); ctx.fillStyle = 'rgba(22,16,34,0.95)'; ctx.fill(); ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 3; ctx.stroke(); };
  G.drawOnline = function (ctx) {
    const D = FC.Draw, W = this.W, H = this.H;
    this.drawTitleBackground(ctx);
    D.text(ctx, 'Play Online', W / 2, 150, { size: 64, align: 'center', color: '#ffe9a8' });
    this.onlineItems().forEach((item, i) => {
      const sel = i === (this.onlineSel || 0);
      D.text(ctx, (sel ? '▶ ' : '') + item, W / 2, 270 + i * 54, { size: 36, align: 'center', color: sel ? '#fff' : '#9a8cb0' });
    });
    D.text(ctx, 'The host plays Violet. The friend who joins plays Otis.', W / 2, H - 70, { size: 22, align: 'center', color: '#d8c8f0' });
    D.text(ctx, 'Only people you give your code to can join.', W / 2, H - 40, { size: 20, align: 'center', color: '#b8a8d0' });
  };
  G.drawLobby = function (ctx) {
    const D = FC.Draw, W = this.W, H = this.H;
    this.drawTitleBackground(ctx);
    box(ctx, D, W / 2 - 320, 110, 640, 400);
    D.text(ctx, 'Your invite code', W / 2, 180, { size: 30, align: 'center', color: '#d8c8f0' });
    D.text(ctx, this.code ? `CAVE-${this.code}` : '. . .', W / 2, 290, { size: 96, align: 'center', color: '#ffe9a8' });
    D.text(ctx, 'Tell your friend to choose Play Online, then Join a friend, and type this code.', W / 2, 360, { size: 20, align: 'center', color: '#b8a8d0' });
    if (this.netMsg) D.text(ctx, this.netMsg + (this.code && !Net.connected ? ' '.padEnd(1 + Math.floor(this.t * 2) % 4, '.') : ''), W / 2, 430, { size: 24, align: 'center' });
    D.text(ctx, 'Esc to cancel', W / 2, H - 40, { size: 20, align: 'center', color: '#b8a8d0' });
  };
  G.drawJoin = function (ctx) {
    const D = FC.Draw, W = this.W, H = this.H;
    this.drawTitleBackground(ctx);
    box(ctx, D, W / 2 - 320, 110, 640, 400);
    D.text(ctx, "Type your friend's code", W / 2, 180, { size: 30, align: 'center', color: '#d8c8f0' });
    const shown = 'CAVE-' + (this.codeTyped + '____').slice(0, 4);
    D.text(ctx, shown, W / 2, 290, { size: 96, align: 'center', color: '#ffe9a8' });
    D.text(ctx, this.joining ? '' : 'Type the 4 letters/numbers, then press Enter', W / 2, 360, { size: 20, align: 'center', color: '#b8a8d0' });
    if (this.netMsg) D.text(ctx, this.netMsg, W / 2, 430, { size: 24, align: 'center' });
    D.text(ctx, 'Esc to go back', W / 2, H - 40, { size: 20, align: 'center', color: '#b8a8d0' });
  };
})();
