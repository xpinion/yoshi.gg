// The cave map: tiles, what is solid, and a pre-drawn picture of the whole cave.
//
// MAP LEGEND (levels/cave.js)
//   Blocks you can mine:  d  dirt (1 hit)   p  packed dirt (2 hits)   G  sapphire ore (2 hits, drops a sapphire)
//   Too hard for now:     x  stone          *  glowing crystal        #  bedrock (never breaks)
//   .  floor              ~  water          r  boulder                m  glowing mushroom (cut it)
//   n  foreman's note     S  where you start                          C  the old chest (dull pickaxe)
//   g  3 sapphires       b  bat            s  slime
//   1 2 3 4  dungeon doors (3 tiles each)                 F  the big final door (3 tiles)
FC.World = class {
  constructor(data, dug = []) {
    const T = FC.CONFIG.TILE;
    this.name = data.name;
    this.regions = data.regions || [];
    this.rows = data.map.map((r) => r.split(''));
    this.h = this.rows.length;
    this.w = Math.max(...this.rows.map((r) => r.length));
    for (const r of this.rows) while (r.length < this.w) r.push('#');
    for (const k of dug) { const [x, y] = k.split(',').map(Number); if (this.rows[y]) this.rows[y][x] = '.'; }
    this.damage = {};
    this.pxW = this.w * T; this.pxH = this.h * T;
    this.spawns = []; this.pickups = []; this.doors = []; this.notes = {};
    const doorTiles = {};
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const ch = this.rows[y][x];
      if (ch === 'S') { this.start = { tx: x, ty: y }; this.rows[y][x] = '.'; }
      else if (ch === 'C') this.chest = { tx: x, ty: y };
      else if (ch === 'g') { this.pickups.push({ kind: 'bluegem', value: 3, tx: x, ty: y, id: `g${x},${y}` }); this.rows[y][x] = '.'; }
      else if (ch === 'b' || ch === 's') { this.spawns.push({ kind: ch === 'b' ? 'bat' : 'slime', tx: x, ty: y }); this.rows[y][x] = '.'; }
      else if ('1234F'.includes(ch)) (doorTiles[ch] = doorTiles[ch] || []).push({ x, y });
    }
    for (const n of data.notes || []) this.notes[`${n.x},${n.y}`] = n.page;
    for (const [ch, tiles] of Object.entries(doorTiles)) {
      const xs = tiles.map((t) => t.x), ys = tiles.map((t) => t.y);
      const d = { ch, x: Math.min(...xs), y: Math.min(...ys) };
      d.w = Math.max(...xs) - d.x + 1; d.h = Math.max(...ys) - d.y + 1;
      d.horizontal = d.w >= d.h;
      if (d.horizontal) d.facing = this.isFloorish(d.x + 1, d.y + d.h) ? 'down' : 'up';
      else d.facing = this.isFloorish(d.x + d.w, d.y + 1) ? 'right' : 'left';
      this.doors.push(d);
    }
    if (!this.start) this.start = { tx: 2, ty: 2 };
    this.bg = document.createElement('canvas');
    this.bg.width = this.pxW; this.bg.height = this.pxH;
    this.bgCtx = this.bg.getContext('2d');
    this.renderAll();
  }

  get(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.w && ty < this.h ? this.rows[ty][tx] : '#'; }
  isWallish(tx, ty) { return FC.World.BLOCKS.includes(this.get(tx, ty)); }
  isFloorish(tx, ty) { return '.rmnCO'.includes(this.get(tx, ty)); }
  noteAt(tx, ty) { return this.notes[`${tx},${ty}`] || 1; }
  doorAt(tx, ty) { return this.doors.find((d) => tx >= d.x && tx < d.x + d.w && ty >= d.y && ty < d.y + d.h); }

  // is any tile under this rectangle solid? `solid` decides which tiles count
  rectSolid(x, y, w, h, solid) {
    const T = FC.CONFIG.TILE;
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.01) / T);
    const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.01) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solid(this.get(tx, ty))) return true;
    return false;
  }

  set(tx, ty, ch) {
    this.rows[ty][tx] = ch;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.drawTile(tx + dx, ty + dy);
  }

  drawTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return;
    const D = FC.Draw, c = this.bgCtx, ch = this.get(tx, ty);
    if (FC.World.BLOCKS.includes(ch)) D.wall(c, this, tx, ty);
    else if (ch === '~') D.water(c, this, tx, ty);
    else D.floor(c, this, tx, ty);
    if (ch === '*') D.crystal(c, tx, ty);
    else if (ch === 'r') D.boulder(c, tx, ty);
    else if (ch === 'm') D.mushroom(c, tx, ty);
    else if (ch === 'n') D.note(c, tx, ty);
    else if (ch === 'C' || ch === 'O') D.chest(c, tx, ty, ch === 'O');
  }

  renderAll() {
    const T = FC.CONFIG.TILE;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.drawTile(x, y);
    FC.Draw.rubble(this.bgCtx, (this.start.tx + 0.5) * T, (this.start.ty - 1) * T);
  }

  regionAt(px, py) {
    const T = FC.CONFIG.TILE, tx = px / T, ty = py / T;
    let best = null, bd = Infinity;
    for (const r of this.regions) {
      const d = Math.hypot(tx - r.x, ty - r.y);
      if (d < r.r && d < bd) { bd = d; best = r; }
    }
    return best;
  }
};

// tiles drawn as raised blocks
FC.World.BLOCKS = '#*dpxG1234F';
// how many pickaxe hits each block takes (missing = too hard)
FC.World.HITS = { d: 1, p: 2, G: 2 };
// with the Sharp Pickaxe
FC.World.HITS_SHARP = { d: 1, p: 1, G: 1, x: 3 };
