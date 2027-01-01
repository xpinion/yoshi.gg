// HUD, menus and overlay screens.
(function () {
  const D = () => PM.Draw;
  const C = () => PM.CONFIG;
  const I = () => PM.Input;
  const A = () => PM.Audio;
  const W = () => PM.CONFIG.WIDTH, H = () => PM.CONFIG.HEIGHT;

  function dim(ctx, a = 0.55) { ctx.fillStyle = `rgba(20,14,12,${a})`; ctx.fillRect(0, 0, W(), H()); }

  // a player's name on the Recommendations page, plus a small "(Game Dev)" if it's the game's maker (CONFIG.GAME_DEV)
  function nameText(ctx, name, x, y, o) {
    D().text(ctx, name, x, y, o);
    if (String(name).toLowerCase() !== C().GAME_DEV.toLowerCase()) return;
    const w = ctx.measureText(name).width;
    D().text(ctx, '(Game Dev)', x + w + 6, y, { size: Math.round(o.size * 0.78), color: '#2a7ab0' });
  }

  // ------------------------------------------------------------ HUD
  function drawHUD(ctx, g) {
    const Dr = D(), s = g.state, p = g.player;
    Dr.panel(ctx, 10, 8, 300, 62, 700, 'rgba(255,248,232,0.92)');
    // hearts
    const total = C().START_HEARTS;
    for (let i = 0; i < total; i++) {
      const fill = Math.max(0, Math.min(1, s.hearts - i));
      Dr.heart(ctx, 30 + i * 27, 28, 1.25, fill, 'normal');
    }
    for (let i = 0; i < s.maxArmor; i++) Dr.heart(ctx, 30 + (total + i) * 27, 28, 1.25, Math.max(0, Math.min(1, s.armor - i)), 'armor');
    // lives
    Dr.catFace(ctx, 30, 54, 9, 'pholia');
    Dr.text(ctx, s.speedrun ? 'no limit' : '× ' + s.lives, 44, 60, { size: s.speedrun ? 13 : 16 });
    // coins
    Dr.coin(ctx, 112, 54, 0, 3);
    Dr.text(ctx, '' + s.coins, 126, 60, { size: 16 });
    // item slot
    Dr.rect(ctx, 250, 18, 46, 46, 702, '#efe2c6', 2.2, 0.8);
    if (s.item) Dr.item(ctx, s.item, 273, 41, 1.15, g.time);
    Dr.text(ctx, PM.Input.padConnected() ? 'RB' : 'Y', 291, 62, { size: 12, color: '#7a6a5a', align: 'right' });
    if (p && p.effect) {
      const frac = p.effectT / C().POWERUP_DURATION;
      Dr.panel(ctx, 320, 8, 150, 40, 703, 'rgba(255,248,232,0.92)');
      Dr.item(ctx, p.effect, 342, 28, 0.9, g.time);
      ctx.fillStyle = '#d8ccb4'; ctx.fillRect(362, 22, 96, 12);
      ctx.fillStyle = p.effect === 'feather' ? '#5ab8ff' : '#e2475b'; ctx.fillRect(362, 22, 96 * frac, 12);
      ctx.strokeStyle = Dr.INK; ctx.lineWidth = 1.5; ctx.strokeRect(362, 22, 96, 12);
    }
    // timer + restarts (game overs), top right next to the walkie-talkie
    Dr.panel(ctx, W() - 250, 8, 160, 62, 706, 'rgba(255,248,232,0.92)');
    if (s.speedrun) {
      // speedruns: this level's clock, with tenths
      Dr.text(ctx, PM.LB.fmtShort(g.levelStats.clock), W() - 170, 38, { size: 26, align: 'center' });
      Dr.text(ctx, 'R = start over', W() - 170, 60, { size: 14, align: 'center', color: '#7a6a5a' });
    } else {
    Dr.text(ctx, 'Time', W() - 236, 33, { size: 15, color: '#7a6a5a' });
    Dr.text(ctx, PM.LB.fmt(s.playTime), W() - 104, 34, { size: 20, align: 'right' });
    Dr.text(ctx, 'Restarts', W() - 236, 59, { size: 15, color: '#7a6a5a' });
    Dr.text(ctx, '' + (s.gameOvers || 0), W() - 104, 60, { size: 20, align: 'right', color: s.gameOvers ? '#c0392b' : Dr.INK });
    }
    // walkie-talkie
    const unread = g.radio.queue.length > 0;
    const wx = W() - 50, wy = 42;
    if (unread) {
      ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(g.time * 9) * 0.35;
      Dr.blob(ctx, wx, wy, 30, 30, 704, '#3fa8ff', 0); ctx.restore();
    }
    if (!s.speedrun) Dr.item(ctx, 'walkie', wx, wy, 1.5, g.time);
    if (unread) {
      Dr.dot(ctx, wx + 16, wy - 22, 9, '#3fa8ff');
      Dr.text(ctx, '' + g.radio.queue.length, wx + 16, wy - 17, { size: 13, color: '#fff', align: 'center' });
      Dr.text(ctx, PM.Input.padConnected() ? 'LB' : 'Q', wx, wy + 40, { size: 14, color: '#bfe2ff', align: 'center', outline: 3 });
    }
    // level name banner
    if (g.bannerT > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, g.bannerT);
      const name = g.level.data.name || '';
      Dr.panel(ctx, W() / 2 - 200, 80, 400, 66, 705, '#fff8e8');
      Dr.text(ctx, `Level ${g.level.num}`, W() / 2, 106, { size: 16, align: 'center', color: '#7a6a5a' });
      Dr.text(ctx, name, W() / 2, 134, { size: 24, align: 'center' });
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ RADIO
  class RadioPanel {
    constructor(g) { this.g = g; this.idx = 0; this.t = 0; this.chars = 0; A().sfx('static'); }
    update(dt) {
      this.t += dt; this.chars += dt * 60;
      const q = this.g.radio.queue;
      if (I().pressed('confirm') || I().pressed('radio')) {
        if (q.length && this.chars < q[0].text.length) { this.chars = 9999; return; }
        if (q.length) { this.g.radio.log.unshift(q.shift()); this.g.radio.log.length = Math.min(this.g.radio.log.length, 20); this.chars = 0; A().sfx('radio'); if (q.length) return; }
        if (!q.length) return this.close();
      }
      if (I().pressed('back')) this.close();
    }
    close() { this.g.overlay = null; I().clear(); }
    draw(ctx) {
      const Dr = D(), q = this.g.radio.queue;
      dim(ctx, 0.5);
      const x = 120, y = 110, w = W() - 240, h = 320;
      // walkie-talkie body
      Dr.rect(ctx, x, y, w, h, 800, '#5a6270', 4, 1.5);
      Dr.line(ctx, [[x + w - 70, y], [x + w - 70, y - 70]], 801, 8);
      Dr.rect(ctx, x + 24, y + 24, w - 48, h - 90, 802, '#bde3c2', 3);
      for (let i = 0; i < 5; i++) Dr.line(ctx, [[x + 40 + i * 14, y + h - 46], [x + 40 + i * 14, y + h - 22]], 803 + i, 3, '#3a404a');
      ctx.save(); ctx.globalAlpha = 0.07; for (let yy = y + 24; yy < y + h - 66; yy += 4) { ctx.fillStyle = '#000'; ctx.fillRect(x + 24, yy, w - 48, 2); } ctx.restore();
      if (q.length) {
        const m = q[0];
        const fr = PM.STORY.friends[m.from] || { name: m.from, color: '#333' };
        Dr.catFace(ctx, x + 90, y + 100, 40, m.from, { mood: m.from === 'bobby' ? 'sassy' : (m.from === 'tommy' ? 'normal' : 'normal') });
        Dr.text(ctx, fr.name, x + 90, y + 170, { size: 18, align: 'center', color: '#24402a' });
        Dr.text(ctx, fr.role, x + 90, y + 190, { size: 12, align: 'center', color: '#4a6a50', bold: false });
        const lines = Dr.wrap(ctx, m.text, w - 230, 19);
        let budget = this.chars;
        lines.forEach((l, i) => { Dr.text(ctx, l.slice(0, Math.max(0, budget)), x + 160, y + 64 + i * 26, { size: 19, color: '#1d3322' }); budget -= l.length + 1; });
        Dr.text(ctx, q.length > 1 ? `${q.length - 1} more message${q.length > 2 ? 's' : ''}... (ENTER)` : 'ENTER to close', x + w - 40, y + h - 30, { size: 14, align: 'right', color: '#dfe6ee' });
      } else {
        Dr.text(ctx, 'No new messages. Recent:', x + 44, y + 58, { size: 17, color: '#24402a' });
        this.g.radio.log.slice(0, 4).forEach((m, i) => {
          const fr = PM.STORY.friends[m.from] || { name: m.from };
          const line = Dr.wrap(ctx, `${fr.name}: ${m.text}`, w - 110, 15)[0];
          Dr.text(ctx, line + (line.length < m.text.length ? '…' : ''), x + 44, y + 90 + i * 34, { size: 15, color: '#2f4a35', bold: false });
        });
        Dr.text(ctx, 'ENTER to close', x + w - 40, y + h - 30, { size: 14, align: 'right', color: '#dfe6ee' });
      }
    }
  }

  // ------------------------------------------------------------ PAUSE
  class PauseMenu {
    constructor(g) { this.g = g; this.sel = 0; this.opts = ['Resume', 'Level select', 'Sound: ON', 'Restart level (costs a life)', 'Save & quit to title'];
      if (g.state.speedrun) this.opts = ['Resume', 'Start over (R)', 'Sound: ON', 'Quit to speedruns']; }
    update() {
      const inp = I();
      this.opts[2] = 'Sound: ' + (A().muted ? 'OFF' : 'ON');
      if (inp.pressed('up') || inp.keyPressed('KeyW')) { this.sel = (this.sel + this.opts.length - 1) % this.opts.length; A().sfx('move'); }
      if (inp.pressed('down')) { this.sel = (this.sel + 1) % this.opts.length; A().sfx('move'); }
      if (inp.pressed('pause')) return this.close();
      if (inp.keyPressed('Enter') || inp.keyPressed('KeyU')) {
        A().sfx('select');
        if (this.sel === 0) this.close();
        else if (this.g.state.speedrun && this.sel !== 2) {
          const g = this.g, n = g.level.num; this.close();
          if (this.sel === 1) g.startSpeedrun(n, g.state.name); else g.openSpeedruns(n);
        }
        else if (this.sel === 1) this.g.overlay = new LevelSelect(this.g, () => { this.g.overlay = this; });
        else if (this.sel === 2) A().toggleMute();
        else if (this.sel === 3) { this.close(); this.g.loseLife(); }
        else if (this.sel === 4) { this.close(); this.g.saveAndQuit(); }
      }
    }
    close() { this.g.overlay = null; I().clear(); }
    draw(ctx) {
      const Dr = D();
      dim(ctx, 0.6);
      Dr.panel(ctx, 60, 50, 380, 440, 820, '#fff8e8');
      Dr.text(ctx, 'Paused', 250, 100, { size: 34, align: 'center' });
      this.opts.forEach((o, i) => {
        const y = 150 + i * 48;
        if (i === this.sel) Dr.rect(ctx, 85, y - 28, 330, 40, 821 + i, '#ffe58a', 2, 0.8);
        Dr.text(ctx, o, 250, y, { size: 19, align: 'center' });
      });
      Dr.text(ctx, `Level ${this.g.level.num} — ${PM.BIOMES[this.g.level.biome].name}`, 250, 400, { size: 15, align: 'center', color: '#7a6a5a' });
      if (this.g.state.hard) Dr.text(ctx, 'HARD MODE — no checkpoints', 250, 450, { size: 15, align: 'center', color: '#c0392b' });
      if (this.g.state.speedrun) Dr.text(ctx, 'SPEEDRUN — the clock is paused', 250, 425, { size: 15, align: 'center', color: '#7a6a5a' });
      else Dr.text(ctx, `Secret bell: ${this.g.state.secretsFound.includes(this.g.level.biome) ? 'found! ✓' : 'not found yet'}`, 250, 425, { size: 15, align: 'center', color: '#7a6a5a' });
      // controls
      Dr.panel(ctx, 470, 50, 430, 440, 830, '#fff8e8');
      Dr.text(ctx, 'Controls', 685, 100, { size: 28, align: 'center' });
      const rows = PM.Input.padConnected() ? [
        ['Move', 'Left stick or d-pad'], ['Jump', 'A (hold = higher)'], ['Duck', 'Stick down'],
        ['Drop through ledge', 'Duck + Jump'], ['Paw attack', 'X'], ['Pounce', 'Land on an enemy'],
        ['Dash', 'B or a trigger'], ['Use item', 'RB'], ['Throw', 'Hold Y, release'],
        ['Walkie-talkie', 'LB or View'], ['Pause', 'Start'],
      ] : [
        ['Move', 'A / D   or   ← / →'], ['Jump', 'W, ↑ or SPACE (hold = higher)'], ['Duck', 'S or ↓'],
        ['Drop through ledge', 'Duck + Jump'], ['Paw attack', 'U'], ['Pounce', 'Land on an enemy'],
        ['Dash', 'K or SHIFT'], ['Use item', 'Y'], ['Throw', 'Hold I, release'],
        ['Walkie-talkie', 'Q or TAB'], ['Pause', 'ESC'],
      ];
      rows.forEach(([a, b], i) => {
        Dr.text(ctx, a, 495, 140 + i * 31, { size: 15, color: '#7a4a2a' });
        Dr.text(ctx, b, 670, 140 + i * 31, { size: 15, bold: false });
      });
    }
  }

  // ------------------------------------------------------------ LEVEL SELECT
  class LevelSelect {
    constructor(g, onBack) {
      this.g = g; this.onBack = onBack; this.t = 0;
      const s = g.state, cur = s ? Math.min(50, s.replayReturn || s.level) : 1;
      this.sel = (g.level && g.mode === 'play') ? g.level.num : cur;
      this.msg = '';
    }
    status(n) {
      const s = this.g.state, progress = s.replayReturn || s.level;
      if (n === progress) return 'current';
      if (s.beaten.includes(n)) return 'beaten';
      return 'locked';
    }
    update(dt) {
      this.t += dt;
      const inp = I();
      const move = (d) => { this.sel = Math.max(1, Math.min(50, this.sel + d)); this.msg = ''; A().sfx('move'); };
      if (inp.pressed('left')) move(-1);
      if (inp.pressed('right')) move(1);
      if (inp.pressed('up')) move(-10);
      if (inp.pressed('down')) move(10);
      if (inp.pressed('back')) { A().sfx('select'); I().clear(); return this.onBack(); }
      if (inp.keyPressed('Enter') || inp.keyPressed('Space') || inp.keyPressed('KeyU')) {
        const st = this.status(this.sel);
        if (st === 'locked') { this.msg = this.lockedMsg || 'Locked! Beat the levels before it first.'; A().sfx('nope'); return; }
        A().sfx('select'); I().clear();
        this.play(this.sel);
      }
    }
    play(n) { this.g.playLevel(n); }
    draw(ctx) {
      const Dr = D();
      if (this.g.mode === 'play') dim(ctx, 0.7); else { ctx.fillStyle = '#2a1f28'; ctx.fillRect(0, 0, W(), H()); }
      Dr.panel(ctx, 30, 20, 900, 500, 870, '#fff8e8');
      Dr.text(ctx, this.title || 'Level Select', 480, 62, { size: 32, align: 'center' });
      for (let b = 0; b < 5; b++) {
        const y = 92 + b * 72;
        Dr.text(ctx, PM.BIOMES[b].name.replace('The ', ''), 50, y + 36, { size: 15, color: '#7a4a2a' });
        for (let i = 0; i < 10; i++) {
          const n = b * 10 + i + 1, x = 170 + i * 72, st = this.status(n);
          const fill = st === 'locked' ? '#cfc4b0' : st === 'current' ? '#9fd0f0' : '#ffffff';
          if (n === this.sel) Dr.rect(ctx, x - 4, y - 4, 64, 62, 880 + n, '#ffe58a', 2.5, 0.8);
          Dr.rect(ctx, x, y, 56, 54, 900 + n, fill, 2, 0.8);
          if (st === 'locked') {
            // padlock
            Dr.rect(ctx, x + 18, y + 24, 20, 16, 960 + n, '#8a8070', 1.8, 0.5);
            ctx.strokeStyle = '#5a5248'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 28, y + 24, 7, Math.PI, 0); ctx.stroke();
            Dr.text(ctx, '' + n, x + 6, y + 16, { size: 12, color: '#7a7060' });
          } else {
            Dr.text(ctx, '' + n, x + 28, y + 36, { size: 22, align: 'center' });
            if (st === 'beaten') Dr.text(ctx, '✓', x + 47, y + 16, { size: 15, color: '#3a8a3a', align: 'center' });
            if (st === 'current') Dr.text(ctx, '▶', x + 47, y + 16, { size: 13, color: '#2a6a9a', align: 'center' });
            if (n % 10 === 0 || n % 10 === 5) Dr.text(ctx, '★', x + 9, y + 16, { size: 13, color: '#c0392b', align: 'center' });
          }
        }
      }
      this.drawFooter(ctx);
    }
    drawFooter(ctx) {
      const Dr = D(), data = PM.LEVELS[this.sel];
      const st = this.status(this.sel);
      Dr.text(ctx, this.msg || `Level ${this.sel}: ${st === 'locked' ? '???' : (data && data.name) || ''}${st === 'beaten' ? '  (replay — you\'ll come back here after)' : ''}`, 480, 480, { size: 17, align: 'center', color: this.msg ? '#c0392b' : '#3a2a22' });
      Dr.text(ctx, 'arrows: choose   ENTER: play   ESC: back      ★ = boss', 480, 506, { size: 13, align: 'center', color: '#7a6a5a' });
    }
  }

  // ------------------------------------------------------------ LEVEL SPEEDRUNS (title menu, S)
  // The level-select grid, with every level beaten in any save unlocked, plus your best and the record.
  class SpeedrunSelect extends LevelSelect {
    constructor(g, name, level, onBack) {
      super(g, onBack);
      this.name = name; this.title = 'Level Speedruns'; this.lockedMsg = 'Locked! Beat this level in the main game first.';
      this.open = PM.Save.beatenAnywhere();
      this.sel = level || 1;
      // plus whatever this player has beaten on other computers
      PM.LB.reachedOnline(name).then((top) => { for (let n = 1; n < top; n++) this.open.add(n); }).catch(() => { /* offline: this computer's saves only */ });
      this.times = {}; this.waitSel = 0; this.waitT = 0;
    }
    status(n) { return this.open.has(n) ? 'beaten' : 'locked'; }
    update(dt) {
      // look a level's times up once the cursor has rested on it for a moment
      if (this.waitSel !== this.sel) { this.waitSel = this.sel; this.waitT = 0; }
      this.waitT += dt;
      const n = this.sel;
      if (this.waitT > 0.3 && this.open.has(n) && !this.times[n]) {
        const tm = this.times[n] = { state: 'loading' };
        PM.LB.level(n).then((rows) => {
          const i = rows.findIndex((r) => String(r.name).toLowerCase() === this.name.toLowerCase());
          Object.assign(tm, { state: 'ok', top: rows[0], mine: rows[i], rank: i + 1 });
        }).catch(() => { tm.state = 'offline'; });
      }
      super.update(dt);
    }
    play(n) { this.g.startSpeedrun(n, this.name); }
    drawFooter(ctx) {
      const Dr = D(), n = this.sel, open = this.open.has(n), data = PM.LEVELS[n], tm = this.times[n], f = PM.LB.fmtShort;
      Dr.text(ctx, this.msg || `Level ${n}: ${open ? (data && data.name) || '' : '???'}`, 480, 462, { size: 17, align: 'center', color: this.msg ? '#c0392b' : '#3a2a22' });
      let line = '';
      if (open) {
        if (!tm || tm.state === 'loading') line = 'Looking up times...';
        else if (tm.state === 'offline') line = "Couldn't reach the leaderboard (you can still play)";
        else if (!tm.top) line = 'No times yet — be the first!';
        else line = `${this.name}'s best: ${tm.mine ? `${f(tm.mine.time)}  (#${tm.rank})` : 'none yet'}      Record: ${f(tm.top.time)} by ${tm.top.name}`;
      }
      Dr.text(ctx, line, 480, 485, { size: 16, align: 'center', color: '#7a4a2a' });
      Dr.text(ctx, 'arrows: choose   ENTER: race   ESC: back      ★ = boss', 480, 508, { size: 13, align: 'center', color: '#7a6a5a' });
    }
  }

  // ------------------------------------------------------------ LEVEL COMPLETE (Bobby's rating)
  // ↑/↓ (hold to keep going) scroll a list of rows shown 'vis' at a time
  function scrollList(lb, dt, vis) {
    const inp = I(), dir = inp.held('down') ? 1 : inp.held('up') ? -1 : 0;
    if (!dir) { lb.holdT = 0; return; }
    if (lb.holdT === 0 || lb.holdT > 0.35) { if (lb.holdT > 0.35) lb.holdT -= 0.06; lb.scroll = Math.max(0, Math.min(Math.max(0, (lb.rows || []).length - vis), lb.scroll + dir)); }
    lb.holdT += dt;
  }
  // rank / name / value rows; mine(row, index) highlights the player's own entry
  function drawRows(ctx, lb, x, y, w, vis, value, mine, rowH = 32) {
    const Dr = D();
    lb.rows.slice(lb.scroll, lb.scroll + vis).forEach((r, k) => {
      const i = lb.scroll + k, ry = y + k * rowH;
      if (mine(r, i)) { ctx.fillStyle = '#ffe58a'; ctx.fillRect(x - 6, ry - 2, w + 12, rowH - 4); }
      const medal = ['#f5c542', '#c9ced6', '#d8955a'][i];
      if (medal) Dr.dot(ctx, x + 12, ry + rowH / 2 - 3, 11, medal);
      Dr.text(ctx, '' + (i + 1), x + 12, ry + rowH / 2 + 3, { size: 15, align: 'center' });
      Dr.text(ctx, r.name + (r.hard ? ' ★' : ''), x + 34, ry + rowH / 2 + 3, { size: 17, color: r.hard ? '#a02a2a' : Dr.INK });
      Dr.text(ctx, value(r), x + w, ry + rowH / 2 + 3, { size: 17, align: 'right' });
    });
    if (!lb.rows.length) Dr.text(ctx, 'No times yet — be the first!', x + w / 2, y + 60, { size: 17, align: 'center', color: '#7a6a5a' });
  }

  class CompleteCard {
    constructor(g, stats, board, onDone) {
      this.g = g; this.onDone = onDone; this.t = 0;
      // level leaderboard, shown in a panel beside the card
      this.lb = { state: 'loading', rows: [], rank: 0, total: 0, scroll: 0, holdT: 0 };
      this.myTime = stats.clock;
      board.then((d) => {
        if (!d || d.error) throw new Error(d && d.error);
        Object.assign(this.lb, { state: 'ok', rows: d.rows || [], rank: d.rank || 0, total: d.total || 0, best: d.best });
        if (this.lb.rank > 10) this.lb.scroll = Math.min(this.lb.rank - 5, Math.max(0, this.lb.rows.length - 10));
      }).catch((e) => { this.lb.state = e && e.message === 'key' ? 'signin' : 'offline'; });
      const par = g.level.data.par || 90;
      let score = 100;
      score -= stats.hits * 8;
      score -= Math.max(0, stats.time - par) * 0.6;
      score -= stats.coinTotal ? (1 - stats.coinsGot / stats.coinTotal) * 25 : 0;
      score -= stats.restarts * 6;
      this.grade = score >= 92 ? 'S' : score >= 75 ? 'A' : score >= 55 ? 'B' : 'C';
      const lines = PM.STORY.bobby[this.grade];
      this.line = lines[Math.floor(Math.random() * lines.length)];
      this.stats = stats;
      A().sfx('win');
    }
    update(dt) {
      this.t += dt;
      scrollList(this.lb, dt, 10);
      if (this.g.state.speedrun && this.t > 0.8 && (I().keyPressed('KeyR') || (PM.Input.padConnected() && I().keyPressed('KeyI')))) { A().sfx('select'); I().clear(); this.g.startSpeedrun(this.g.level.num, this.g.state.name); return; }
      if (this.t > 0.8 && (I().keyPressed('Enter') || I().keyPressed('Space') || I().keyPressed('KeyU'))) { A().sfx('select'); this.onDone(); }
    }
    draw(ctx) {
      const Dr = D(), s = this.stats;
      dim(ctx, 0.55);
      ctx.save(); ctx.translate(-162, 0);   // card slides left to make room for the leaderboard
      Dr.panel(ctx, 180, 50, 600, 440, 850, '#fff8e8');
      Dr.text(ctx, 'Level Complete!', 480, 100, { size: 34, align: 'center', color: '#c0583e' });
      Dr.text(ctx, this.g.level.data.name || '', 480, 130, { size: 17, align: 'center', color: '#7a6a5a' });
      const m = Math.floor(s.clock / 60), sec = Math.floor(s.clock % 60);   // whole level, deaths and checkpoints included
      const rows = [['Time', `${m}:${String(sec).padStart(2, '0')}  (par ${this.g.level.data.par || 90}s)`], ['Coins found', `${s.coinsGot} / ${s.coinTotal}`], ['Times hit', '' + s.hits], ['Enemies bonked', '' + s.enemies]];
      rows.forEach(([a, b], i) => { if (this.t > 0.2 + i * 0.15) { Dr.text(ctx, a, 230, 180 + i * 32, { size: 18, color: '#7a4a2a' }); Dr.text(ctx, b, 420, 180 + i * 32, { size: 18, bold: false }); } });
      if (this.t > 0.9) {
        const sc = 1 + Math.max(0, 1.2 - this.t) * 2;
        ctx.save(); ctx.translate(680, 220); ctx.scale(sc, sc); ctx.rotate(-0.15);
        Dr.blob(ctx, 0, 0, 44, 44, 851, { S: '#ffd84a', A: '#9fe08a', B: '#9fd0f0', C: '#f0a8a8' }[this.grade], 3);
        Dr.text(ctx, this.grade, 0, 18, { size: 54, align: 'center' });
        ctx.restore();
      }
      if (this.t > 1.2) {
        Dr.panel(ctx, 210, 330, 540, 100, 852, '#ffffff');
        Dr.catFace(ctx, 262, 380, 32, 'bobby', { mood: 'sassy' });
        Dr.text(ctx, 'Bobby says:', 310, 357, { size: 14, color: '#7a6a5a' });
        Dr.wrap(ctx, this.line, 420, 17).forEach((l, i) => Dr.text(ctx, l, 310, 382 + i * 21, { size: 17 }));
      }
      if (this.t > 1.4) Dr.text(ctx, this.g.state.speedrun ? 'R race again   ENTER pick a level' : 'ENTER to continue', 480, 465, { size: 15, align: 'center', color: '#7a6a5a' });
      ctx.restore();
      this.drawBoard(ctx);
    }
    drawBoard(ctx) {
      const Dr = D(), lb = this.lb, x = 632, y = 50, w = 318;
      Dr.panel(ctx, x, y, w, 440, 853, '#fff8e8');
      Dr.text(ctx, `Level ${this.g.level.num} Leaderboard`, x + w / 2, y + 36, { size: 22, align: 'center', color: '#c0583e' });
      // one spot per player: their best time. Say so when this play didn't beat it.
      const slower = lb.best != null && lb.best < this.myTime - 0.01;
      const mine = slower ? `${this.g.state.name}: ${PM.LB.fmtShort(this.myTime)}  (best ${PM.LB.fmtShort(lb.best)})` : `${this.g.state.name}: ${PM.LB.fmtShort(this.myTime)}` + (lb.state === 'ok' && lb.best != null ? '  NEW BEST!' : '');
      Dr.text(ctx, mine + (lb.rank ? `   #${lb.rank} of ${lb.total}` : ''), x + w / 2, y + 62, { size: 15, align: 'center', color: '#7a4a2a' });
      if (lb.state !== 'ok') {
        Dr.text(ctx, lb.state === 'loading' ? 'Loading...' : lb.state === 'signin' ? 'Reload the game and sign in to post times' : "Couldn't reach the leaderboard", x + w / 2, y + 200, { size: 17, align: 'center', color: '#7a6a5a' });
        return;
      }
      drawRows(ctx, lb, x + 14, y + 92, w - 28, 10, (r) => PM.LB.fmtShort(r.time), (r, i) => i + 1 === lb.rank);
      if (lb.rows.length > 10) Dr.text(ctx, '↑/↓ scroll top 100', x + w / 2, y + 428, { size: 13, align: 'center', color: '#7a6a5a' });
    }
  }

  // ------------------------------------------------------------ SHOP
  class Shop {
    constructor(g, onDone) {
      this.g = g; this.onDone = onDone; this.sel = 0; this.t = 0;
      this.msg = PM.STORY.shop.greet;
      const pr = C().PRICES;
      const biomeHat = ['hardhat', 'beanie', 'tophat', 'bow', 'crown'][g.level.biome] || 'hardhat';
      this.items = [
        { id: 'fish', name: 'Fish Treat', desc: 'Heals 1 heart', price: pr.fish },
        { id: 'bigfish', name: 'Big Fish Dinner', desc: 'Heals 3 hearts', price: pr.bigfish },
        { id: 'feather', name: 'Feather', desc: 'Sneeze-speed for 20s (goes in item slot)', price: pr.feather },
        { id: 'spring', name: 'Spring', desc: 'Double jump for 20s (goes in item slot)', price: pr.spring },
        { id: 'puff', name: 'Puff Ball', desc: 'A throwable bomb (goes in item slot)', price: pr.puff },
        { id: biomeHat, name: D().HATS[biomeHat].name, desc: '+1 armor heart, refills each level', price: pr.hat, hat: true },
        { id: 'leave', name: 'Leave shop', desc: '', price: 0 },
      ];
      A().play('shop');
    }
    update(dt) {
      this.t += dt;
      const inp = I(), n = this.items.length;
      if (inp.pressed('up')) { this.sel = (this.sel + n - 1) % n; A().sfx('move'); }
      if (inp.pressed('down')) { this.sel = (this.sel + 1) % n; A().sfx('move'); }
      if (inp.pressed('pause')) return this.leave();
      if (inp.keyPressed('Enter') || inp.keyPressed('KeyU') || inp.keyPressed('Space')) this.buy(this.items[this.sel]);
    }
    leave() { this.msg = PM.STORY.shop.bye; A().sfx('select'); this.onDone(); }
    buy(it) {
      const s = this.g.state, S = PM.STORY.shop;
      if (it.id === 'leave') return this.leave();
      if (it.hat && s.hats.includes(it.id)) { this.msg = S.hatOwned; return A().sfx('nope'); }
      if (s.coins < it.price) { this.msg = S.poor; return A().sfx('nope'); }
      if (['feather', 'spring', 'puff'].includes(it.id) && s.item) { this.msg = S.full; return A().sfx('nope'); }
      if ((it.id === 'fish' || it.id === 'bigfish') && s.hearts >= C().START_HEARTS) { this.msg = S.healed; return A().sfx('nope'); }
      s.coins -= it.price;
      if (it.id === 'fish') s.hearts = Math.min(C().START_HEARTS, s.hearts + 1);
      else if (it.id === 'bigfish') s.hearts = Math.min(C().START_HEARTS, s.hearts + 3);
      else if (it.hat) { s.hats.push(it.id); s.hat = it.id; s.maxArmor += 1; s.armor = s.maxArmor; this.g.tip('hat'); }
      else s.item = it.id;
      this.msg = S.buy[Math.floor(Math.random() * S.buy.length)];
      A().sfx('coin'); A().sfx('powerup');
    }
    draw(ctx) {
      const Dr = D(), s = this.g.state;
      // shop backdrop
      const g = ctx.createLinearGradient(0, 0, 0, H()); g.addColorStop(0, '#3b2c3a'); g.addColorStop(1, '#2a1f28');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W(), H());
      for (let i = 0; i < 9; i++) { ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(this.t * 2 + i) * 0.2; Dr.dot(ctx, 60 + i * 110, 40 + (i % 2) * 14, 7, '#ffd77a'); ctx.restore(); Dr.line(ctx, [[i * 110 + 5, 30], [60 + i * 110, 40 + (i % 2) * 14], [i * 110 + 115, 30]], 900 + i, 1.5, '#8a7a6a'); }
      // counter + Chalice
      Dr.cat(ctx, 190, 330, 'chalice', { pose: 'sit', t: this.t, scale: 3.2, facing: 1 });
      Dr.rect(ctx, 30, 320, 360, 200, 901, '#7a4f35', 3);
      Dr.text(ctx, "CHALICE'S", 210, 380, { size: 30, align: 'center', color: '#ffd77a', outline: 5 });
      Dr.text(ctx, 'GOODS & HATS', 210, 412, { size: 20, align: 'center', color: '#ffd77a', outline: 4 });
      Dr.text(ctx, 'no refunds', 210, 440, { size: 13, align: 'center', color: '#e8c8a8', bold: false });
      // speech
      Dr.panel(ctx, 30, 40 + 40, 360, 100, 902, '#fff');
      Dr.wrap(ctx, this.msg, 330, 16).forEach((l, i) => Dr.text(ctx, l, 45, 106 + i * 20, { size: 16 }));
      // list
      Dr.panel(ctx, 420, 40, 510, 470, 903, '#fff8e8');
      Dr.text(ctx, 'For sale', 450, 78, { size: 24 });
      Dr.coin(ctx, 800, 70, 0, 4); Dr.text(ctx, '' + s.coins, 816, 77, { size: 20 });
      this.items.forEach((it, i) => {
        const y = 110 + i * 54;
        if (i === this.sel) Dr.rect(ctx, 436, y - 4, 478, 50, 910 + i, '#ffe58a', 2, 0.8);
        if (it.id !== 'leave') Dr.item(ctx, it.id, 466, y + 20, 1.2, this.t);
        Dr.text(ctx, it.name, 496, y + 18, { size: 18 });
        if (it.desc) Dr.text(ctx, it.desc, 496, y + 38, { size: 13, color: '#7a6a5a', bold: false });
        if (it.price) { Dr.coin(ctx, 860, y + 16, 0, 5); Dr.text(ctx, '' + it.price, 875, y + 22, { size: 17, color: s.coins >= it.price ? '#3a2a22' : '#c0392b' }); }
        if (it.hat && s.hats.includes(it.id)) Dr.text(ctx, 'owned', 880, y + 40, { size: 12, color: '#3a8a3a', align: 'center' });
      });
      Dr.text(ctx, '↑/↓ choose   ENTER buy   ESC leave', 675, 530, { size: 13, align: 'center', color: '#d8c8b8' });
      // player status
      for (let i = 0; i < C().START_HEARTS; i++) Dr.heart(ctx, 50 + i * 26, 30, 1.2, Math.max(0, Math.min(1, s.hearts - i)), 'normal');
      for (let i = 0; i < s.maxArmor; i++) Dr.heart(ctx, 50 + (C().START_HEARTS + i) * 26, 30, 1.2, 1, 'armor');
      if (s.item) { Dr.text(ctx, 'Holding:', 280, 36, { size: 14, color: '#fff' }); Dr.item(ctx, s.item, 360, 30, 1, this.t); }
    }
  }

  // ------------------------------------------------------------ TITLE & SLOTS
  class Title {
    constructor(g) { this.g = g; this.t = 0; this.mode = 'title'; this.sel = 0; this.confirmErase = -1; A().play('title'); }
    update(dt) {
      this.t += dt;
      const inp = I();
      if (this.mode === 'difficulty') {
        if (inp.pressed('up') || inp.pressed('down')) { this.diff = 1 - this.diff; A().sfx('move'); }
        if (inp.pressed('back')) { this.mode = 'slots'; return; }
        if (inp.keyPressed('Enter') || inp.keyPressed('Space') || inp.keyPressed('KeyU')) { A().sfx('select'); this.g.startSlot(this.sel, { hard: this.diff === 1 }); }
        return;
      }
      if (this.mode === 'title') {
        if (this.t <= 0.4) return;
        // 0 start, 1 speedruns, 2 leaderboards, 3 recommendations, 4 account: stick / d-pad / arrows move, A / Enter picks
        const go = [
          () => this.g.signIn('', () => { this.mode = 'slots'; this.t = 0; }, () => {}),   // you sign in first, so the save slots shown are your own
          () => { I().clear(); this.g.openSpeedruns(); },
          () => { this.g.screen = new Leaderboard(this.g, () => this.g.toTitle()); },
          () => { I().clear(); this.g.screen = new Ideas(this.g, () => this.g.toTitle()); },
          () => window.EnzoAccount.open(),
        ];
        const hot = { KeyS: 1, KeyL: 2, KeyR: 3, KeyI: 4 };
        for (const k in hot) if (inp.keyPressed(k)) { A().sfx('select'); go[hot[k]](); return; }
        const f = this.focus || 0;
        let nf = f;
        if (inp.keyPressed('ArrowDown')) nf = f === 0 ? 2 : 4;
        else if (inp.keyPressed('ArrowUp') || inp.keyPressed('PadUp') || inp.keyPressed('KeyW')) nf = f === 4 ? 2 : 0;
        else if ((inp.keyPressed('ArrowLeft') || inp.keyPressed('KeyA')) && (f === 2 || f === 3)) nf = f - 1;
        else if ((inp.keyPressed('ArrowRight') || inp.keyPressed('KeyD')) && (f === 1 || f === 2)) nf = f + 1;
        if (nf !== f) { this.focus = nf; A().sfx('move'); }
        if (inp.keyPressed('Enter') || inp.keyPressed('Space') || inp.keyPressed('KeyU')) { A().sfx('select'); go[this.focus || 0](); }
        return;
      }
      // secret word typed on this screen opens the hidden save-code screen (only its hash is stored here)
      for (const c of inp.pressedList()) if (/^Key[A-Z]$/.test(c)) {
        this.typed = ((this.typed || '') + c[3].toLowerCase()).slice(-6);
        if (PM.Save.hash(this.typed) === 245732162) { this.typed = ''; A().sfx('oneup'); this.g.screen = new SaveCode(this.g, this.sel, () => { this.g.screen = this; }); return; }
      }
      if (inp.keyPressed('KeyI')) { A().sfx('select'); window.EnzoAccount.open(); return; }
      if (inp.pressed('up')) { this.sel = (this.sel + 2) % 3; this.confirmErase = -1; A().sfx('move'); }
      if (inp.pressed('down')) { this.sel = (this.sel + 1) % 3; this.confirmErase = -1; A().sfx('move'); }
      if (inp.pressed('back') && this.confirmErase < 0) { this.mode = 'title'; return; }
      if (inp.keyPressed('Delete') || inp.keyPressed('KeyX') || inp.keyPressed('PadX')) {
        if (PM.Save.load(this.sel)) {
          if (this.confirmErase === this.sel) { PM.Save.erase(this.sel); this.confirmErase = -1; A().sfx('crumble'); }
          else { this.confirmErase = this.sel; A().sfx('nope'); }
        }
      }
      if (inp.keyPressed('Enter') || inp.keyPressed('Space') || inp.keyPressed('KeyU')) {
        A().sfx('select');
        if (!PM.Save.load(this.sel) && PM.Save.unlocked('hardMode')) { this.mode = 'difficulty'; this.diff = 0; }
        else this.g.startSlot(this.sel);
      }
    }
    draw(ctx) {
      const Dr = D(), w = W(), h = H(), t = this.t;
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fd4f0'); g.addColorStop(1, '#f5e6c8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      Dr.blob(ctx, 140 + Math.sin(t * 0.3) * 20, 90, 70, 22, 1, '#fff', 2); Dr.blob(ctx, 760 + Math.sin(t * 0.25) * 20, 70, 60, 20, 2, '#fff', 2);
      Dr.poly(ctx, [[-10, 440], [300, 425], [600, 445], [970, 430], [970, 550], [-10, 550]], 3, '#8fc66a', 2.5, 2);
      if (this.mode === 'title') {
        ctx.save(); ctx.translate(w / 2, 170); ctx.rotate(Math.sin(t * 1.5) * 0.02);
        Dr.text(ctx, "Phiola's Mission", 0, 0, { size: 78, align: 'center', color: '#f6a14b', outline: 10 });
        ctx.restore();
        Dr.text(ctx, 'a cat, a walkie-talkie, and a very long way home', w / 2, 225, { size: 19, align: 'center', color: '#5a4a3a' });
        Dr.text(ctx, 'A Game by Enzo Miller', w / 2, 260, { size: 20, align: 'center', color: '#fff8e8', outline: 5, outlineColor: '#7a4a2a' });
        const px = ((t * 120) % (w + 200)) - 100;
        Dr.cat(ctx, px, 440, 'pholia', { pose: 'run', t, scale: 1.8 });
        Dr.cat(ctx, w * 0.5, 440, 'tommy', { pose: 'sit', t, scale: 1.5, facing: -1 });
        Dr.text(ctx, 'still waiting...', w * 0.5 + 20, 350, { size: 14, color: '#5a4a3a', align: 'center' });
        const pad = PM.Input.padConnected(), f = this.focus || 0;
        const acc = window.EnzoAccount && window.EnzoAccount.current;
        // the chosen item gets a dark pill behind it and yellow letters
        const item = (i, label, x, y, size) => {
          if (i === f) {
            ctx.save(); ctx.fillStyle = 'rgba(70,45,25,0.55)';
            const bw = label.length * size * 0.52 + 36, bh = size + 16;
            if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x - bw / 2, y - size - 4, bw, bh, bh / 2); ctx.fill(); } else ctx.fillRect(x - bw / 2, y - size - 4, bw, bh);
            ctx.restore();
          }
          Dr.text(ctx, label, x, y, { size, align: 'center', color: i === f ? '#ffe58a' : '#fff', outline: size > 20 ? 6 : 4 });
        };
        if (f !== 0 || Math.floor(t * 2) % 2 === 0) item(0, pad ? 'Press A to start' : 'Press ENTER to start', w / 2, 318, 26);
        item(1, pad ? 'Level Speedruns' : 'S  Level Speedruns', w / 2 - 230, 500, 18);
        item(2, pad ? 'Leaderboards' : 'L  Leaderboards', w / 2, 500, 18);
        item(3, pad ? 'Recommendations' : 'R  Recommendations', w / 2 + 230, 500, 18);
        item(4, acc ? `Playing as ${acc.name}  ·  ${pad ? '' : 'I  '}switch account` : (pad ? 'Sign in' : 'I  Sign in'), w / 2, 532, 16);
        return;
      }
      if (this.mode === 'difficulty') {
        Dr.text(ctx, 'Choose a mode', w / 2, 90, { size: 36, align: 'center', color: '#fff', outline: 7 });
        const opts = [['Normal', 'Checkpoint flags before each big boss.'], ['Hard Mode', 'No checkpoints. Lose a life, start the level over. Good luck, kitty.']];
        opts.forEach(([name, desc], i) => {
          const y = 150 + i * 140;
          Dr.panel(ctx, w / 2 - 280, y, 560, 110, 640 + i, i === this.diff ? (i ? '#f0a8a8' : '#ffe58a') : '#fff8e8');
          Dr.text(ctx, name, w / 2 - 250, y + 44, { size: 28, color: i ? '#a02a2a' : '#3a2a22' });
          Dr.text(ctx, desc, w / 2 - 250, y + 80, { size: 16, bold: false });
        });
        Dr.text(ctx, '↑/↓ choose   ENTER start   ESC back', w / 2, 515, { size: 15, align: 'center', color: '#5a4a3a' });
        return;
      }
      Dr.text(ctx, 'Choose a save slot', w / 2, 70, { size: 36, align: 'center', color: '#fff', outline: 7 });
      const acc = window.EnzoAccount && window.EnzoAccount.current;
      if (acc) Dr.text(ctx, `${acc.name}'s saves  ·  I  switch account`, w / 2, 98, { size: 15, align: 'center', color: '#5a4a3a' });
      for (let i = 0; i < 3; i++) {
        const s = PM.Save.load(i), y = 110 + i * 120;
        Dr.panel(ctx, w / 2 - 280, y, 560, 100, 600 + i, i === this.sel ? '#ffe58a' : '#fff8e8');
        Dr.text(ctx, `Slot ${i + 1}` + (s && s.name ? ` — ${s.name}` : ''), w / 2 - 250, y + 34, { size: 22 });
        if (s) {
          const b = PM.BIOMES[Math.min(4, Math.floor((s.level - 1) / 10))];
          Dr.text(ctx, `Level ${s.level} — ${b ? b.name : ''}`, w / 2 - 250, y + 66, { size: 17, bold: false });
          Dr.catFace(ctx, w / 2 + 110, y + 50, 14, 'pholia'); Dr.text(ctx, '× ' + s.lives, w / 2 + 130, y + 56, { size: 18 });
          Dr.coin(ctx, w / 2 + 200, y + 50, 0, 1); Dr.text(ctx, '' + s.coins, w / 2 + 216, y + 56, { size: 18 });
          if (s.hard) Dr.text(ctx, 'HARD MODE', w / 2 + 260, y + 34, { size: 16, color: '#c0392b', align: 'right' });
          Dr.text(ctx, PM.LB.fmt(s.playTime), w / 2 + 260, y + 66, { size: 16, color: '#7a6a5a', align: 'right', bold: false });
          if (this.confirmErase === i) Dr.text(ctx, 'Press DELETE/X again to erase!', w / 2 + 260, y + 88, { size: 13, color: '#c0392b', align: 'right' });
        } else Dr.text(ctx, 'New game', w / 2 - 250, y + 66, { size: 17, color: '#7a6a5a', bold: false });
      }
      Dr.text(ctx, '↑/↓ choose   ENTER play   DELETE or X erase   ESC back', w / 2, 515, { size: 15, align: 'center', color: '#5a4a3a' });
    }
  }

  // ------------------------------------------------------------ simple message screen
  class MessageScreen {
    constructor(title, body, onDone, opts = {}) { this.title = title; this.body = body; this.onDone = onDone; this.t = 0; this.opts = opts; }
    update(dt) { this.t += dt; if (this.t > 1 && (I().keyPressed('Enter') || I().keyPressed('Space') || I().keyPressed('KeyU'))) { A().sfx('select'); this.onDone(); } }
    draw(ctx) {
      const Dr = D();
      ctx.fillStyle = this.opts.bg || '#2a1f28'; ctx.fillRect(0, 0, W(), H());
      Dr.text(ctx, this.title, W() / 2, 170, { size: 48, align: 'center', color: this.opts.color || '#ffd77a', outline: 8 });
      Dr.wrap(ctx, this.body, 700, 20).forEach((l, i) => Dr.text(ctx, l, W() / 2, 250 + i * 30, { size: 20, align: 'center', color: '#f3e7cf' }));
      if (this.opts.cat) Dr.cat(ctx, W() / 2, 470, 'pholia', { pose: this.opts.cat, t: this.t, scale: 1.6, eyes: this.opts.eyes });
      if (this.t > 1) Dr.text(ctx, 'ENTER to continue', W() / 2, 520, { size: 15, align: 'center', color: '#a89a86' });
    }
  }

  // ------------------------------------------------------------ username entry (a real text box over the canvas)
  class NameEntry {
    constructor(g, onDone, onBack, start) {
      this.g = g; this.onDone = onDone; this.onBack = onBack; this.t = 0; this.err = '';
      const el = this.el = document.createElement('input');
      el.type = 'text'; el.maxLength = 16; el.value = start != null ? start : PM.LB.shared ? '' : PM.LB.lastName(); el.autocomplete = 'off'; el.spellcheck = false;
      Object.assign(el.style, { position: 'fixed', fontFamily: 'PatrickHand, sans-serif', textAlign: 'center', border: '3px solid #3a2a22',
        borderRadius: '10px', background: '#fffdf6', color: '#3a2a22', outline: 'none', padding: '0', boxSizing: 'border-box' });
      document.body.appendChild(el);
      this.place(); this.onResize = () => this.place(); window.addEventListener('resize', this.onResize);
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();   // typing W/A/S/D/U/space shouldn't move or confirm anything
        if (e.key === 'Enter') this.submit();
        if (e.key === 'Escape') { this.close(); I().clear(); this.onBack(); }
      });
      setTimeout(() => { el.focus(); el.select(); }, 0);
    }
    place() {
      const r = this.g.canvas.getBoundingClientRect(), k = r.width / W();
      Object.assign(this.el.style, { left: r.left + (W() / 2 - 180) * k + 'px', top: r.top + 235 * k + 'px', width: 360 * k + 'px', height: 56 * k + 'px', fontSize: 32 * k + 'px' });
    }
    submit() {
      const n = PM.LB.cleanName(this.el.value);
      if (!/[A-Za-z0-9]/.test(n)) { this.err = 'Type a name first! (letters and numbers)'; A().sfx('nope'); return; }
      A().sfx('select'); this.close(); I().clear(); this.onDone(n);
    }
    close() { this.el.remove(); window.removeEventListener('resize', this.onResize); }
    update(dt) { this.t += dt; if (document.activeElement !== this.el && this.el.isConnected && I().anyPressed()) this.el.focus(); }
    draw(ctx) {
      const Dr = D(), w = W();
      const g = ctx.createLinearGradient(0, 0, 0, H()); g.addColorStop(0, '#9fd4f0'); g.addColorStop(1, '#f5e6c8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, H());
      Dr.text(ctx, "What's your name?", w / 2, 150, { size: 44, align: 'center', color: '#fff', outline: 8 });
      Dr.text(ctx, 'It goes on the leaderboards with your times. Every player needs a different name.', w / 2, 200, { size: 19, align: 'center', color: '#5a4a3a' });
      if (this.err) Dr.text(ctx, this.err, w / 2, 330, { size: 17, align: 'center', color: '#c0392b' });
      Dr.text(ctx, 'ENTER ok   ESC back', w / 2, 370, { size: 15, align: 'center', color: '#5a4a3a' });
      Dr.cat(ctx, w / 2, 490, 'pholia', { pose: 'sit', t: this.t, scale: 1.6 });
    }
  }

  // ------------------------------------------------------------ PIN for a username (every name belongs to one player)
  class PinEntry extends NameEntry {
    constructor(g, name, onDone, onBack) {
      super(g, onDone, onBack, '');
      this.name = name; this.status = null;   // null while checking, then 'free' | 'old' | 'taken'
      const el = this.el;
      el.maxLength = 4; el.inputMode = 'numeric'; el.style.letterSpacing = '0.3em'; el.style.visibility = 'hidden';
      el.addEventListener('input', () => { el.value = el.value.replace(/[^0-9]/g, ''); });
      PM.LB.nameStatus(name).then((st) => {
        if (!this.el.isConnected) return;   // already left this screen
        if (st === 'bad') { this.close(); I().clear(); this.onBack(); this.g.screen.err = "That name can't be used. Try another one!"; return; }
        this.status = st; el.style.visibility = ''; el.focus();
      }).catch(() => {
        // no internet: play now, sort the name out another day
        if (!this.el.isConnected) return;
        PM.LB.playOffline(name); this.close(); I().clear(); this.onDone(name);
      });
    }
    update(dt) {
      // the box can't take keys while it's hidden, so ESC has to work from here too
      if (!this.status && I().pressed('back')) { this.close(); I().clear(); return this.onBack(); }
      super.update(dt);
    }
    submit() {
      const pin = this.el.value;
      if (!this.status || this.busy) return;
      if (pin.length !== 4) { this.err = 'A PIN is 4 numbers.'; A().sfx('nope'); return; }
      this.busy = true; this.err = '';
      PM.LB.login(this.name, pin, this.status !== 'taken').then((d) => {
        this.busy = false;
        if (!this.el.isConnected) return;
        if (d.ok) { A().sfx('oneup'); this.close(); I().clear(); return this.onDone(d.name); }
        A().sfx('nope'); this.el.value = '';
        if (d.error === 'taken') { this.status = 'taken'; return; }
        this.err = { pin: `Wrong PIN. ${d.left} ${d.left === 1 ? 'try' : 'tries'} left.`, wait: 'Too many wrong PINs. Try again in an hour.',
          old: "Someone already plays with this name. If it's you, set the PIN on the computer where you play." }[d.error] || "That didn't work. Try again in a bit.";
      }).catch(() => { this.busy = false; this.err = "Couldn't reach the internet. Try again."; });
    }
    draw(ctx) {
      const Dr = D(), w = W(), st = this.status;
      const g = ctx.createLinearGradient(0, 0, 0, H()); g.addColorStop(0, '#9fd4f0'); g.addColorStop(1, '#f5e6c8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, H());
      const title = !st ? 'Checking the name...' : st === 'taken' ? `${this.name} is taken!` : `Pick a PIN, ${this.name}!`;
      Dr.text(ctx, title, w / 2, 130, { size: 42, align: 'center', color: '#fff', outline: 8 });
      const lines = !st ? [] : st === 'taken' ? ['Is that you? Type your PIN.', 'Not you? Press ESC and pick a different name.']
        : ['Any 4 numbers. It keeps other people from using your name.', "Remember it! You'll need it to play as you on another computer."];
      lines.forEach((l, i) => Dr.text(ctx, l, w / 2, 178 + i * 26, { size: 19, align: 'center', color: '#5a4a3a' }));
      if (this.busy || this.err) Dr.text(ctx, this.busy ? 'Checking...' : this.err, w / 2, 330, { size: 17, align: 'center', color: this.busy ? '#5a4a3a' : '#c0392b' });
      Dr.text(ctx, st ? 'ENTER ok   ESC different name' : 'ESC back', w / 2, 370, { size: 15, align: 'center', color: '#5a4a3a' });
      Dr.cat(ctx, w / 2, 490, 'pholia', { pose: 'sit', t: this.t, scale: 1.6 });
    }
  }

  // ------------------------------------------------------------ hidden save-code screen (secret word on the save slots)
  // Copy the selected slot as a code, or paste a code from another computer into it.
  class SaveCode {
    constructor(g, slot, onBack) {
      this.g = g; this.slot = slot; this.onBack = onBack; this.t = 0; this.sel = 0; this.msg = ''; this.msgColor = '#3a2a22'; this.el = null;
      this.has = !!PM.Save.load(slot);
    }
    box(value, readOnly) {
      this.closeBox();
      const el = this.el = document.createElement('input');
      el.type = 'text'; el.value = value; el.readOnly = readOnly; el.autocomplete = 'off'; el.spellcheck = false;
      el.placeholder = readOnly ? '' : 'Type the 6-letter code, then press ENTER';
      Object.assign(el.style, { position: 'fixed', fontFamily: 'monospace', border: '3px solid #3a2a22', borderRadius: '10px', background: '#fffdf6',
        color: '#3a2a22', outline: 'none', padding: '0 10px', boxSizing: 'border-box' });
      const r = this.g.canvas.getBoundingClientRect(), k = r.width / W();
      Object.assign(el.style, { left: r.left + 280 * k + 'px', top: r.top + 300 * k + 'px', width: 400 * k + 'px', height: 56 * k + 'px', fontSize: 26 * k + 'px', textAlign: 'center', textTransform: 'uppercase' });
      document.body.appendChild(el);
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { this.closeBox(); I().clear(); }
        else if (e.key === 'Enter' && !readOnly) this.load(el.value);
      });
      setTimeout(() => { el.focus(); el.select(); }, 0);
    }
    closeBox() { if (this.el) { this.el.remove(); this.el = null; } }
    opts() { return this.has ? ['Copy this save as a code', 'Load a code into this slot'] : ['Load a code into this slot']; }
    say(m, ok) { this.msg = m; this.msgColor = ok ? '#2a7a3a' : '#c0392b'; A().sfx(ok ? 'select' : 'nope'); }
    copy() {
      this.busy = true; this.code = null; this.msg = 'Getting your code...'; this.msgColor = '#2a7a3a';
      PM.LB.stash(PM.Save.load(this.slot)).then((d) => {
        this.busy = false; this.code = d.code.slice(0, 3) + '-' + d.code.slice(3);
        this.say(`Type this code on the other computer within ${d.hours} hours. It works once.`, true);
        if (navigator.clipboard) navigator.clipboard.writeText(this.code).catch(() => {});
      }).catch(() => { this.busy = false; this.say("Couldn't reach the internet. Try again in a bit.", false); });
    }
    load(code) {
      code = String(code || '').trim();
      if (/^PHO1-/i.test(code)) return this.finish(PM.Save.fromCode(code));   // old long codes still work
      if (code.replace(/[^A-Za-z0-9]/g, '').length !== 6) { this.say('Codes are 6 letters and numbers, like K7P-3QX.', false); return; }
      if (PM.Save.load(this.slot)) { this.say(`Slot ${this.slot + 1} already has a save. Pick an empty slot first.`, false); return; }
      this.busy = true; this.msg = 'Checking the code...'; this.msgColor = '#2a7a3a';
      PM.LB.claim(code).then((s) => { this.busy = false; this.finish(s && typeof s.level === 'number' ? { ...PM.Save.fresh(), ...s } : null); },
        (e) => { this.busy = false; this.say(e && e.message === 'no code' ? "That code doesn't work. It may be used up or more than 24 hours old." : "Couldn't reach the internet. Try again in a bit.", false); });
    }
    finish(s) {
      if (!s) { this.say("That code doesn't work.", false); return; }
      if (PM.Save.load(this.slot)) { this.say(`Slot ${this.slot + 1} already has a save. Pick an empty slot first.`, false); return; }
      PM.Save.write(this.slot, s);
      this.closeBox(); I().clear(); this.has = true; this.sel = 0;
      this.say(`Loaded ${s.name || 'the save'} into Slot ${this.slot + 1} — Level ${s.level}!`, true);
    }
    update(dt) {
      this.t += dt;
      if (this.el || this.busy) return;   // the text box has the keyboard / waiting on the internet
      const inp = I(), n = this.opts().length;
      if (inp.pressed('back')) { A().sfx('select'); this.onBack(); return; }
      if (inp.pressed('up') || inp.pressed('down')) { this.sel = (this.sel + 1) % n; A().sfx('move'); }
      if (inp.keyPressed('Enter') || inp.keyPressed('Space')) {
        const o = this.opts()[this.sel]; this.msg = ''; this.code = null;
        if (o.startsWith('Copy')) this.copy(); else this.box('', false);
      }
    }
    draw(ctx) {
      const Dr = D(), w = W();
      ctx.fillStyle = '#2a1f28'; ctx.fillRect(0, 0, w, H());
      Dr.text(ctx, 'Save Codes', w / 2, 70, { size: 40, align: 'center', color: '#ffd77a', outline: 7 });
      const s = PM.Save.load(this.slot);
      Dr.text(ctx, `Slot ${this.slot + 1}: ` + (s ? `${s.name || 'no name'} — Level ${s.level}` : 'empty'), w / 2, 110, { size: 20, align: 'center', color: '#f3e7cf' });
      this.opts().forEach((o, i) => {
        Dr.panel(ctx, w / 2 - 230, 140 + i * 70, 460, 54, 870 + i, i === this.sel && !this.el ? '#ffe58a' : '#fff8e8');
        Dr.text(ctx, o, w / 2, 175 + i * 70, { size: 21, align: 'center' });
      });
      if (this.code) Dr.text(ctx, this.code, w / 2, 350, { size: 64, align: 'center', color: '#fff', outline: 8 });
      if (this.msg) Dr.text(ctx, this.msg, w / 2, 410, { size: 18, align: 'center', color: this.msgColor === '#c0392b' ? '#ff8a7a' : '#9fe08a' });
      Dr.text(ctx, this.el ? 'ESC close the box' : '↑/↓ choose   ENTER ok   ESC back', w / 2, 515, { size: 15, align: 'center', color: '#a89a86' });
    }
  }

  // ------------------------------------------------------------ leaderboards screen (title menu, L)
  class Leaderboard {
    constructor(g, onBack) {
      this.g = g; this.onBack = onBack; this.t = 0; this.cache = {};
      const levels = Object.keys(PM.LEVELS).map(Number).filter((n) => n >= 1 && n <= 50).sort((a, b) => a - b);
      this.tabs = [{ key: 'fastest', title: 'Fastest Full Game' }, { key: 'penalty', title: 'Time + Penalty' }, { key: 'furthest', title: 'Furthest Reached' },
        ...levels.map((n) => ({ key: 'L' + n, level: n, title: `Level ${n}: ${PM.LEVELS[n].name || ''}` }))];
      this.tab = 0; this.me = PM.LB.lastName(); this.open();
    }
    open() {
      const tb = this.tabs[this.tab];
      if (!this.cache[tb.key]) {
        const lb = this.cache[tb.key] = { state: 'loading', rows: [], scroll: 0, holdT: 0 };
        (tb.level ? PM.LB.level(tb.level) : PM.LB.board(tb.key)).then((rows) => { lb.rows = rows; lb.state = 'ok'; }).catch(() => { lb.state = 'offline'; });
      }
      this.lb = this.cache[tb.key];
    }
    update(dt) {
      this.t += dt;
      const inp = I();
      if (inp.pressed('back')) { A().sfx('select'); this.onBack(); return; }
      const d = (inp.keyPressed('ArrowRight') || inp.keyPressed('KeyD') ? 1 : 0) - (inp.keyPressed('ArrowLeft') || inp.keyPressed('KeyA') ? 1 : 0);
      if (d) { this.tab = (this.tab + d + this.tabs.length) % this.tabs.length; A().sfx('move'); this.open(); }
      scrollList(this.lb, dt, 11);
    }
    value(r) {
      const k = this.tabs[this.tab].key, LB = PM.LB;
      if (this.tabs[this.tab].level) return LB.fmtShort(r.time);
      if (k === 'fastest') return LB.fmt(r.time) + (r.gameOvers ? `   ${r.gameOvers} restart${r.gameOvers > 1 ? 's' : ''}` : '');
      if (k === 'penalty') return LB.fmt(r.score) + (r.gameOvers ? `  (${LB.fmt(r.time)} + ${r.gameOvers}×${LB.PENALTY}s)` : '');
      return (r.finished ? 'Beat the game!' : `Level ${r.level}`) + '   ' + LB.fmt(r.time);
    }
    draw(ctx) {
      const Dr = D(), w = W(), tb = this.tabs[this.tab], lb = this.lb;
      ctx.fillStyle = '#2a1f28'; ctx.fillRect(0, 0, w, H());
      Dr.text(ctx, 'Leaderboards', w / 2, 52, { size: 38, align: 'center', color: '#ffd77a', outline: 7 });
      Dr.text(ctx, '◀  ' + tb.title + '  ▶', w / 2, 92, { size: 22, align: 'center', color: '#fff' });
      const sub = { fastest: 'Beat all 50 levels in the least time', penalty: `Total time, plus ${PM.LB.PENALTY} seconds for every restart (game over)`, furthest: 'How far every player has made it' }[tb.key] || 'Fastest clears of this level';
      Dr.text(ctx, sub, w / 2, 116, { size: 15, align: 'center', color: '#a89a86' });
      Dr.panel(ctx, 150, 130, 660, 370, 860, '#fff8e8');
      if (lb.state !== 'ok') Dr.text(ctx, lb.state === 'loading' ? 'Loading...' : "Couldn't reach the leaderboard", w / 2, 300, { size: 20, align: 'center', color: '#7a6a5a' });
      else drawRows(ctx, lb, 175, 142, 610, 11, (r) => this.value(r), (r) => this.me && r.name === this.me, 32);
      Dr.text(ctx, `←/→ change board (${this.tab + 1}/${this.tabs.length})   ↑/↓ scroll   ★ = Hard Mode   ESC back`, w / 2, 525, { size: 14, align: 'center', color: '#a89a86' });
    }
  }

  // ------------------------------------------------------------ recommendations (title menu, R)
  // Ideas for the game that players post and everyone can read. Stored in the leaderboard sheet.
  class Ideas {
    constructor(g, onBack) {
      this.g = g; this.onBack = onBack; this.t = 0; this.el = null; this.msg = ''; this.ok = true; this.name = '';
      this.lb = { state: 'loading', rows: [], scroll: 0, holdT: 0 };
      PM.LB.ideas().then((rows) => { this.lb.rows = rows; this.lb.state = 'ok'; }).catch(() => { this.lb.state = 'offline'; });
    }
    write() {
      if (!PM.LB.signedIn(this.name)) {
        // who's posting?
        this.g.signIn(this.name, (name) => { this.name = name; this.g.screen = this; this.write(); }, () => { this.g.screen = this; });
        return;
      }
      this.msg = '';
      const el = this.el = document.createElement('input');
      el.type = 'text'; el.maxLength = 50; el.autocomplete = 'off'; el.placeholder = 'Type your recommendation (up to 50 letters), then press ENTER';
      Object.assign(el.style, { position: 'fixed', fontFamily: 'PatrickHand, sans-serif', border: '3px solid #3a2a22', borderRadius: '10px', background: '#fffdf6',
        color: '#3a2a22', outline: 'none', boxSizing: 'border-box' });
      document.body.appendChild(el);
      this.place(); this.onResize = () => this.place(); window.addEventListener('resize', this.onResize);
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();   // typing shouldn't move or confirm anything
        if (e.key === 'Escape') { this.closeBox(); I().clear(); }
        else if (e.key === 'Enter' && !this.busy) this.send();
      });
      setTimeout(() => el.focus(), 0);
    }
    place() {
      const r = this.g.canvas.getBoundingClientRect(), k = r.width / W();
      Object.assign(this.el.style, { left: r.left + 100 * k + 'px', top: r.top + 438 * k + 'px', width: 760 * k + 'px', height: 44 * k + 'px', fontSize: 20 * k + 'px', padding: `0 ${10 * k}px` });
    }
    closeBox() { if (this.el) { this.el.remove(); this.el = null; window.removeEventListener('resize', this.onResize); } }
    say(m, ok) { this.msg = m; this.ok = ok; A().sfx(ok ? 'oneup' : 'nope'); }
    send() {
      const text = this.el.value.trim();
      if (!text) return this.say('Type something first!', false);
      this.busy = true; this.msg = 'Posting...'; this.ok = true; this.el.readOnly = true;
      const done = () => { this.busy = false; if (this.el) this.el.readOnly = false; };
      PM.LB.postIdea(this.name, text).then((d) => {
        done();
        if (d.ok) { Object.assign(this.lb, { rows: d.rows, state: 'ok', scroll: 0 }); this.closeBox(); I().clear(); return this.say('Posted! Thanks for the idea.', true); }
        if (d.error === 'key') { this.closeBox(); I().clear(); return this.say('Please sign in again: press ENTER and type your PIN.', false); }
        this.say({ words: "Let's keep it friendly — try different words.", private: 'No links, emails or phone numbers, please.', short: 'Tell us a little more!',
          repeat: 'Somebody already posted that one!', busy: "That's a lot of ideas for one day! Try again tomorrow." }[d.error] || "That didn't work. Try again in a bit.", false);
      }).catch(() => { done(); this.say("Couldn't reach the internet. Try again in a bit.", false); });
    }
    update(dt) {
      this.t += dt;
      if (this.el) { if (document.activeElement !== this.el && I().anyPressed()) this.el.focus(); return; }   // the text box has the keyboard
      if (I().pressed('back')) { A().sfx('select'); return this.onBack(); }
      if (I().keyPressed('Enter')) { A().sfx('select'); I().clear(); return this.write(); }
      scrollList(this.lb, dt, 4);
    }
    draw(ctx) {
      const Dr = D(), w = W(), lb = this.lb, writing = !!this.el;
      ctx.fillStyle = '#2a1f28'; ctx.fillRect(0, 0, w, H());
      Dr.text(ctx, 'Recommendations', w / 2, 52, { size: 38, align: 'center', color: '#ffd77a', outline: 7 });
      Dr.text(ctx, 'Ideas for the game from everyone who plays it', w / 2, 82, { size: 17, align: 'center', color: '#a89a86' });
      Dr.panel(ctx, 100, 98, 760, 326, 861, '#fff8e8');
      if (lb.state !== 'ok') Dr.text(ctx, lb.state === 'loading' ? 'Loading...' : "Couldn't reach the recommendations", w / 2, 265, { size: 20, align: 'center', color: '#7a6a5a' });
      else if (!lb.rows.length) Dr.text(ctx, 'Nothing here yet. Post the first one!', w / 2, 265, { size: 20, align: 'center', color: '#7a6a5a' });
      else lb.rows.slice(lb.scroll, lb.scroll + 4).forEach((r, k) => {
        const y = 110 + k * 77;
        if (k) { ctx.fillStyle = '#e4d8c0'; ctx.fillRect(120, y - 2, 720, 2); }
        nameText(ctx, r.name, 122, y + 20, { size: 16, color: '#c0583e' });
        if (r.date) Dr.text(ctx, new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 838, y + 20, { size: 14, align: 'right', color: '#7a6a5a' });
        // very long words are split so they can't run off the page
        Dr.wrap(ctx, r.text.replace(/(\S{40})(?=\S)/g, '$1 '), 700, 18).slice(0, 2).forEach((l, i) => Dr.text(ctx, l, 122, y + 42 + i * 22, { size: 18 }));
      });
      if (this.msg) Dr.text(ctx, this.msg, w / 2, writing ? 500 : 468, { size: 18, align: 'center', color: this.ok ? '#9fe08a' : '#ff8a7a' });
      else if (writing) Dr.text(ctx, `Posting as ${this.name}. Everyone can see this, so leave out personal info.`, w / 2, 500, { size: 16, align: 'center', color: '#f3e7cf' });
      const more = lb.rows.length > 4 ? `↑/↓ scroll (${lb.scroll + 1}–${Math.min(lb.rows.length, lb.scroll + 4)} of ${lb.rows.length})   ` : '';
      Dr.text(ctx, writing ? 'ENTER post   ESC cancel' : more + 'ENTER write one   ESC back', w / 2, 525, { size: 15, align: 'center', color: '#a89a86' });
    }
  }

  PM.UI = { Ideas, drawHUD, RadioPanel, PauseMenu, LevelSelect, SpeedrunSelect, CompleteCard, Shop, Title, MessageScreen, NameEntry, PinEntry, Leaderboard, SaveCode, dim };
})();
