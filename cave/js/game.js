// The game itself: title, choosing your hero, the intro, exploring, dialog and the screen on top.
FC.Game = class {
  constructor(canvas) {
    const C = FC.CONFIG;
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.W = C.WIDTH; this.H = C.HEIGHT;
    this.dark = document.createElement('canvas'); this.dark.width = this.W; this.dark.height = this.H;
    this.darkCtx = this.dark.getContext('2d');
    this.t = 0; this.state = 'title'; this.menu = 0; this.pick = 0;
    this.fadeA = 1; this.fading = null; this.shake = 0;
    this.dialog = null; this.banner = null; this.hint = null; this.particles = []; this.floaters = [];
    this.saved = FC.Save.load();
  }

  // ------------------------------------------------------------ helpers
  fadeTo(cb) { if (!this.fading) this.fading = { out: true, cb }; }
  get two() { return !!(this.save && this.save.two); }
  say(lines, onDone) {
    const H = FC.STORY.heroes, me = H[this.save ? this.save.who : 'otis'].name;
    const other = this.two ? H[this.save.who2].name : '';
    const fill = (s) => s && s.replace(/\{me\}/g, me).replace(/\{other\}/g, other).replace(/\{friend\}/g, FC.CONFIG.FRIEND);
    const mode = this.two ? 'two' : 'one';
    const keep = lines.filter((l) => !l[2] || l[2] === mode);
    this.dialog = { lines: keep.map(([who, txt]) => [fill(who), fill(txt)]), i: 0, shown: 0, onDone };
  }
  // the heroes who are awake (not knocked out)
  get awake() { return this.players.filter((p) => !p.down); }
  get player() { return this.players && this.players[0]; }
  nearestPlayer(x, y) {
    const list = this.awake.length ? this.awake : this.players;
    return list.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
  }
  get locked() { return !!this.dialog || this.state !== 'play'; }

  newGame(who, two = false, online = false) {
    this.save = { online, two, who, who2: two ? 'otis' : null, pick: false, green: 0, blue: 0, tool: 'dull', items: { torch: 0, snack: 0 }, torches: [], taken: [], dug: [], notesRead: [], x: null, y: null, introDone: false };
    FC.Save.write(this.save);
  }
  writeSave() {
    if (!this.save || !this.players || FC.Net.role === 'guest') return;
    const [a, b] = this.players;
    this.save.x = Math.round(a.x); this.save.y = Math.round(a.y);
    if (b) { this.save.x2 = Math.round(b.x); this.save.y2 = Math.round(b.y); }
    FC.Save.write(this.save);
  }

  startPlay() {
    const T = FC.CONFIG.TILE;
    // fill in anything an older save doesn't have yet
    const sv = this.save;
    sv.dug = sv.dug || []; sv.torches = sv.torches || []; sv.items = sv.items || { torch: 0, snack: 0 };
    sv.tool = sv.tool || 'dull';
    if (sv.green == null) { sv.green = sv.gems || 0; sv.blue = 0; delete sv.gems; }
    this.world = new FC.World(FC.CAVE, this.save.dug);
    if (this.save.pick && this.world.chest) this.world.rows[this.world.chest.ty][this.world.chest.tx] = 'O', this.world.drawTile(this.world.chest.tx, this.world.chest.ty);
    const s = this.world.start;
    this.startX = (s.tx + 0.5) * T; this.startY = (s.ty + 1) * T - 4;
    this.online = !!sv.online;
    FC.Input.setPlayers(this.two && !this.online ? 2 : 1);   // online: the friend's keys come over the internet
    const px = sv.x != null ? sv.x : this.startX, py = sv.y != null ? sv.y : this.startY;
    this.players = [new FC.Entities.Player(px, py, sv.who, 0)];
    if (this.two && (!this.online || FC.Net.connected)) {
      const x2 = sv.x2 != null ? sv.x2 : this.startX + 40, y2 = sv.y2 != null ? sv.y2 : this.startY;
      this.players.push(new FC.Entities.Player(x2, y2, sv.who2, 1));
    }
    this.pickups = this.world.pickups
      .filter((p) => !this.save.taken.includes(p.id))
      .map((p) => new FC.Entities.Pickup(p.kind, (p.tx + 0.5) * T, (p.ty + 1) * T - 6, p.id, Infinity, p.value || 1));
    for (const p of this.players) p.sharp = sv.tool === 'sharp';
    this.spawnEnemies();
    this.particles = []; this.region = null; this.banner = null; this.hint = null;
    this.saveTimer = 0;
    this.state = 'play';
    this.cam = { x: 0, y: 0 }; this.updateCamera(true);
    this.sendWorld();
    if (!this.save.introDone) {
      for (const p of this.players) p.dir = 'down';
      this.wakeT = 1.6;   // lie still for a moment, then talk
    } else this.wakeT = 0;
  }
  spawnEnemies() {
    const T = FC.CONFIG.TILE, E = FC.Entities;
    this.enemies = this.world.spawns.map((s, i) => Object.assign(new (s.kind === 'bat' ? E.Bat : E.Slime)((s.tx + 0.5) * T, (s.ty + 1) * T - 4), { id: `${i}.${this.t}` }));
  }

  // ------------------------------------------------------------ update
  update(dt) {
    if (this.guest && FC.Net.role === 'guest') { this.guestUpdate(dt); return; }   // online friend: the host runs the game
    this.updateGame(dt);
    this.netAfterUpdate();
  }
  updateGame(dt) {
    this.t += dt;
    const I = FC.Input;
    if (this.fading) {
      this.fadeA += (this.fading.out ? 1 : -1) * dt * 2.5;
      if (this.fading.out && this.fadeA >= 1) { this.fadeA = 1; const cb = this.fading.cb; this.fading = { out: false }; if (cb) cb(); }
      else if (!this.fading.out && this.fadeA <= 0) { this.fadeA = 0; this.fading = null; }
      if (this.fading && this.fading.out) return;
    } else if (this.fadeA > 0) this.fadeA = Math.max(0, this.fadeA - dt * 2);

    if (this.dialog) { this.updateDialog(dt); return; }

    if (this.state === 'title') this.updateTitle();
    else if (this.state === 'select') this.updateSelect();
    else if (this.state === 'intro') this.updateIntro(dt);
    else if (this.state === 'play') this.updatePlay(dt);
    else if (this.state === 'pause') { if (I.pressed('pause') || I.confirm()) this.state = 'play'; }
    else if (this.state === 'inventory') this.updateInventory();
    else if (this.state === 'online') this.updateOnlineMenu();
    else if (this.state === 'join') this.updateJoin();
    else if (this.state === 'lobby') { if (I.pressed('pause')) { FC.Net.leave(); this.state = 'online'; } }
    else if (this.state === 'gameover') {
      this.overT += dt;
      if (this.overT > 1.2 && I.confirm()) this.fadeTo(() => this.respawn());
    }
  }

  updateDialog(dt) {
    const d = this.dialog, line = d.lines[d.i][1];
    const before = Math.floor(d.shown);
    d.shown = Math.min(line.length, d.shown + dt * 50);
    if (Math.floor(d.shown) !== before && Math.floor(d.shown) % 3 === 0) FC.Audio.sfx('text');
    if (FC.Input.pressed('pause')) {          // Esc closes the message right away
      this.dialog = null; if (d.onDone) d.onDone(); return;
    }
    if (FC.Input.confirm()) {
      if (d.shown < line.length) d.shown = line.length;
      else if (++d.i >= d.lines.length) { this.dialog = null; if (d.onDone) d.onDone(); }
      else d.shown = 0;
    }
  }

  updateTitle() {
    const I = FC.Input, items = this.titleItems();
    if (I.pressed('up')) { this.menu = (this.menu + items.length - 1) % items.length; FC.Audio.sfx('select'); }
    if (I.pressed('down')) { this.menu = (this.menu + 1) % items.length; FC.Audio.sfx('select'); }
    if (I.confirm()) {
      FC.Audio.sfx('confirm');
      this.notice = null;
      if (items[this.menu] === 'Continue') { this.save = this.saved; this.fadeTo(() => this.startPlay()); }
      else if (items[this.menu] === 'Play Online') { this.state = 'online'; this.onlineSel = 0; }
      else { this.selectTwo = items[this.menu] === '2 Players'; this.state = 'select'; this.pick = 0; }
    }
  }
  titleItems() { return this.saved ? ['Continue', '1 Player', '2 Players', 'Play Online'] : ['1 Player', '2 Players', 'Play Online']; }

  updateSelect() {
    const I = FC.Input;
    if (!this.selectTwo && (I.pressed('left') || I.pressed('right'))) { this.pick = 1 - this.pick; FC.Audio.sfx('select'); }
    if (I.pressed('pause')) { this.state = 'title'; return; }
    if (I.confirm()) {
      FC.Audio.sfx('confirm');
      if (this.selectTwo) this.newGame('violet', true);     // 2 players: Violet is player 1, Otis is player 2
      else this.newGame(this.pick === 0 ? 'otis' : 'violet');
      this.saved = this.save;
      this.fadeTo(() => this.startIntro(0));
    }
  }

  startIntro(n) {
    this.state = 'intro'; this.scene = n; this.sceneT = 0;
    const sc = FC.STORY.intro[n];
    if (sc.scene === 'site') this.crackAt = null;
    this.say(sc.lines, () => {
      if (n + 1 < FC.STORY.intro.length) this.fadeTo(() => this.startIntro(n + 1));
      else this.fadeTo(() => this.startPlay());
    });
    if (sc.scene === 'fall') FC.Audio.sfx('fall');
  }
  updateIntro(dt) {
    this.sceneT += dt;
    const sc = FC.STORY.intro[this.scene];
    if (sc.scene === 'site' && this.dialog && this.dialog.i === 1 && !this.crackAt) { this.crackAt = this.t; FC.Audio.sfx('crack'); this.shake = 0.5; }
    this.shake = Math.max(0, this.shake - dt);
  }

  updatePlay(dt) {
    const I = FC.Input;
    if (I.pressed('pause') && !this.dialog) { this.state = 'pause'; return; }
    if (I.pressed('inv') && !this.dialog && !(this.wakeT > 0)) { this.state = 'inventory'; this.invSel = this.invSel || 0; this.invMsg = null; FC.Audio.sfx('select'); return; }
    if (this.wakeT > 0) {
      this.wakeT -= dt;
      if (this.wakeT <= 0 && !this.dialog) this.say(FC.STORY.wake, () => { this.save.introDone = true; this.writeSave(); this.showHint(this.two ? FC.STORY.wakeHint2 : FC.STORY.wakeHint); });
      this.updateCamera(); return;
    }
    if (this.dialog) return;
    this.shake = Math.max(0, this.shake - dt);
    if (this.hint) { this.hint.t -= dt; if (this.hint.t <= 0) this.hint = null; }
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }

    for (const p of this.players) {
      if (p.down) { this.updateKnockedOut(p, dt); continue; }
      const ox = p.x, oy = p.y;
      p.update(dt, this);
      // two players share one screen: you can't walk off away from your partner
      const o = this.players.find((q) => q !== p && !q.down);
      if (o) {
        if (Math.abs(p.x - o.x) > this.W - 120 && Math.abs(p.x - o.x) > Math.abs(ox - o.x)) p.x = ox;
        if (Math.abs(p.y - o.y) > this.H - 150 && Math.abs(p.y - o.y) > Math.abs(oy - o.y)) p.y = oy;
      }
      if (I.pressed('torch', p.index)) this.placeTorch(p);
      if (I.pressed('snack', p.index)) this.eatSnack(p);
      // look at things in front of you
      const f = p.facingTile(this.world);
      p.facing = this.interactAt(f.tx, f.ty, p);
      if (p.facing && I.pressed('use', p.index)) { p.facing.act(); return; }
    }

    for (const e of this.enemies) {
      e.update(dt, this);
      for (const p of this.awake) {
        if (!e.dead && e.hurtT <= 0 && FC.Entities.overlap(FC.Entities.box(e), p.body())) { p.hurt(this, e.damage, e.x, e.y); e.touched(); }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    for (const k of this.pickups) {
      k.update(dt);
      for (const p of this.awake) if (!k.gone && FC.Entities.overlap(FC.Entities.box(k), p.body())) this.collect(k, p);
    }
    this.pickups = this.pickups.filter((k) => !k.gone);

    for (const f of this.floaters) { f.t -= dt; f.y -= 20 * dt; }
    this.floaters = this.floaters.filter((f) => f.t > 0);
    for (const q of this.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav || 0) * dt; q.life -= dt; }
    this.particles = this.particles.filter((q) => q.life > 0);
    // dust falling through the hole
    if (Math.random() < dt * 6) {
      const T = FC.CONFIG.TILE, h = this.world.start;
      this.particles.push({ x: (h.tx + 0.5) * T + (Math.random() - 0.5) * 120, y: (h.ty - 1) * T - 80, vx: (Math.random() - 0.5) * 8, vy: 20 + Math.random() * 20, life: 4, max: 4, color: '#fff3c8', size: 2, dust: true });
    }
    if (Math.random() < dt * 0.25) FC.Audio.sfx('drip');

    const mid = this.middle();
    const r = this.world.regionAt(mid.x, mid.y);
    if (r && r !== this.region) { this.region = r; this.banner = { text: r.name, t: 2.8 }; }

    // out of hearts: with a partner still awake you get back up after a while, otherwise it's game over
    for (const p of this.players) {
      if (p.hp > 0 || p.down) continue;
      if (this.awake.length > 1) { p.down = true; p.downT = FC.CONFIG.REVIVE_TIME; FC.Audio.sfx('die'); this.floater(FC.STORY.knockedOut, p.x, p.y - 60); }
      else { this.state = 'gameover'; this.overT = 0; FC.Audio.sfx('die'); this.writeSave(); break; }
    }

    this.saveTimer += dt;
    if (this.saveTimer > 5) { this.saveTimer = 0; this.writeSave(); }
    this.updateCamera();
  }

  updateKnockedOut(p, dt) {
    p.downT -= dt;
    if (p.downT > 0) return;
    const o = this.awake[0] || p;
    p.down = false; p.hp = 2; p.inv = 2; p.kbT = 0; p.dir = 'down';
    p.x = o.x; p.y = o.y;   // gets back up right next to their partner
    for (const dx of [28, -28, 0]) {
      const b = { x: o.x + dx - p.bw / 2, y: o.y - p.bh, w: p.bw, h: p.bh };
      if (!this.world.rectSolid(b.x, b.y, b.w, b.h, FC.Entities.WALK_SOLID)) { p.x = o.x + dx; break; }
    }
    FC.Audio.sfx('heart');
  }
  middle() {
    const list = this.awake.length ? this.awake : this.players;
    return { x: list.reduce((a, p) => a + p.x, 0) / list.length, y: list.reduce((a, p) => a + p.y, 0) / list.length };
  }

  interactAt(tx, ty, p) {
    const w = this.world, ch = w.get(tx, ty);
    if (ch === 'n') {
      const page = w.noteAt(tx, ty);
      return { label: 'Read', act: () => {
        this.say(FC.STORY.notes[page]);
        if (!this.save.notesRead.includes(page)) { this.save.notesRead.push(page); this.writeSave(); }
      } };
    }
    if (ch === 'C') return { label: 'Open', act: () => this.openChest(p) };
    const d = w.doorAt(tx, ty);
    if (d) return { label: 'Look', act: () => { FC.Audio.sfx('door'); this.shake = 0.15; this.say(FC.STORY.doors[d.ch]); } };
    return null;
  }

  playerAttack(box, p) {
    const E = FC.Entities;
    for (const e of this.enemies) {
      if (e.dead || p.hitList.has(e)) continue;
      if (E.overlap(box, E.box(e))) { p.hitList.add(e); e.hurt(this, p.sharp ? FC.CONFIG.SHARP_DAMAGE : FC.CONFIG.PICKAXE_DAMAGE, p.x, p.y - 10); this.burst(e.x, e.y - 10, '#ffffff', 5); }
    }
    // dig the block in front of you (once per swing)
    const T = FC.CONFIG.TILE, w = this.world;
    if (!p.mined) {
      p.mined = true;
      const f = p.facingTile(this.world), ch = w.get(f.tx, f.ty);
      if (ch === 'C') this.openChest(p);
      else if (this.hitsFor(ch)) this.mine(f.tx, f.ty, ch);
      else if ('x*'.includes(ch)) { this.clunk(f.tx, f.ty); this.floater(p.sharp ? FC.STORY.tooHardSharp : FC.STORY.tooHard, p.x, p.y - 60); }
      else if (ch === '#') { this.clunk(f.tx, f.ty); this.floater(FC.STORY.bedrock, p.x, p.y - 60); }
    }
    // cut mushrooms
    for (let ty = Math.floor(box.y / T); ty <= Math.floor((box.y + box.h) / T); ty++)
      for (let tx = Math.floor(box.x / T); tx <= Math.floor((box.x + box.w) / T); tx++)
        if (w.get(tx, ty) === 'm') {
          w.set(tx, ty, '.');
          FC.Audio.sfx('cut');
          this.burst((tx + 0.5) * T, (ty + 0.6) * T, '#5fe0d0', 10, true);
          this.maybeDrop((tx + 0.5) * T, (ty + 1) * T - 6, 0.6);
        }
  }
  mine(tx, ty, ch) {
    const T = FC.CONFIG.TILE, w = this.world, key = `${tx},${ty}`;
    const hits = (w.damage[key] || 0) + 1;
    const cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
    const color = { d: '#8e6545', p: '#756252', G: '#79f0a6', x: '#9a9aa4' }[ch];
    this.burst(cx, cy, color, 5);
    if (hits < this.hitsFor(ch)) { w.damage[key] = hits; FC.Audio.sfx('hit'); this.shake = 0.06; return; }
    delete w.damage[key];
    w.set(tx, ty, '.');
    this.save.dug.push(key);
    FC.Audio.sfx('cut'); this.shake = 0.1;
    this.burst(cx, cy, color, 14, true);
    if (ch === 'G') this.pickups.push(new FC.Entities.Pickup('bluegem', cx, (ty + 1) * T - 6, null, 15));
    else if (Math.random() < (ch === 'p' ? 0.07 : 0.04)) this.pickups.push(new FC.Entities.Pickup('gem', cx, (ty + 1) * T - 6, null, 10));
  }
  hitsFor(ch) { return (this.save.tool === 'sharp' ? FC.World.HITS_SHARP : FC.World.HITS)[ch]; }
  clunk(tx, ty) {
    const T = FC.CONFIG.TILE;
    FC.Audio.sfx('hit'); this.shake = 0.08;
    this.burst((tx + 0.5) * T, (ty + 0.5) * T, '#d8d8e0', 6);
  }
  floater(text, x, y) {
    if (this.floaters.some((f) => f.text === text)) return;
    this.floaters.push({ text, x, y, t: 1.6 });
  }
  openChest(p) {
    const w = this.world, c = w.chest;
    if (!c || this.save.pick) return;
    w.set(c.tx, c.ty, 'O');
    this.save.pick = true; FC.Audio.sfx('item');
    for (const q of this.players) q.dir = 'down';
    this.writeSave();
    this.say(FC.STORY.chest, () => this.showHint(FC.STORY.pickHint));
  }
  enemyDied(e) {
    this.burst(e.x, e.y - 10, e.kind === 'bat' ? '#8a6ab0' : '#6be07a', 14);
    this.maybeDrop(e.x, e.y, 1);
  }
  maybeDrop(x, y, mult) {
    const C = FC.CONFIG, r = Math.random();
    if (r < C.DROP_HEART * mult && this.players.some((p) => p.hp < p.maxHp)) this.pickups.push(new FC.Entities.Pickup('heart', x, y, null, 10));
    else if (r < (C.DROP_HEART + C.DROP_GEM) * mult) this.pickups.push(new FC.Entities.Pickup('gem', x, y, null, 10));
  }
  collect(k, p) {
    k.gone = true;
    if (k.id) this.save.taken.push(k.id);
    if (k.kind === 'gem') { this.save.green = Math.min(999, this.save.green + k.value); FC.Audio.sfx('gem'); }
    else if (k.kind === 'bluegem') { this.save.blue = Math.min(999, this.save.blue + k.value); FC.Audio.sfx('gem'); this.burst(k.x, k.y - 10, '#7cc4ff', 8); }
    else if (k.kind === 'heart') { p.hp = Math.min(p.maxHp, p.hp + 2); FC.Audio.sfx('heart'); }
    this.writeSave();
  }
  burst(x, y, color, n, up = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 90;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (up ? 60 : 0), grav: up ? 200 : 0, life: 0.5, max: 0.5, color, size: 3 });
    }
  }
  showHint(text) { this.hint = { text, t: 6 }; }

  respawn() {
    this.players.forEach((p, i) => {
      p.x = this.startX + i * 40; p.y = this.startY; p.hp = p.maxHp; p.inv = 0; p.kbT = 0; p.dir = 'down'; p.down = false;
    });
    this.spawnEnemies();
    this.pickups = this.pickups.filter((k) => k.id);
    this.state = 'play';
    this.writeSave();
    this.updateCamera(true);
  }

  updateCamera(snap) {
    const p = this.middle(), w = this.world;
    const tx = Math.max(0, Math.min(w.pxW - this.W, p.x - this.W / 2));
    const ty = Math.max(0, Math.min(w.pxH - this.H, p.y - 20 - this.H / 2));
    if (snap) { this.cam.x = tx; this.cam.y = ty; }
    else { this.cam.x += (tx - this.cam.x) * 0.15; this.cam.y += (ty - this.cam.y) * 0.15; }
  }

  // ------------------------------------------------------------ drawing
  // Everything is drawn onto a small picture (1/PIXEL of the size) and then blown up
  // without smoothing, which gives the chunky pixel look. Small text is added sharp on top.
  draw() {
    const P = FC.CONFIG.PIXEL, main = this.ctx;
    if (!this.low || this.lowP !== P) {
      this.low = document.createElement('canvas');
      this.low.width = Math.ceil(this.W / P); this.low.height = Math.ceil(this.H / P);
      this.lowCtx = this.low.getContext('2d'); this.lowP = P;
      FC.pixelLayers = { art: this.lowCtx, P, SHARP_BELOW: 34, queue: [] };
    }
    FC.pixelLayers.queue = [];
    const ctx = this.lowCtx;
    ctx.setTransform(1 / P, 0, 0, 1 / P, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * 8 * this.shake * 4, (Math.random() - 0.5) * 8 * this.shake * 4);
    ctx.fillStyle = '#000'; ctx.fillRect(-20, -20, this.W + 40, this.H + 40);
    if (this.state === 'title') this.drawTitle(ctx);
    else if (this.state === 'online') this.drawOnline(ctx);
    else if (this.state === 'lobby') this.drawLobby(ctx);
    else if (this.state === 'join') this.drawJoin(ctx);
    else if (this.state === 'select') this.drawSelect(ctx);
    else if (this.state === 'intro') this.drawIntro(ctx);
    else this.drawPlay(ctx);
    ctx.restore();
    if (this.dialog) this.drawDialog(ctx);
    if (this.state === 'pause') this.drawPause(ctx);
    if (this.state === 'inventory') this.drawInventory(ctx);
    if (this.state === 'gameover') this.drawGameOver(ctx);
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.imageSmoothingEnabled = false;
    main.drawImage(this.low, 0, 0, this.low.width * P, this.low.height * P);
    for (const f of FC.pixelLayers.queue) f(main);
    if (this.fadeA > 0) { main.fillStyle = `rgba(0,0,0,${Math.min(1, this.fadeA)})`; main.fillRect(0, 0, this.W, this.H); }
  }

  drawPlay(ctx) {
    if (!this.world || !this.players || !this.players.length) { FC.Draw.text(ctx, 'Loading the cave...', this.W / 2, this.H / 2, { size: 32, align: 'center' }); return; }
    const D = FC.Draw, T = FC.CONFIG.TILE, w = this.world, t = this.t, P = FC.CONFIG.PIXEL;
    const cx = Math.round(this.cam.x / P) * P, cy = Math.round(this.cam.y / P) * P;   // whole big pixels: keeps the art crisp
    ctx.drawImage(w.bg, cx, cy, this.W, this.H, 0, 0, this.W, this.H);
    const x0 = Math.floor(cx / T), y0 = Math.floor(cy / T), x1 = x0 + Math.ceil(this.W / T) + 1, y1 = y0 + Math.ceil(this.H / T) + 1;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (w.get(tx, ty) === '~') D.waterShine(ctx, tx, ty, t, cx, cy);
    for (const d of w.doors) D.door(ctx, d, t, cx, cy);
    for (const key in w.damage) {
      const [tx, ty] = key.split(',').map(Number);
      D.cracks(ctx, tx * T - cx, ty * T - cy, w.damage[key] / (this.hitsFor(w.get(tx, ty)) || 1));
    }

    ctx.save(); ctx.translate(-cx, -cy);
    const torches = this.save.torches.map((k) => { const [tx, ty] = k.split(',').map(Number); return { y: (ty + 1) * T - 6, draw: (c) => D.torch(c, (tx + 0.5) * T, (ty + 1) * T - 6, t, tx * 7 + ty) }; });
    const things = [...torches, ...this.pickups, ...this.enemies, ...this.players].sort((a, b) => a.y - b.y);
    for (const k of things) {
      if (this.players.includes(k) && (this.wakeT > 0 || k.down)) { this.drawLyingDown(ctx, k); continue; }
      k.draw(ctx, t);
    }
    for (const q of this.particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max) * (q.dust ? 0.6 : 1);
      ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    this.drawLights(ctx, cx, cy, x0, y0, x1, y1);

    // things that glow in the dark go on top of the darkness
    ctx.save(); ctx.translate(-cx, -cy);
    for (const e of this.enemies) if (e.kind === 'bat') D.batEyes(ctx, e, t);
    for (const f of this.floaters) D.text(ctx, f.text, f.x, f.y, { size: 20, align: 'center', color: '#ffe9a8', alpha: Math.min(1, f.t * 2) });
    ctx.restore();

    for (const p of this.players) {
      if (!p.facing || p.down || this.dialog || this.wakeT > 0) continue;
      const key = this.two && p.index === 1 && !this.online ? 'Enter' : 'E';
      const label = `${key}: ${p.facing.label}`, bw = 26 + label.length * 8;
      const bx = p.x - cx, by = p.y - cy - 72;
      D.rr(ctx, bx - bw / 2, by - 14, bw, 24, 8); ctx.fillStyle = 'rgba(20,14,30,0.85)'; ctx.fill();
      D.text(ctx, label, bx, by + 5, { size: 18, align: 'center', color: '#ffe9a8' });
    }
    this.drawHud(ctx);
  }

  drawLyingDown(ctx, p) {
    const P = FC.CONFIG.PIXEL;
    FC.Draw.ellipse(ctx, p.x, p.y - 2, 30, 6, 'rgba(0,0,0,0.35)');
    ctx.save(); ctx.translate(Math.round((p.x - 30) / P) * P, Math.round((p.y - 4) / P) * P); ctx.rotate(-Math.PI / 2);
    FC.Draw.person(ctx, p.who, 0, 0, 'down', 0, false, { noShadow: true, scale: 1 });
    ctx.restore();
    if (p.down) {   // knocked out: stars and a countdown
      for (let i = 0; i < 3; i++) {
        const a = this.t * 3 + i * 2.1;
        FC.Draw.text(ctx, '★', p.x - 14 + Math.cos(a) * 16, p.y - 26 + Math.sin(a) * 5, { size: 16, color: '#ffe066' });
      }
      FC.Draw.text(ctx, `${Math.ceil(p.downT)}`, p.x, p.y - 44, { size: 20, align: 'center', color: '#ffb0b0' });
    } else FC.Draw.text(ctx, 'z', p.x + 18, p.y - 22 - (this.t * 10 % 10), { size: 18, alpha: 0.7 });
  }

  drawLights(ctx, cx, cy, x0, y0, x1, y1) {
    const C = FC.CONFIG, T = C.TILE, d = this.darkCtx, w = this.world, t = this.t;
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, this.W, this.H);
    d.fillStyle = `rgba(4,3,10,${C.DARKNESS})`; d.fillRect(0, 0, this.W, this.H);
    d.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a = 1) => {
      const g = d.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const glows = [];
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const ch = w.get(tx, ty), x = (tx + 0.5) * T - cx, y = (ty + 0.7) * T - cy;
      if (ch === '*') { const k = 1 + 0.08 * Math.sin(t * 2 + tx); light(x, y, 80 * k, 0.65); glows.push([x, y, 70 * k, '190,120,255', 0.09]); }
      else if (ch === 'm') { light(x, y, 52, 0.5); glows.push([x, y, 40, '90,230,210', 0.12]); }
    }
    for (const dr of w.doors) {
      const x = (dr.x + dr.w / 2) * T - cx, y = (dr.y + dr.h / 2) * T - cy;
      if (x > -150 && x < this.W + 150 && y > -150 && y < this.H + 150) {
        light(x, y, 90, 0.45);
        const col = dr.ch === 'F' ? '255,240,200' : FC.DOOR_LOOK[dr.ch].color.match(/\w\w/g).map((h) => parseInt(h, 16)).join(',');
        glows.push([x, y, 70, col, 0.12]);
      }
    }
    // light falling through the hole
    const hx = (w.start.tx + 0.5) * T - cx, hy = (w.start.ty - 0.5) * T - cy;
    light(hx, hy, 210, 1);
    glows.push([hx, hy, 170, '255,230,170', 0.12]);
    // each hero's phone flashlight
    for (const p of this.players) {
    const px = p.x - cx, py = p.y - 18 - cy;
    const flick = 1 + 0.025 * Math.sin(t * 13 + p.index * 2) + 0.015 * Math.sin(t * 31);
    light(px, py, C.FLASHLIGHT_RADIUS * flick * (p.down ? 0.6 : 1), 0.95);
    if (this.wakeT <= 0 && !p.down) {
      const ang = { down: Math.PI / 2, up: -Math.PI / 2, left: Math.PI, right: 0 }[p.dir];
      const reach = C.FLASHLIGHT_REACH * flick;
      const g = d.createRadialGradient(px, py, 10, px, py, reach);
      g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.6, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.beginPath(); d.moveTo(px, py); d.arc(px, py, reach, ang - 0.5, ang + 0.5); d.closePath(); d.fill();
    }
    }
    for (const k of this.save.torches) {
      const [tx, ty] = k.split(',').map(Number), x = (tx + 0.5) * T - cx, y = (ty + 0.3) * T - cy;
      if (x < -250 || y < -250 || x > this.W + 250 || y > this.H + 250) continue;
      const r = C.TORCH_LIGHT * (1 + 0.04 * Math.sin(t * 9 + tx));
      light(x, y, r, 0.95); glows.push([x, y, r * 0.7, '255,170,80', 0.14]);
    }
    for (const q of this.particles) if (!q.dust) light(q.x - cx, q.y - cy, 14, 0.5);
    d.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.dark, 0, 0);

    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, col, a] of glows) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  drawHud(ctx) {
    if (this.state === 'inventory' || this.state === 'pause') return;   // those screens cover it
    const D = FC.Draw, s = this.save;
    // hearts: one row per hero (with their name in 2-player games)
    let y = 16;
    for (const p of this.players) {
      let x = 30;
      if (this.two) { D.text(ctx, FC.STORY.heroes[p.who].name, 18, y + 20, { size: 20, color: p.index === 0 ? '#d8b0ff' : '#9cc4ff' }); x = 92; }
      for (let i = 0; i < p.maxHp / 2; i++) D.heart(ctx, x + i * 34, y, 26, Math.max(0, Math.min(2, p.hp - i * 2)));
      y += 34;
    }
    const gy = y + 18;
    D.gem(ctx, 30, gy, 10, 'green'); D.text(ctx, `${s.green}`, 48, gy + 9, { size: 26 });
    D.gem(ctx, 110, gy, 10, 'blue'); D.text(ctx, `${s.blue}`, 128, gy + 9, { size: 26 });
    if (s.items.torch) { D.torch(ctx, 30, gy + 52, this.t); D.text(ctx, `${s.items.torch}`, 48, gy + 44, { size: 20 }); }
    if (s.items.snack) { D.snack(ctx, 110, gy + 40); D.text(ctx, `${s.items.snack}`, 128, gy + 44, { size: 20 }); }
    if (s.pick && !this.dialog) D.text(ctx, 'I: Inventory', 22, this.H - 18, { size: 18, color: '#b8a8d0' });
    // the four element keys you still need (empty for now)
    for (let i = 1; i <= 4; i++) {
      const L = FC.DOOR_LOOK[i], x = this.W - 160 + (i - 1) * 36, y = 32;
      D.rr(ctx, x - 15, y - 15, 30, 30, 6); ctx.fillStyle = 'rgba(10,8,16,0.7)'; ctx.fill();
      ctx.strokeStyle = L.color; ctx.globalAlpha = 0.35; ctx.lineWidth = 2; D.shape(ctx, L.shape, x, y, 9); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (this.banner) {
      const a = Math.min(1, this.banner.t, (2.8 - this.banner.t) * 3);
      D.text(ctx, this.banner.text, this.W / 2, 80, { size: 40, align: 'center', color: '#ffe9a8', alpha: a });
    }
    if (this.hint) {
      const a = Math.min(1, this.hint.t);
      ctx.globalAlpha = a;
      D.rr(ctx, this.W / 2 - 230, this.H - 64, 460, 40, 12); ctx.fillStyle = 'rgba(10,8,16,0.75)'; ctx.fill();
      ctx.globalAlpha = 1;
      D.text(ctx, this.hint.text, this.W / 2, this.H - 37, { size: 22, align: 'center', alpha: a });
    }
  }

  drawDialog(ctx) {
    const D = FC.Draw, d = this.dialog, [who, line] = d.lines[d.i];
    const x = 60, y = this.H - 170, w = this.W - 120, h = 140;
    D.rr(ctx, x, y, w, h, 16); ctx.fillStyle = 'rgba(16,12,26,0.92)'; ctx.fill();
    ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 3; ctx.stroke();
    if (who) {
      D.rr(ctx, x + 20, y - 22, 150, 36, 10); ctx.fillStyle = '#6d3fa3'; ctx.fill();
      D.text(ctx, who, x + 95, y + 4, { size: 24, align: 'center' });
    }
    const lines = D.wrap(ctx, line.slice(0, Math.floor(d.shown)), w - 60, 26);
    lines.slice(0, 4).forEach((l, i) => D.text(ctx, l, x + 30, y + 46 + i * 30, { size: 26 }));
    if (d.shown >= line.length && Math.sin(this.t * 6) > 0) D.text(ctx, '▼', x + w - 34, y + h - 14, { size: 20, color: '#ffe9a8' });
  }

  drawTitleBackground(ctx) {
    const D = FC.Draw, W = this.W, H = this.H, t = this.t;
    const g = ctx.createRadialGradient(W / 2, H * 0.35, 20, W / 2, H * 0.35, W * 0.7);
    g.addColorStop(0, '#3a2a4a'); g.addColorStop(1, '#07050b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // stalactites
    ctx.fillStyle = '#120d16';
    for (let i = 0; i < 24; i++) {
      const x = i * 42 + 10, h = 40 + D.hash(i, 1) * 120;
      ctx.beginPath(); ctx.moveTo(x - 18, 0); ctx.lineTo(x, h); ctx.lineTo(x + 18, 0); ctx.fill();
    }
    // crystals glowing at the bottom
    for (let i = 0; i < 10; i++) {
      const x = 40 + i * 98, h = 30 + D.hash(i, 3) * 60, glow = 0.5 + 0.3 * Math.sin(t * 2 + i);
      ctx.fillStyle = `rgba(160,100,255,${glow})`;
      ctx.beginPath(); ctx.moveTo(x - 12, H); ctx.lineTo(x, H - h); ctx.lineTo(x + 12, H); ctx.fill();
    }
  }
  drawTitle(ctx) {
    const D = FC.Draw, W = this.W, H = this.H;
    this.drawTitleBackground(ctx);
    D.text(ctx, 'The Forgotten Cave', W / 2, 200, { size: 84, align: 'center', color: '#ffe9a8' });
    if (this.notice) D.text(ctx, this.notice, W / 2, 255, { size: 22, align: 'center', color: '#ffb0b0' });
    this.titleItems().forEach((item, i) => {
      const sel = i === this.menu, y = 320 + i * 54;
      D.text(ctx, (sel ? '▶ ' : '') + item, W / 2, y, { size: 38, align: 'center', color: sel ? '#fff' : '#9a8cb0' });
    });
    D.text(ctx, 'Arrows / WASD to choose  ·  Enter or Space to start', W / 2, H - 40, { size: 20, align: 'center', color: '#b8a8d0' });
  }

  drawSelect(ctx) {
    const D = FC.Draw, W = this.W, H = this.H, t = this.t;
    ctx.fillStyle = '#120d18'; ctx.fillRect(0, 0, W, H);
    const two = this.selectTwo;
    D.text(ctx, two ? 'Two players' : 'Choose your hero', W / 2, 90, { size: 56, align: 'center', color: '#ffe9a8' });
    (two ? ['violet', 'otis'] : ['otis', 'violet']).forEach((who, i) => {
      const sel = two || i === this.pick, cx = W / 2 + (i === 0 ? -200 : 200), cy = 330;
      D.rr(ctx, cx - 150, cy - 190, 300, 360, 20);
      ctx.fillStyle = sel ? '#2c1f40' : '#1b1426'; ctx.fill();
      ctx.strokeStyle = sel ? '#ffe9a8' : '#3c2e52'; ctx.lineWidth = sel ? 4 : 2; ctx.stroke();
      const bob = sel ? Math.abs(Math.sin(t * 4)) * 8 : 0;
      D.person(ctx, who, cx, cy + 60 - bob, 'down', 0, false, { scale: 3 });
      const S = FC.STORY.heroes[who];
      if (two) D.text(ctx, i === 0 ? 'PLAYER 1' : 'PLAYER 2', cx, cy - 150, { size: 26, align: 'center', color: i === 0 ? '#d8b0ff' : '#9cc4ff' });
      D.text(ctx, S.name, cx, cy + 112, { size: 42, align: 'center', color: sel ? '#fff' : '#9a8cb0' });
      if (two) {
        const keys = i === 0 ? ['WASD to walk · Space to swing', 'E to look · T torch · H snack'] : ['Arrows to walk · / to swing', 'Enter to look · , torch · M snack'];
        keys.forEach((b, j) => D.text(ctx, b, cx, cy + 142 + j * 24, { size: 18, align: 'center', color: '#b8a8d0' }));
      } else S.blurb.forEach((b, j) => D.text(ctx, b, cx, cy + 142 + j * 24, { size: 20, align: 'center', color: '#b8a8d0' }));
    });
    D.text(ctx, two ? 'Game controllers work too!  ·  Enter or Space to start  ·  Esc to go back' : '← → to choose  ·  Enter or Space to pick',
      W / 2, H - 30, { size: 20, align: 'center', color: '#b8a8d0' });
  }

  drawIntro(ctx) {
    const D = FC.Draw, W = this.W, H = this.H, t = this.sceneT;
    const sc = FC.STORY.intro[this.scene].scene, who = this.save.who, who2 = this.save.who2;
    if (sc === 'dare' || sc === 'site') {
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
      sky.addColorStop(0, '#2b1d4a'); sky.addColorStop(0.6, '#c2557a'); sky.addColorStop(1, '#ffb36b');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // crane
      ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(720, 380); ctx.lineTo(720, 90); ctx.lineTo(420, 90); ctx.moveTo(720, 90); ctx.lineTo(800, 90); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(470, 90); ctx.lineTo(470, 160); ctx.stroke();
      ctx.fillStyle = '#1a1020'; ctx.fillRect(455, 160, 30, 16);
      ctx.fillStyle = '#5a4030'; ctx.fillRect(0, 380, W, H - 380);     // dirt
      ctx.fillStyle = '#4a3428';
      for (let i = 0; i < 40; i++) ctx.fillRect(D.hash(i, 9) * W, 390 + D.hash(i, 8) * 240, 8, 3);
      if (sc === 'dare') {
        // chain-link fence
        ctx.strokeStyle = 'rgba(200,200,210,0.6)'; ctx.lineWidth = 1.5;
        for (let x = 0; x < W; x += 16) { ctx.beginPath(); ctx.moveTo(x, 250); ctx.lineTo(x + 60, 380); ctx.moveTo(x + 60, 250); ctx.lineTo(x, 380); ctx.stroke(); }
        ctx.fillStyle = '#888'; for (let x = 20; x < W; x += 180) ctx.fillRect(x, 240, 6, 145);
        D.rr(ctx, 380, 280, 200, 60, 6); ctx.fillStyle = '#f2d23c'; ctx.fill();
        D.text(ctx, 'KEEP OUT', 480, 323, { size: 38, align: 'center', color: '#1a1020', shadow: false });
        if (who2) { D.person(ctx, who, 240, 560, 'right', 0, false, { scale: 3 }); D.person(ctx, who2, 360, 570, 'right', 0, false, { scale: 3 }); }
        else D.person(ctx, who, 330, 560, 'right', 0, false, { scale: 3 });
        D.person(ctx, 'jack', 640, 560, 'left', 0, false, { scale: 3 });
      } else {
        const cracked = this.crackAt != null;
        ctx.strokeStyle = '#1a0f0a'; ctx.lineWidth = 4;
        if (cracked) {
          ctx.beginPath(); ctx.moveTo(380, 540); ctx.lineTo(450, 520); ctx.lineTo(480, 560); ctx.lineTo(540, 530); ctx.lineTo(590, 555);
          ctx.moveTo(450, 520); ctx.lineTo(440, 480); ctx.moveTo(540, 530); ctx.lineTo(560, 590); ctx.stroke();
        }
        const shake = cracked ? Math.sin(this.t * 50) * 3 : 0;
        if (who2) {
          D.person(ctx, who, 420 + shake, 555, 'down', 0, false, { scale: 3, mouth: cracked ? 'open' : null });
          D.person(ctx, who2, 545 - shake, 560, 'down', 0, false, { scale: 3, mouth: cracked ? 'open' : null });
        } else D.person(ctx, who, 480 + shake, 555, 'down', 0, false, { scale: 3, mouth: cracked ? 'open' : null });
      }
    } else if (sc === 'fall') {
      ctx.fillStyle = '#050307'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
      for (let i = 0; i < 20; i++) { const x = D.hash(i, 2) * W, y = ((D.hash(i, 3) * H) - t * 900) % H; ctx.beginPath(); ctx.moveTo(x, y + H); ctx.lineTo(x, y + H + 60); ctx.stroke(); }
      const r = Math.max(0.3, 2.6 - t * 0.6);
      const fallers = who2 ? [[who, -90, 1], [who2, 90, -1.3]] : [[who, 0, 1]];
      for (const [h, dx, spin] of fallers) {
        ctx.save(); ctx.translate(W / 2 + dx * r * 0.6, H / 2 - 40); ctx.rotate(t * 3 * spin);
        D.person(ctx, h, 0, 30, 'down', 0, false, { scale: r, noShadow: true, mouth: 'open' });
        ctx.restore();
      }
      for (let i = 0; i < 8; i++) { ctx.fillStyle = '#6e5f52'; ctx.fillRect(W / 2 + Math.cos(i * 2 + t) * 120 * r, H / 2 - 40 + Math.sin(i * 3 + t) * 90 * r, 10 * r, 8 * r); }
    }
  }

  // ------------------------------------------------------------ inventory + crafting
  updateInventory() {
    const I = FC.Input, R = FC.RECIPES;
    if (I.pressed('inv') || I.pressed('pause')) { this.state = 'play'; return; }
    if (I.pressed('up')) { this.invSel = (this.invSel + R.length - 1) % R.length; FC.Audio.sfx('select'); }
    if (I.pressed('down')) { this.invSel = (this.invSel + 1) % R.length; FC.Audio.sfx('select'); }
    if (I.confirm()) this.craft(R[this.invSel]);
  }
  canCraft(r) {
    const s = this.save;
    if (r.once && s.tool === r.id) return false;
    return s.green >= r.green && s.blue >= r.blue;
  }
  craft(r) {
    const s = this.save;
    if (!this.canCraft(r)) { FC.Audio.sfx('hurt'); this.invMsg = r.once && s.tool === r.id ? 'You already have it!' : 'Not enough emeralds or sapphires yet.'; return; }
    s.green -= r.green; s.blue -= r.blue;
    FC.Audio.sfx('item');
    if (r.id === 'sharp') {
      s.tool = 'sharp'; for (const p of this.players) p.sharp = true;
      this.state = 'play'; this.say(FC.STORY.crafted.sharp);
    } else { s.items[r.id] = (s.items[r.id] || 0) + 1; this.invMsg = FC.STORY.crafted[r.id]; }
    this.writeSave();
  }
  placeTorch(p) {
    const s = this.save, T = FC.CONFIG.TILE;
    if (!s.items.torch) return;
    const key = `${Math.floor(p.x / T)},${Math.floor((p.y - 4) / T)}`;
    if (s.torches.includes(key)) { this.floater(FC.STORY.noRoom, p.x, p.y - 60); return; }
    s.torches.push(key); s.items.torch--;
    FC.Audio.sfx('confirm'); this.writeSave();
  }
  eatSnack(p) {
    const s = this.save;
    if (!s.items.snack) return;
    if (p.hp >= p.maxHp) { this.floater(FC.STORY.fullHealth, p.x, p.y - 60); return; }
    s.items.snack--; p.hp = Math.min(p.maxHp, p.hp + FC.CONFIG.SNACK_HEAL);
    FC.Audio.sfx('heart'); this.writeSave();
  }
  drawInventory(ctx) {
    const D = FC.Draw, W = this.W, H = this.H, s = this.save, R = FC.RECIPES;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    // left: what you have
    D.rr(ctx, 40, 40, 330, 560, 16); ctx.fillStyle = 'rgba(22,16,34,0.95)'; ctx.fill(); ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 3; ctx.stroke();
    D.text(ctx, 'Inventory', 205, 95, { size: 40, align: 'center', color: '#ffe9a8' });
    const rows = [
      [() => D.gem(ctx, 80, 150, 11, 'green'), `Emeralds: ${s.green}`],
      [() => D.gem(ctx, 80, 200, 11, 'blue'), `Sapphires: ${s.blue}`],
      [() => D.pickaxe(ctx, 72, 236, -0.7, 0.9, s.tool === 'sharp'), s.tool === 'sharp' ? 'Sharp Pickaxe' : 'Dull Pickaxe'],
      [() => D.torch(ctx, 80, 318, this.t), `Torches: ${s.items.torch}   (${this.two ? 'T or ,' : 'T'} to place)`],
      [() => D.snack(ctx, 80, 352), `Cave Snacks: ${s.items.snack}   (${this.two ? 'H or M' : 'H'} to eat)`],
    ];
    rows.forEach(([icon, label], i) => { icon(); D.text(ctx, label, 108, 158 + i * 50, { size: 22 }); });
    D.text(ctx, 'Element keys', 205, 440, { size: 24, align: 'center', color: '#b8a8d0' });
    for (let i = 1; i <= 4; i++) {
      const L = FC.DOOR_LOOK[i], x = 100 + (i - 1) * 70, y = 490;
      D.rr(ctx, x - 22, y - 22, 44, 44, 8); ctx.fillStyle = 'rgba(10,8,16,0.8)'; ctx.fill();
      ctx.strokeStyle = L.color; ctx.globalAlpha = 0.4; ctx.lineWidth = 2; D.shape(ctx, L.shape, x, y, 13); ctx.stroke(); ctx.globalAlpha = 1;
      D.text(ctx, L.element, x, y + 42, { size: 16, align: 'center', color: '#8a7ca0' });
    }
    // right: crafting
    D.rr(ctx, 400, 40, 520, 560, 16); ctx.fillStyle = 'rgba(22,16,34,0.95)'; ctx.fill(); ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 3; ctx.stroke();
    D.text(ctx, 'Crafting', 660, 95, { size: 40, align: 'center', color: '#ffe9a8' });
    R.forEach((r, i) => {
      const y = 130 + i * 110, sel = i === this.invSel, ok = this.canCraft(r);
      const done = r.once && s.tool === r.id;
      D.rr(ctx, 420, y, 480, 96, 12); ctx.fillStyle = sel ? '#3a2a56' : '#21182f'; ctx.fill();
      if (sel) { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3; ctx.stroke(); }
      if (r.id === 'torch') D.torch(ctx, 455, y + 70, this.t);
      else if (r.id === 'snack') D.snack(ctx, 455, y + 50);
      else D.pickaxe(ctx, 446, y + 26, -0.7, 0.9, true);
      D.text(ctx, r.name + (done ? '  ✓' : ''), 490, y + 34, { size: 28, color: ok || done ? '#fff' : '#8a7ca0' });
      D.text(ctx, r.about, 490, y + 62, { size: 17, color: '#b8a8d0' });
      D.gem(ctx, 500, y + 80, 6, 'green'); D.text(ctx, `${r.green}`, 512, y + 86, { size: 18, color: s.green >= r.green ? '#79f0a6' : '#ff8a8a' });
      if (r.blue) { D.gem(ctx, 560, y + 80, 6, 'blue'); D.text(ctx, `${r.blue}`, 572, y + 86, { size: 18, color: s.blue >= r.blue ? '#7cc4ff' : '#ff8a8a' }); }
    });
    if (this.invMsg) D.text(ctx, this.invMsg, 660, 500, { size: 22, align: 'center', color: '#ffe9a8' });
    D.text(ctx, '↑ ↓ choose  ·  Enter or Space to craft  ·  I, Tab or Esc to close', 660, 575, { size: 18, align: 'center', color: '#b8a8d0' });
  }

  drawPause(ctx) {
    const D = FC.Draw, W = this.W, H = this.H;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, W, H);
    D.text(ctx, 'Paused', W / 2, 180, { size: 64, align: 'center', color: '#ffe9a8' });
    const lines = this.two && !this.online
      ? ['Violet (player 1): WASD walk · Space swing · E look', 'T torch · H snack', 'Otis (player 2): Arrows walk · / swing · Enter look', ', torch · M snack',
        'Controllers: A swing · B look · X torch · Y snack', 'I or Tab — inventory & crafting  ·  Esc — pause']
      : ['Arrows / WASD — walk', 'Space or J — swing pickaxe', 'E or Enter — read / look', 'I or Tab — inventory & crafting', 'T — place a torch  ·  H — eat a snack', 'Esc or P — pause'];
    lines.forEach((l, i) => D.text(ctx, l, W / 2, 270 + i * 40, { size: this.two && !this.online ? 24 : 28, align: 'center' }));
    if (this.online) D.text(ctx, 'L — leave the online game', W / 2, 575, { size: 22, align: 'center', color: '#ffb0b0' });
    D.text(ctx, 'Your game saves by itself.', W / 2, 530, { size: 22, align: 'center', color: '#b8a8d0' });
  }

  drawGameOver(ctx) {
    const D = FC.Draw, W = this.W, H = this.H, a = Math.min(1, this.overT);
    ctx.fillStyle = `rgba(20,0,10,${0.75 * a})`; ctx.fillRect(0, 0, W, H);
    D.text(ctx, this.two ? FC.STORY.gameOver2 : FC.STORY.gameOver, W / 2, H / 2 - 10, { size: 56, align: 'center', alpha: a, color: '#ffb0b0' });
    if (this.overT > 1.2) D.text(ctx, 'Press Enter to wake up', W / 2, H / 2 + 50, { size: 26, align: 'center' });
  }
};
