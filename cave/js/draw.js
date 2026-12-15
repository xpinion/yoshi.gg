// All the art. Everything is drawn with code, no image files.
FC.Draw = (() => {
  const T = FC.CONFIG.TILE;
  const TAU = Math.PI * 2;

  // same random number every time for the same tile, so the cave always looks the same
  function hash(x, y, s = 0) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Small text skips the pixel effect so it stays easy to read: it is saved up and
  // written on the full-size screen after the pixel picture is drawn (see Game.draw).
  function text(ctx, str, x, y, o = {}) {
    const { size = 24, color = '#fff', align = 'left', shadow = true, base = 'alphabetic', alpha = 1 } = o;
    const write = (c) => {
      c.font = `${size}px PatrickHand, 'Comic Sans MS', sans-serif`;
      c.textAlign = align; c.textBaseline = base;
      if (shadow) { c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillText(str, x + 2, y + 2); }
      c.fillStyle = color; c.fillText(str, x, y);
    };
    const px = FC.pixelLayers;
    if (px && ctx === px.art && size < px.SHARP_BELOW) {
      const m = ctx.getTransform(), P = px.P, a = ctx.globalAlpha * alpha;
      px.queue.push((c) => { c.save(); c.setTransform(m.a * P, m.b * P, m.c * P, m.d * P, m.e * P, m.f * P); c.globalAlpha = a; write(c); c.restore(); });
      return;
    }
    ctx.save(); ctx.globalAlpha *= alpha; write(ctx); ctx.restore();
  }
  function wrap(ctx, str, maxW, size) {
    ctx.font = `${size}px PatrickHand, 'Comic Sans MS', sans-serif`;
    const words = str.split(' '), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  function ellipse(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); ctx.fill();
  }

  // ---------------------------------------------------------------- small icons
  function heartShape(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
    ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.35);
    ctx.closePath();
  }
  // fill: 0 empty, 1 half, 2 full
  function heart(ctx, x, y, s, fill) {
    ctx.save();
    heartShape(ctx, x, y, s);
    ctx.fillStyle = '#3a1a22'; ctx.fill();
    if (fill > 0) {
      ctx.save(); heartShape(ctx, x, y, s); ctx.clip();
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(x - s * 0.5, y, fill === 2 ? s : s * 0.5, s);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ellipse(ctx, x - s * 0.22, y + s * 0.28, s * 0.1, s * 0.07, 'rgba(255,255,255,0.5)');
      ctx.restore();
    }
    heartShape(ctx, x, y, s);
    ctx.strokeStyle = '#140a0d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  // the four element symbols (fire flame, wind cloud, earth leaf, water drop) and a few plain shapes
  function shape(ctx, kind, x, y, r) {
    ctx.beginPath();
    if (kind === 'flame') {
      ctx.moveTo(x, y + r);
      ctx.bezierCurveTo(x - r, y + r, x - r * 0.9, y - r * 0.1, x - r * 0.2, y - r);
      ctx.quadraticCurveTo(x - r * 0.1, y - r * 0.2, x + r * 0.25, y - r * 0.3);
      ctx.quadraticCurveTo(x + r * 0.45, y - r * 0.75, x + r * 0.35, y - r * 0.95);
      ctx.bezierCurveTo(x + r, y - r * 0.3, x + r, y + r, x, y + r);
      ctx.closePath(); return;
    }
    if (kind === 'cloud') {
      ctx.arc(x - r * 0.45, y + r * 0.15, r * 0.45, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(x, y - r * 0.2, r * 0.55, Math.PI, Math.PI * 2);
      ctx.arc(x + r * 0.5, y + r * 0.15, r * 0.4, Math.PI * 1.5, Math.PI * 0.5);
      ctx.closePath(); return;
    }
    if (kind === 'leaf') {
      ctx.moveTo(x - r * 0.8, y + r * 0.8);
      ctx.quadraticCurveTo(x - r * 0.9, y - r * 0.7, x + r * 0.8, y - r * 0.8);
      ctx.quadraticCurveTo(x + r * 0.7, y + r * 0.9, x - r * 0.8, y + r * 0.8);
      ctx.closePath(); return;
    }
    if (kind === 'drop') {
      ctx.moveTo(x, y - r);
      ctx.bezierCurveTo(x + r * 0.2, y - r * 0.5, x + r * 0.75, y, x + r * 0.75, y + r * 0.35);
      ctx.arc(x, y + r * 0.35, r * 0.75, 0, Math.PI);
      ctx.bezierCurveTo(x - r * 0.75, y, x - r * 0.2, y - r * 0.5, x, y - r);
      ctx.closePath(); return;
    }
    if (kind === 'triangle') { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.7); ctx.lineTo(x - r * 0.95, y + r * 0.7); ctx.closePath(); }
    else if (kind === 'circle') ctx.arc(x, y, r * 0.85, 0, TAU);
    else if (kind === 'square') ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
    else { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y); ctx.closePath(); }
  }
  function gem(ctx, x, y, s, color, t) {
    const dark = color === 'blue' ? '#1f5fbf' : '#1f9e55', light = color === 'blue' ? '#7cc4ff' : '#79f0a6';
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, -s * 0.2); ctx.lineTo(0, s); ctx.lineTo(-s * 0.7, -s * 0.2); ctx.closePath();
    ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, -s * 0.2); ctx.lineTo(0, 0); ctx.lineTo(-s * 0.7, -s * 0.2); ctx.closePath();
    ctx.fillStyle = light; ctx.fill();
    ctx.strokeStyle = '#0c1a14'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, -s * 0.2); ctx.lineTo(0, s); ctx.lineTo(-s * 0.7, -s * 0.2); ctx.closePath(); ctx.stroke();
    if (t !== undefined && Math.sin(t * 3) > 0.7) { ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.35, -s * 0.55, 3, 3); }
    ctx.restore();
  }
  // the dull pickaxe: handle points from the hand along `angle`, head at the far end
  function pickaxe(ctx, x, y, angle, scale = 1, sharp = false) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    ctx.fillStyle = '#7a4a24'; ctx.fillRect(-2, -2, 4, 28);           // handle
    ctx.fillStyle = '#5a3418'; ctx.fillRect(-3, -2, 6, 6);            // grip wrap
    ctx.fillStyle = sharp ? '#d6e2ee' : '#7d7f84';                   // head: shiny or dull
    ctx.beginPath(); ctx.moveTo(-16, 30); ctx.quadraticCurveTo(0, 18, 16, 30); ctx.lineTo(14, 32); ctx.quadraticCurveTo(0, 25, -14, 32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d5f63'; ctx.fillRect(-4, 23, 8, 6);
    if (sharp) { ctx.fillStyle = '#4aa8ff'; ctx.fillRect(-2, 24, 4, 4); }                  // blue gem set in it
    else { ctx.fillStyle = '#9a6a42'; ctx.fillRect(8, 27, 3, 2); ctx.fillRect(-11, 28, 3, 2); }   // rust spots
    ctx.restore();
  }
  function chest(ctx, tx, ty, open) {
    const x = tx * T, y = ty * T;
    ellipse(ctx, x + 16, y + 29, 15, 4, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = '#6b4424'; ctx.fillRect(x + 3, y + 12, 26, 17);
    ctx.fillStyle = '#4f2f16'; ctx.fillRect(x + 3, y + 20, 26, 2);
    ctx.fillStyle = '#8a8f96'; ctx.fillRect(x + 3, y + 12, 3, 17); ctx.fillRect(x + 26, y + 12, 3, 17);
    if (open) {
      ctx.fillStyle = '#1a100a'; ctx.fillRect(x + 6, y + 9, 20, 6);
      ctx.fillStyle = '#7a5230'; ctx.fillRect(x + 3, y + 1, 26, 9);
      ctx.fillStyle = '#8a8f96'; ctx.fillRect(x + 3, y + 1, 3, 9); ctx.fillRect(x + 26, y + 1, 3, 9);
    } else {
      ctx.fillStyle = '#7a5230'; rr(ctx, x + 3, y + 5, 26, 9, [6, 6, 0, 0]); ctx.fill();
      ctx.fillStyle = '#8a8f96'; ctx.fillRect(x + 3, y + 6, 3, 8); ctx.fillRect(x + 26, y + 6, 3, 8);
      ctx.fillStyle = '#c9a646'; ctx.fillRect(x + 13, y + 12, 6, 6);
      ctx.fillStyle = '#2a1a0a'; ctx.fillRect(x + 15, y + 14, 2, 3);
      ctx.fillStyle = 'rgba(30,20,10,0.35)'; ctx.fillRect(x + 8, y + 8, 5, 2); ctx.fillRect(x + 19, y + 16, 6, 2);  // dust
    }
  }
  function torch(ctx, x, y, t, seed = 0) {
    ellipse(ctx, x, y, 7, 2.5, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = '#6b4424'; ctx.fillRect(x - 2, y - 16, 4, 16);
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 3, y - 18, 6, 4);
    const f = Math.sin(t * 12 + seed) * 1.5;
    ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.ellipse(x, y - 23, 5, 7 + f, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.ellipse(x, y - 21, 2.5, 4 + f * 0.6, 0, 0, TAU); ctx.fill();
  }
  function snack(ctx, x, y) {   // a glowing mushroom on a stick
    ctx.fillStyle = '#8a5a30'; ctx.fillRect(x - 1, y - 2, 2, 12);
    ellipse(ctx, x, y - 2, 6, 5, '#2fb7a8'); ellipse(ctx, x - 2, y - 4, 2, 1.5, '#9ff7ea');
  }
  // cracks on a block that has been hit but not broken yet
  function cracks(ctx, x, y, amount) {
    ctx.strokeStyle = 'rgba(10,6,4,0.85)'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(x + 16, y + 6); ctx.lineTo(x + 12, y + 14); ctx.lineTo(x + 18, y + 19); ctx.lineTo(x + 13, y + 27);
    if (amount > 0.6) { ctx.moveTo(x + 12, y + 14); ctx.lineTo(x + 5, y + 12); ctx.moveTo(x + 18, y + 19); ctx.lineTo(x + 27, y + 22); }
    ctx.stroke();
  }

  // ---------------------------------------------------------------- people (pixel sprites from js/sprites.js)
  // x, y = point between the feet. dir: down/up/left/right. walk: animation clock.
  function person(ctx, who, x, y, dir, walk = 0, moving = false, o = {}) {
    const P = FC.CONFIG.PIXEL, S = FC.Sprites;
    const frame = moving ? ['a', 'stand', 'b', 'stand'][Math.floor(walk / 1.4) % 4] : 'stand';
    const spr = S.get(who, dir === 'left' ? 'right' : dir, frame, o.mouth);
    ctx.save();
    if (o.scale) { ctx.translate(x, y); ctx.scale(o.scale, o.scale); }
    else ctx.translate(Math.round(x / P) * P, Math.round(y / P) * P);   // line up with the big pixels
    if (!o.noShadow) ellipse(ctx, 0, 0, 13, 4, 'rgba(0,0,0,0.35)');
    if (dir === 'left') ctx.scale(-1, 1);
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spr, -7 * P, -(S.H - 1) * P, S.W * P, S.H * P);
    ctx.imageSmoothingEnabled = prev;
    ctx.restore();
  }

  // ---------------------------------------------------------------- enemies
  function bat(ctx, b, t) {
    const fly = Math.sin(t * 14 + b.seed) ;
    const y = b.y - 22 + Math.sin(t * 3 + b.seed) * 3;
    ellipse(ctx, b.x, b.y - 2, 8, 3, 'rgba(0,0,0,0.3)');
    ctx.save(); ctx.translate(b.x, y);
    if (b.hurtT > 0) ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 60);
    ctx.fillStyle = '#3d2a52';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 4, -2);
      ctx.lineTo(s * 18, -8 - fly * 8); ctx.lineTo(s * 14, 2 - fly * 3); ctx.lineTo(s * 9, -1); ctx.lineTo(s * 6, 4);
      ctx.closePath(); ctx.fill();
    }
    ellipse(ctx, 0, 0, 7, 6.5, '#4e3868');
    ctx.fillStyle = '#4e3868';
    ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(-4, -10); ctx.lineTo(-1, -5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -4); ctx.lineTo(4, -10); ctx.lineTo(1, -5); ctx.fill();
    ctx.restore();
  }
  function batEyes(ctx, b, t) {
    const y = b.y - 22 + Math.sin(t * 3 + b.seed) * 3;
    ctx.fillStyle = b.state === 'swoop' ? '#ff5050' : '#ffb347';
    ctx.fillRect(b.x - 4, y - 1, 2.5, 2.5); ctx.fillRect(b.x + 1.5, y - 1, 2.5, 2.5);
  }
  function slime(ctx, s, t) {
    let squash = 1, lift = 0;
    if (s.hopping > 0) { const p = 1 - s.hopping / s.hopLen; lift = Math.sin(p * Math.PI) * 12; squash = 0.85; }
    else { squash = 1 + Math.sin(t * 5 + s.seed) * 0.06; if (s.hopT < 0.2) squash = 1.2; }
    const w = 13 * squash, h = 11 / squash;
    ellipse(ctx, s.x, s.y - 1, 11, 3.5, 'rgba(0,0,0,0.35)');
    ctx.save();
    if (s.hurtT > 0) ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 60);
    const y = s.y - 2 - lift;
    ctx.fillStyle = 'rgba(90,220,120,0.85)';
    ctx.beginPath(); ctx.ellipse(s.x, y - h, w, h, 0, Math.PI, TAU); ctx.lineTo(s.x + w, y); ctx.lineTo(s.x - w, y); ctx.closePath(); ctx.fill();
    ellipse(ctx, s.x - 4, y - h - 3, 3.5, 2.5, 'rgba(255,255,255,0.55)');
    const ex = Math.sign(s.faceX || 0) * 2;
    ellipse(ctx, s.x - 4 + ex, y - h + 2, 2, 2.6, '#123018'); ellipse(ctx, s.x + 4 + ex, y - h + 2, 2, 2.6, '#123018');
    ctx.restore();
  }

  // ---------------------------------------------------------------- cave tiles
  const FLOORS = ['#3b312b', '#382e29', '#3e3430', '#362c27'];
  function floor(ctx, w, tx, ty) {
    const x = tx * T, y = ty * T;
    ctx.fillStyle = FLOORS[Math.floor(hash(tx, ty) * 4)]; ctx.fillRect(x, y, T, T);
    for (let i = 0; i < 4; i++) {
      const r = hash(tx, ty, i + 1);
      if (r < 0.55) {
        ctx.fillStyle = r < 0.2 ? '#4d423b' : r < 0.4 ? '#2d2520' : '#433832';
        ctx.fillRect(x + Math.floor(hash(tx, ty, i + 7) * 27) + 1, y + Math.floor(hash(tx, ty, i + 13) * 28) + 1, 2 + Math.floor(r * 5), 2);
      }
    }
    if (hash(tx, ty, 40) < 0.07) {
      ctx.strokeStyle = '#2a221e'; ctx.lineWidth = 1.5; ctx.beginPath();
      const cx = x + 8 + hash(tx, ty, 41) * 16, cy = y + 8 + hash(tx, ty, 42) * 16;
      ctx.moveTo(cx - 7, cy - 3); ctx.lineTo(cx - 1, cy); ctx.lineTo(cx + 2, cy + 6); ctx.moveTo(cx - 1, cy); ctx.lineTo(cx + 7, cy - 2); ctx.stroke();
    }
    // shadow cast by a wall just above
    if (w.isWallish(tx, ty - 1)) {
      const g = ctx.createLinearGradient(0, y, 0, y + 12); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, T, 12);
    }
  }
  // colours for each kind of block: top, top speckle, edge, front face, face highlight, face lines
  const BLOCK = {
    '#': ['#141010', '#1b1513', '#2a221e', '#2e2724', '#3a312c', '#221c19'],   // bedrock
    d: ['#5b3d27', '#6a4830', '#74513a', '#7a5538', '#8e6545', '#64452d'],     // dirt
    p: ['#45372d', '#564538', '#5c4b3e', '#625244', '#756252', '#4e4035'],     // packed dirt
    x: ['#46464d', '#55555d', '#5d5d66', '#6c6c76', '#82828c', '#56565e'],     // stone
    G: ['#45372d', '#564538', '#5c4b3e', '#625244', '#756252', '#4e4035'],     // gem ore
    '*': ['#2c2438', '#362c44', '#3e3250', '#4a3d5e', '#5c4c72', '#3a3048'],   // crystal rock
  };
  function wall(ctx, w, tx, ty) {
    const x = tx * T, y = ty * T, ch = w.get(tx, ty);
    const P = BLOCK[ch] || BLOCK['#'];
    const open = (dx, dy) => !w.isWallish(tx + dx, ty + dy);
    ctx.fillStyle = P[0]; ctx.fillRect(x, y, T, T);
    if (ch !== '#') { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1); }
    for (let i = 0; i < 3; i++) if (hash(tx, ty, 3 + i) < 0.6) { ctx.fillStyle = P[1]; ctx.fillRect(x + 3 + hash(tx, ty, 4 + i) * 22, y + 3 + hash(tx, ty, 5 + i) * 22, 4 + i * 2, 3); }
    if (ch === 'G') gemSpecks(ctx, tx, ty, x, y);
    if (open(0, -1)) { ctx.fillStyle = P[2]; ctx.fillRect(x, y, T, 3); }
    if (open(-1, 0)) { ctx.fillStyle = P[2]; ctx.fillRect(x, y, 3, T); }
    if (open(1, 0)) { ctx.fillStyle = P[2]; ctx.fillRect(x + T - 3, y, 3, T); }
    if (open(0, 1)) {
      // the side of the block you see from the front
      const fy = y + 12;
      ctx.fillStyle = P[3]; ctx.fillRect(x, fy, T, T - 12);
      ctx.fillStyle = P[4]; ctx.fillRect(x, fy, T, 3);
      ctx.fillStyle = P[5];
      ctx.fillRect(x, fy + 7 + Math.floor(hash(tx, ty, 8) * 3), T, 2);
      ctx.fillRect(x, fy + 14 + Math.floor(hash(tx, ty, 9) * 3), T, 2);
      ctx.fillStyle = '#3e322b';
      ctx.fillRect(x + Math.floor(hash(tx, ty, 10) * 26), fy + 3, 2, 5);
      ctx.fillRect(x + Math.floor(hash(tx, ty, 11) * 26), fy + 10, 2, 5);
      if (open(-1, 0)) { ctx.fillStyle = P[5]; ctx.fillRect(x, fy, 3, T - 12); }
      if (open(1, 0)) { ctx.fillStyle = P[5]; ctx.fillRect(x + T - 3, fy, 3, T - 12); }
      if (ch === 'G') gemSpecks(ctx, tx, ty, x, fy - 6);
      if (ch !== '#') { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, fy - 1, T, 1); }
    }
  }
  function gemSpecks(ctx, tx, ty, x, y) {
    for (let i = 0; i < 4; i++) {
      const gx = x + 5 + hash(tx, ty, 60 + i) * 20, gy = y + 5 + hash(tx, ty, 70 + i) * 18;
      ctx.fillStyle = i % 2 ? '#5ab8ff' : '#79f0a6';
      ctx.beginPath(); ctx.moveTo(gx, gy - 3); ctx.lineTo(gx + 3, gy); ctx.lineTo(gx, gy + 3); ctx.lineTo(gx - 3, gy); ctx.fill();
    }
  }
  function crystal(ctx, tx, ty) {
    const x = tx * T, y = ty * T;
    const shards = [[8, 18, 5], [16, 24, 6], [24, 16, 4]];
    for (const [sx, hgt, wd] of shards) {
      const k = hash(tx, ty, sx);
      const bx = x + sx + (k - 0.5) * 4, by = y + T - 1, h = hgt + k * 6;
      ctx.fillStyle = '#7b3fbf';
      ctx.beginPath(); ctx.moveTo(bx - wd, by); ctx.lineTo(bx - wd * 0.6, by - h * 0.75); ctx.lineTo(bx, by - h); ctx.lineTo(bx + wd * 0.6, by - h * 0.75); ctx.lineTo(bx + wd, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c89bff';
      ctx.beginPath(); ctx.moveTo(bx - wd * 0.6, by - h * 0.75); ctx.lineTo(bx, by - h); ctx.lineTo(bx, by); ctx.lineTo(bx - wd, by); ctx.closePath(); ctx.fill();
    }
  }
  function water(ctx, w, tx, ty) {
    const x = tx * T, y = ty * T;
    ctx.fillStyle = '#17304a'; ctx.fillRect(x, y, T, T);
    ctx.fillStyle = '#244766';
    if (w.get(tx, ty - 1) !== '~') ctx.fillRect(x, y, T, 4);
    if (w.get(tx - 1, ty) !== '~') ctx.fillRect(x, y, 3, T);
    if (w.get(tx + 1, ty) !== '~') ctx.fillRect(x + T - 3, y, 3, T);
    if (w.get(tx, ty + 1) !== '~') { ctx.fillStyle = '#5a4a40'; ctx.fillRect(x, y + T - 3, T, 3); }
  }
  function waterShine(ctx, tx, ty, t, cx, cy) {
    const k = hash(tx, ty, 50);
    const p = (t * 0.5 + k) % 1;
    ctx.fillStyle = `rgba(150,210,255,${0.25 * Math.sin(p * Math.PI)})`;
    ctx.fillRect(tx * T - cx + 4 + k * 14, ty * T - cy + 8 + hash(tx, ty, 51) * 16, 10, 2);
  }
  function boulder(ctx, tx, ty) {
    const x = tx * T + 16, y = ty * T + 18, k = hash(tx, ty, 20);
    ellipse(ctx, x, y + 9, 14, 5, 'rgba(0,0,0,0.35)');
    ellipse(ctx, x, y, 14 - k * 2, 12, '#62564d');
    ellipse(ctx, x - 3, y - 4, 9, 6, '#776a60');
    ellipse(ctx, x - 6, y - 6, 3, 2, '#8c7f74');
    ctx.strokeStyle = '#4a3f38'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 2, y - 2); ctx.lineTo(x + 6, y + 5); ctx.stroke();
  }
  function mushroom(ctx, tx, ty) {
    const bx = tx * T, by = ty * T;
    const spots = [[10, 22, 7], [22, 26, 5], [20, 14, 5]];
    for (const [sx, sy, r] of spots) {
      const k = hash(tx, ty, sx + sy);
      const x = bx + sx + (k - 0.5) * 6, y = by + sy;
      ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x - 1.5, y - r * 0.2, 3, r * 1.1);
      ctx.fillStyle = '#2fb7a8'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r, r * 0.65, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#9ff7ea'; ctx.fillRect(x - r * 0.4, y - r * 0.55, 2, 2); ctx.fillRect(x + r * 0.3, y - r * 0.45, 2, 2);
    }
  }
  function note(ctx, tx, ty) {
    const x = tx * T, y = ty * T;
    ellipse(ctx, x + 16, y + 28, 13, 4, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = '#7a5530'; ctx.fillRect(x + 4, y + 12, 24, 16);
    ctx.fillStyle = '#5e3f22'; ctx.fillRect(x + 4, y + 19, 24, 2); ctx.fillRect(x + 4, y + 12, 2, 16); ctx.fillRect(x + 26, y + 12, 2, 16);
    ctx.fillStyle = '#b08850'; ctx.fillRect(x + 7, y + 6, 18, 12);
    ctx.fillStyle = '#efe6d0'; ctx.fillRect(x + 9, y + 8, 14, 9);
    ctx.fillStyle = '#8a8070'; ctx.fillRect(x + 11, y + 10, 10, 1); ctx.fillRect(x + 11, y + 13, 8, 1);
    ctx.fillStyle = '#c0c0c0'; ctx.fillRect(x + 13, y + 5, 6, 3);
  }
  function rubble(ctx, x, y) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = 20 + (i * 37) % 30;
      ellipse(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, 5 + (i % 3) * 2, 4, i % 2 ? '#6e5f52' : '#5a4d43');
    }
    ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 30, y + 10); ctx.lineTo(x - 6, y + 22); ctx.stroke();   // broken plank
    ctx.beginPath(); ctx.moveTo(x + 24, y - 16); ctx.lineTo(x + 34, y + 6); ctx.stroke();
  }

  // a big stone door covering the tiles of one door
  function door(ctx, d, t, cx = 0, cy = 0, open = false) {
    const look = FC.DOOR_LOOK[d.ch];
    let x = d.x * T - cx, y = d.y * T - cy, w = d.w * T, h = d.h * T;
    if (d.horizontal && d.facing === 'down') { y -= T; h += T; }       // stands taller against the back wall
    ctx.fillStyle = '#2a2420'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#6d655e'; rr(ctx, x + 2, y + 2, w - 4, h - 4, 4); ctx.fill();
    ctx.fillStyle = '#57504a'; rr(ctx, x + 7, y + 7, w - 14, h - 14, 3); ctx.fill();
    ctx.strokeStyle = '#3f3934'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + 8); ctx.lineTo(x + w * 0.28, y + h * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w - 9, y + h * 0.6); ctx.lineTo(x + w * 0.75, y + h - 9); ctx.stroke();
    const mx = x + w / 2, my = y + h / 2, r = Math.min(w, h) * 0.28;
    if (d.ch === 'F') {
      // four empty key slots
      const k = [1, 2, 3, 4];
      const step = d.horizontal ? w / 5 : h / 5;
      k.forEach((n, i) => {
        const sx = d.horizontal ? x + step * (i + 1) : mx, sy = d.horizontal ? my : y + step * (i + 1);
        ctx.fillStyle = '#2a2420'; shape(ctx, FC.DOOR_LOOK[n].shape, sx, sy, 9); ctx.fill();
        ctx.strokeStyle = FC.DOOR_LOOK[n].color; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 2 + i); ctx.lineWidth = 2;
        shape(ctx, FC.DOOR_LOOK[n].shape, sx, sy, 9); ctx.stroke(); ctx.globalAlpha = 1;
      });
    } else {
      ctx.fillStyle = '#3a3430'; shape(ctx, look.shape, mx, my, r + 3); ctx.fill();
      ctx.fillStyle = look.color; ctx.globalAlpha = 0.65 + 0.3 * Math.sin(t * 2.2 + d.ch * 1.7);
      shape(ctx, look.shape, mx, my, r); ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  return { hash, text, wrap, rr, ellipse, heart, shape, gem, pickaxe, chest, cracks, torch, snack, person, bat, batEyes, slime,
    floor, wall, crystal, water, waterShine, boulder, mushroom, note, rubble, door };
})();
