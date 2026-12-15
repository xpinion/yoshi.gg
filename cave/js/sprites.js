// Pixel-art people. Each sprite is 14 x 20 pixels, built from a head (10 rows),
// a body (6 rows) and legs (4 rows, with walking frames). Rows shorter than 14 are centred.
// Letters are colours (see PALETTES); '.' is see-through.
//   o outline  s skin  S skin shadow  h hair  H hair shine  c hoodie  C hoodie shadow
//   p pants  P pants shadow  f shoes  e eyes  w hoodie strings  m mouth  M open mouth  b blush
//   q backpack (or hoodie)  Q backpack shadow  k accent (scrunchie, star patch, cap)  K accent shadow
FC.Sprites = (() => {
  const W = 14, H = 20;
  const PALETTES = {
    violet: { o: '#1c1224', s: '#f3c8a2', S: '#d39b76', h: '#a8452a', H: '#d86a3e', c: '#9a5fd6', C: '#6d3fa3', p: '#3a3046', P: '#272030',
      f: '#ff8fb1', e: '#1c1224', w: '#f4ecff', m: '#b4505a', M: '#5a1f2a', b: '#f08a8a', q: '#9a5fd6', Q: '#6d3fa3', k: '#ffd04a', K: '#d4a020' },
    otis: { o: '#140f1c', s: '#c98a5e', S: '#a36a42', h: '#2a1a10', H: '#5a3a22', c: '#3b6fd1', C: '#2a4f99', p: '#2c3550', P: '#1d2338',
      f: '#eeeeee', e: '#140f1c', w: '#e8f0ff', m: '#7a3b2e', M: '#4a1a14', b: '#d9826a', q: '#e07b2a', Q: '#a8561a', k: '#e07b2a', K: '#a8561a' },
    jack: { o: '#120e14', s: '#8a5a3c', S: '#6a4228', h: '#151515', H: '#333333', c: '#3f9e5a', C: '#2b7040', p: '#353535', P: '#222222',
      f: '#f2f2f2', e: '#120e14', w: '#e8ffe8', m: '#4a2418', M: '#2a0e08', b: '#a05a44', q: '#3f9e5a', Q: '#2b7040', k: '#d23a3a', K: '#9a2020' },
  };

  const HEADS = {
    otis: {
      down: ['oooooooo', 'ohhhHHhhho', 'ohHhhhhhho', 'ohshhshhso', 'osssssssso', 'osesssseso', 'osesssseso', 'obssmmssbo', 'oSssssSo', 'occsscco'],
      up: ['oooooooo', 'ohhhhhhhho', 'ohhHHhhhho', 'ohHhhhhhho', 'ohhhhhhhho', 'ohhhhhhhho', 'ohhhhhhhho', 'oShhhhhhSo', 'oShhhhSo', 'occcccco'],
      right: ['....ooooooo', '...ohhhhhhho', '..ohhHHhhhhho', '..ohhhhhhhhso', '..ohhhhhsssso', '..ohhhSssseso', '..ohhSsssssso', '..ohhssssbmso', '...ohSssssso', '....occsso'],
    },
    violet: {
      down: ['oooooooo', 'ohhhhHHhho', 'ohhHhhhhhhho', 'ohhhhhhshhho', 'ohhsssssshho', 'ohsessssesho', 'ohsessssesho', 'ohbssmmssbho', 'ohhSssssShho', 'ohoccssccoho'],
      up: ['oooooooo', 'ohhhhHHhho', 'ohhHhhhhhhho', 'ohhhhhhhhhho', 'ohhhhkkhhhho', 'ohhhhHhhhhho', 'ohhhhhhhhhho', 'oohhhhhhhhoo', 'oShhhhSo', 'ochhhhco'],
      right: ['....ooooooo', '...ohhhhhhho', '..ohhHHhhhhho', '.okohhhhhhhso', 'ohhohhhhhssso', 'ohhhhhSssseso', 'ohHhhSsssssso', '.ohhhhssssbmso', '..ohhhSssssso', '...ohoccsso'],
    },
  };
  HEADS.jack = HEADS.otis;

  const BODY = {
    down: ['oqccccccccqo', 'occccwccwcccco', 'oCccccccccccCo', 'oCccCCCCCCccCo', 'osccccccccccso', 'oCCCCCCCCCCo'],
    up: ['oqccCCCCccqo', 'occqqqqqqqqcco', 'oCcqQqqqqQqcCo', 'oCcqqqqqqqqcCo', 'oscQQQQQQQQcso', 'oCCCCCCCCCCo'],
    right: ['...oqccccco', '..oqqcccccco', '..oqqccCCcco', '..oQqccCCcco', '...occcsscco', '....oCCCCCo'],
  };
  const LEGS = {
    front: {
      stand: ['opppoopppo', 'oPppooppPo', 'offfoofffo', '.ooo..ooo.'],
      a: ['opppoopppo', 'opppoofffo', 'offfo.ooo.', '.ooo......'],
      b: ['opppoopppo', 'offfoopppo', '.ooo.offfo', '......ooo.'],
    },
    right: {
      stand: ['....opppo', '....oPppo', '....offffo', '....oooooo'],
      a: ['...opppppo', '..oppo.oppo', '.offfo.offfo', '.oooo..oooo'],
      b: ['....opppo', '....oPppo', '....offffo', '....oooooo'],
    },
  };

  function rows(list, centre) {
    return list.map((r) => {
      if (r.length > W) throw new Error('sprite row too wide: ' + r);
      if (!centre) return r.padEnd(W, '.');
      const left = Math.floor((W - r.length) / 2);
      return ('.'.repeat(left) + r).padEnd(W, '.');
    });
  }

  function grid(who, dir, frame, mouth) {
    const side = dir === 'right';
    const head = rows(HEADS[who][dir], !side), body = rows(BODY[dir], !side);
    const legs = rows(LEGS[side ? 'right' : 'front'][frame], !side);
    const g = [...head, ...body, ...legs].map((r) => r.split(''));
    const set = (x, y, ch) => { if (g[y] && x >= 0 && x < W) g[y][x] = ch; };
    if (who === 'violet') {
      if (dir === 'down') { set(9, 12, 'k'); set(10, 12, 'k'); set(9, 13, 'K'); }            // star patch
      if (dir === 'up') { set(6, 10, 'h'); set(7, 10, 'h'); set(6, 11, 'h'); set(7, 11, 'H'); set(6, 12, 'o'); set(7, 12, 'o'); }  // ponytail
      if (dir === 'down') { set(11, 3, 'k'); set(11, 4, 'K'); }                              // scrunchie peeking out
    }
    if (who === 'jack') {   // red cap
      for (let y = 0; y < 3; y++) for (let x = 0; x < W; x++) if ('hH'.includes(g[y][x])) g[y][x] = y === 0 ? 'K' : 'k';
      if (dir === 'down') for (let x = 3; x <= 10; x++) set(x, 3, x === 3 || x === 10 ? 'o' : 'K');
      if (dir === 'right') { set(10, 3, 'K'); set(11, 3, 'K'); set(12, 3, 'o'); }
    }
    if (mouth === 'open' && dir === 'down') { set(6, 7, 'M'); set(7, 7, 'M'); set(6, 8, 'M'); set(7, 8, 'M'); }
    return g;
  }

  const cache = {};
  function get(who, dir, frame = 'stand', mouth = null) {
    if (!PALETTES[who]) who = 'otis';
    const key = `${who}/${dir}/${frame}/${mouth}`;
    if (cache[key]) return cache[key];
    const g = grid(who, dir, frame, mouth), pal = PALETTES[who];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    g.forEach((row, y) => row.forEach((ch, i) => { if (ch !== '.' && pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, y, 1, 1); } }));
    return (cache[key] = c);
  }

  return { get, grid, W, H, PALETTES, HEADS };
})();
