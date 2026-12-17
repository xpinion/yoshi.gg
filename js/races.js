// races.js - Spotlight Races: any Spotlight list's all-time top 10/25 replayed month by month since January 2006,
// drawn on a canvas so it can be saved as a video. Month snapshots come from races/ (built by
// apps-script/tools/races.js); the live lists.json is the final frame, so a race always ends where Spotlight is today.

const RACE_W = 1280;
// 16:9 for the top 10 and 25; the top 50 needs a taller frame to stay readable
const raceHeight = top => top > 25 ? 1440 : 720;
const RACE_HOLD = 2.5; // seconds the final standings stay up at the end
// Categorical slots (light / dark), handed out in the order bars first appear; every bar is also named
const RACE_COLORS = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
};
const RACE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const race = {
  index: null, list: null, cache: new Map(),
  top: 10, duration: 60, t: 0, playing: false, lastTs: 0, recording: null
};

function initRacesPage() {
  const container = document.getElementById('races-page-container');
  if (!container) return;
  fetch('races/index.json', { cache: 'no-cache' }).then(r => r.json()).then(index => {
    race.index = index;
    // The lists Spotlight has today, in its order (some "Top Games by X" lists only existed for a while)
    const live = ((rawData.metrics || {}).top25Lists || []).map(l => l.titleLeft);
    const lists = live.length ? live.map(t => index.lists.find(l => l.title === t)).filter(Boolean) : index.lists;
    race.lists = lists;
    const byCat = new Map();
    lists.forEach((l, i) => { if (!byCat.has(l.category)) byCat.set(l.category, []); byCat.get(l.category).push(i); });
    const options = [...byCat.entries()].map(([cat, ids]) =>
      `<optgroup label="${escapeHTML(cat)}">${ids.map(i => `<option value="${i}">${escapeHTML(lists[i].title)}</option>`).join('')}</optgroup>`).join('');

    container.innerHTML = `
      <div class="race-controls">
        <select id="race-list" aria-label="Spotlight list">${options}</select>
        <div class="race-seg" role="group" aria-label="Bars">
          <button type="button" data-top="10" class="active">Top 10</button><button type="button" data-top="25">Top 25</button><button type="button" data-top="50">Top 50</button>
        </div>
        <div class="race-seg" role="group" aria-label="Length">
          <button type="button" data-dur="30">30s</button><button type="button" data-dur="60" class="active">60s</button><button type="button" data-dur="90">90s</button>
        </div>
      </div>
      <canvas id="race-canvas" width="${RACE_W}" height="${raceHeight(10)}"></canvas>
      <div class="race-transport">
        <button type="button" id="race-play" class="race-play" aria-label="Play">▶</button>
        <input type="range" id="race-scrub" min="0" max="1000" value="0" aria-label="Month">
        <button type="button" id="race-save" class="share-btn share-primary">Save video</button>
      </div>
      <div id="race-out" class="race-out"></div>
      <p class="race-note">Each month shows the list as it stood at that month's end, built from the log the same way Spotlight is. Built ${escapeHTML(index.built)}; the top 25 of the last frame is Spotlight today. Some lists have fewer than 25 or 50 entries in all.</p>`;

    const select = document.getElementById('race-list');
    const fromUrl = new URLSearchParams(location.search).get('list');
    const pick = fromUrl !== null ? lists.findIndex(l => l.title === fromUrl || l.file === `${fromUrl}.json`) : 0;
    select.value = String(Math.max(0, pick));
    select.addEventListener('change', () => loadRace(+select.value));
    container.querySelectorAll('[data-top]').forEach(b => b.addEventListener('click', () => {
      race.top = +b.dataset.top; segActive(b); drawRace();
    }));
    container.querySelectorAll('[data-dur]').forEach(b => b.addEventListener('click', () => {
      race.duration = +b.dataset.dur; segActive(b);
    }));
    document.getElementById('race-play').addEventListener('click', () => race.playing ? pauseRace() : playRace());
    document.getElementById('race-scrub').addEventListener('input', e => {
      pauseRace(); race.t = e.target.value / 1000 * (race.list.frames.length - 1); drawRace();
    });
    document.getElementById('race-save').addEventListener('click', saveRaceVideo);
    window.addEventListener('theme-change', drawRace);
    new MutationObserver(drawRace).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => loadRace(+select.value));
  }).catch(() => { container.innerHTML = '<div class="loading-text">Race data is not available yet.</div>'; });
}

function segActive(button) {
  button.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === button));
}

function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${RACE_MONTHS[m - 1]} ${y}`;
}

// Loads one list and works out, for every bar and month, its rank and its value
async function loadRace(i) {
  pauseRace();
  const meta = race.lists[i];
  let data = race.cache.get(meta.file);
  if (!data) {
    data = await fetch(`races/${meta.file}`, { cache: 'no-cache' }).then(r => r.json());
    race.cache.set(meta.file, data);
  }
  // Stored bars are [item, value, context or 0 when unchanged]; here frames hold [item, value] pairs and
  // contexts[f] each bar's context that month
  const items = data.items.map(it => it.slice());
  const lastCtx = items.map(it => it[1]);
  const frames = [], contexts = [];
  data.frames.forEach(fr => {
    const pairs = [], ctx = {};
    for (let p = 0; p < fr.length; p += 3) {
      if (fr[p + 2] !== 0) lastCtx[fr[p]] = fr[p + 2];
      pairs.push(fr[p], fr[p + 1]);
      ctx[fr[p]] = lastCtx[fr[p]];
    }
    frames.push(pairs); contexts.push(ctx);
  });
  const months = [];
  let [y, m] = data.start.split('-').map(Number);
  for (let k = 0; k < frames.length; k++) { months.push(`${y}-${String(m).padStart(2, '0')}`); m === 12 ? (y++, m = 1) : m++; }

  // Spotlight today is the last frame, labelled with the latest entry's month
  const liveList = ((rawData.metrics || {}).top25Lists || []).find(l => l.titleLeft === data.title);
  if (liveList) {
    const keyOf = new Map(items.map((it, n) => [`${it[0]}|${it[2]}`, n]));
    const frame = [], ctx = {};
    for (const row of liveList.allTime || []) {
      if (row[7] === true || !row[1]) continue;
      const v = raceNumber(row[3]);
      if (v === null) continue;
      const key = `${row[1]}|${row[4] || ''}`;
      if (!keyOf.has(key)) { keyOf.set(key, items.length); items.push([String(row[1]), String(row[2] || ''), String(row[4] || '')]); }
      frame.push(keyOf.get(key), v);
      ctx[keyOf.get(key)] = String(row[2] || '');
    }
    const liveMonth = String(rawData.latestEntryDate || '').slice(0, 7);
    if (frame.length) {
      // Spotlight stops at 25: places below come from the latest snapshot, leaving out bars already in today's 25
      const last = frames.length - 1, inLive = new Set(frame.filter((x, p) => p % 2 === 0));
      for (let p = 0; last >= 0 && p < frames[last].length && frame.length < 100; p += 2) {
        const it = frames[last][p];
        if (inLive.has(it)) continue;
        frame.push(it, frames[last][p + 1]);
        ctx[it] = contexts[last][it];
      }
      if (liveMonth && months.length && liveMonth === months[months.length - 1]) { frames[last] = frame; contexts[last] = ctx; }
      else { frames.push(frame); contexts.push(ctx); months.push(liveMonth || nextMonth(months[months.length - 1])); }
    }
  }

  // rank[f][item] (index from 0; 99 = not in the list) and value[f][item], a value held from its last showing
  const n = items.length, F = frames.length, OUT = 99;
  const rank = frames.map(() => new Array(n).fill(OUT));
  const value = frames.map(() => new Array(n).fill(null));
  frames.forEach((fr, f) => { for (let p = 0; p < fr.length; p += 2) { rank[f][fr[p]] = p / 2; value[f][fr[p]] = fr[p + 1]; } });
  for (let it = 0; it < n; it++) {
    let last = null;
    for (let f = 0; f < F; f++) { if (value[f][it] === null) value[f][it] = last; else last = value[f][it]; }
    let next = null;
    for (let f = F - 1; f >= 0; f--) { if (value[f][it] === null) value[f][it] = next; else next = value[f][it]; }
  }
  // A bar keeps one colour for the whole race. It gets it when it first makes the list: the slot least used by
  // the bars around it then, so neighbours rarely match
  const colorSlot = new Array(n).fill(-1);
  frames.forEach(fr => {
    for (let p = 0; p < fr.length; p += 2) {
      const it = fr[p];
      if (colorSlot[it] >= 0) continue;
      const near = new Array(8).fill(0);
      for (let q = Math.max(0, p - 8); q < Math.min(fr.length, p + 10); q += 2) {
        const c = colorSlot[fr[q]];
        if (c >= 0) near[c] += q === p - 2 || q === p + 2 ? 10 : 1; // the bars right above and below count most
      }
      colorSlot[it] = near.indexOf(Math.min(...near));
    }
  });

  race.list = { title: data.title, category: meta.category, unit: data.unit, items, months, frames, contexts, rank, value, colorSlot, ascending: isAscending(frames) };
  race.t = 0;
  drawRace();
  history.replaceState(null, '', `?list=${encodeURIComponent(meta.file.replace('.json', ''))}`);
}

function nextMonth(ym) {
  let [y, m] = ym.split('-').map(Number);
  m === 12 ? (y++, m = 1) : m++;
  return `${y}-${String(m).padStart(2, '0')}`;
}

// Lists where #1 has the smallest value (Fastest Completions)
function isAscending(frames) {
  const f = frames[frames.length - 1];
  return f.length >= 4 && f[1] < f[f.length - 1];
}

function raceNumber(v) {
  const s = String(v);
  const t = s.match(/^(\d+):(\d\d)$/);
  if (t) return +t[1] + t[2] / 60;
  const n = parseFloat(s.replace(/,/g, ''));
  return isNaN(n) ? null : n;
}

function raceValueText(v, unit) {
  if (/Time|Lead/.test(unit)) {
    const mins = Math.round(v * 60);
    return `${Math.floor(mins / 60).toLocaleString('en-US')}:${String(mins % 60).padStart(2, '0')}`;
  }
  if (/%/.test(unit)) return `${v.toFixed(1)}%`;
  return Math.round(v).toLocaleString('en-US');
}

const smooth = x => x * x * (3 - 2 * x);

function drawRace() {
  const L = race.list;
  const canvas = document.getElementById('race-canvas');
  if (!L || !canvas) return;
  const RACE_H = raceHeight(race.top);
  if (canvas.height !== RACE_H) canvas.height = RACE_H;
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(document.body);
  const dark = document.body.classList.contains('dark-theme');
  const ink = css.getPropertyValue('--text-header').trim() || (dark ? '#fff' : '#111');
  const muted = css.getPropertyValue('--text-muted').trim() || '#888';
  const surface = css.getPropertyValue('--card-bg').trim() || (dark ? '#1e1e1e' : '#fff');
  const grid = css.getPropertyValue('--border-light').trim() || '#eee';
  const colors = RACE_COLORS[dark ? 'dark' : 'light'];

  const F = L.months.length;
  const t = Math.min(Math.max(race.t, 0), F - 1);
  const f0 = Math.floor(t), f1 = Math.min(f0 + 1, F - 1), a = t - f0, s = smooth(a);
  const K = race.top;

  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, RACE_W, RACE_H);

  // Title and subtitle
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.font = '900 34px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, L.title, RACE_W - 48 - 360), 48, 62);
  ctx.fillStyle = muted;
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText(`${L.category} · ${L.unit} · all-time top ${K}`, 48, 92);

  // Bars
  const top = 132, bottom = RACE_H - 56, labelW = 330, left = 48 + labelW + 12, right = RACE_W - 200;
  const slot = (bottom - top) / K, barH = Math.max(8, slot - (K > 12 ? 4 : 10));
  const shown = [];
  for (let it = 0; it < L.items.length; it++) {
    const r0 = L.rank[f0][it], r1 = L.rank[f1][it];
    if (r0 >= K && r1 >= K) continue;
    const r = Math.min(r0, K) + (Math.min(r1, K) - Math.min(r0, K)) * s;
    const v0 = L.value[f0][it], v1 = L.value[f1][it];
    const v = v0 === null ? v1 : v1 === null ? v0 : v0 + (v1 - v0) * a;
    if (v === null) continue;
    shown.push({ it, r, v });
  }
  const frameMax = f => { let mx = 0; for (let p = 0; p < L.frames[f].length && p < K * 2; p += 2) mx = Math.max(mx, L.frames[f][p + 1]); return mx; };
  const maxV = Math.max(1e-9, frameMax(f0) + (frameMax(f1) - frameMax(f0)) * a);

  // Recessive gridlines at round values
  const step = niceStep(maxV / 4);
  ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.fillStyle = muted; ctx.font = '400 13px Inter, sans-serif'; ctx.textAlign = 'center';
  for (let g = step; g <= maxV * 1.001; g += step) {
    const x = left + (g / maxV) * (right - left);
    ctx.beginPath(); ctx.moveTo(x, top - 6); ctx.lineTo(x, bottom); ctx.stroke();
    ctx.fillText(raceValueText(g, L.unit), x, top - 12);
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(0, top - 2, RACE_W, bottom - top + 4); ctx.clip();
  shown.sort((p, q) => q.r - p.r); // lower bars first, so a bar passing upward is drawn on top
  for (const { it, r, v } of shown) {
    const y = top + r * slot + (slot - barH) / 2;
    const w = Math.max(4, (v / maxV) * (right - left));
    const fade = r > K - 1 ? Math.max(0, K - r) : 1;
    ctx.globalAlpha = fade;
    ctx.fillStyle = colors[L.colorSlot[it]];
    roundRight(ctx, left, y, w, barH, Math.min(4, barH / 2));
    ctx.fill();
    const name = L.items[it][0];
    const context = L.contexts[a < 0.5 ? f0 : f1][it] || L.contexts[f0][it] || L.contexts[f1][it] || '';
    const mid = y + barH / 2;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink; ctx.textAlign = 'right';
    ctx.font = `${K > 12 ? '600 14px' : '800 18px'} Inter, sans-serif`;
    ctx.fillText(fitText(ctx, name, labelW), left - 12, mid);
    ctx.textAlign = 'left';
    ctx.font = `${K > 12 ? '700 14px' : '800 18px'} Inter, sans-serif`;
    const vt = raceValueText(v, L.unit);
    ctx.fillText(vt, left + w + 10, mid);
    if (context && K <= 12) {
      const vw = ctx.measureText(vt).width;
      ctx.fillStyle = muted; ctx.font = '600 14px Inter, sans-serif';
      ctx.fillText(fitText(ctx, context, Math.max(0, RACE_W - (left + w + 24 + vw) - 24)), left + w + 22 + vw, mid);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';

  // The month, large, top right; the site bottom right
  const month = L.months[a < 0.5 ? f0 : f1];
  ctx.textAlign = 'right';
  ctx.fillStyle = ink;
  ctx.font = '900 56px Inter, sans-serif';
  ctx.fillText(monthLabel(month), RACE_W - 48, 80);
  ctx.fillStyle = muted; ctx.font = '600 15px Inter, sans-serif';
  ctx.fillText('yoshi.gg', RACE_W - 48, RACE_H - 22);
  // Progress through the log
  ctx.fillStyle = grid;
  ctx.fillRect(48, RACE_H - 30, RACE_W - 260, 4);
  ctx.fillStyle = colors[0];
  ctx.fillRect(48, RACE_H - 30, (RACE_W - 260) * (F > 1 ? t / (F - 1) : 1), 4);
  ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText(monthLabel(L.months[0]), 48, RACE_H - 38);

  const scrub = document.getElementById('race-scrub');
  if (scrub && document.activeElement !== scrub) scrub.value = F > 1 ? Math.round(t / (F - 1) * 1000) : 1000;
}

function niceStep(x) {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p;
}

function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}

// A bar anchored at the left, rounded at its data end
function roundRight(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x, y + h); ctx.closePath();
}

// Months per second, so the whole log takes race.duration seconds
function raceSpeed() { return (race.list.months.length - 1) / race.duration; }

function playRace(onEnd) {
  if (!race.list) return;
  if (race.t >= race.list.months.length - 1) race.t = 0;
  race.playing = true;
  race.lastTs = 0;
  race.holdLeft = RACE_HOLD;
  document.getElementById('race-play').textContent = '❚❚';
  const tick = ts => {
    if (!race.playing) return;
    const dt = race.lastTs ? Math.min(0.1, (ts - race.lastTs) / 1000) : 0;
    race.lastTs = ts;
    const end = race.list.months.length - 1;
    if (race.t < end) race.t = Math.min(end, race.t + dt * raceSpeed());
    else if ((race.holdLeft -= dt) <= 0) { pauseRace(); drawRace(); if (onEnd) onEnd(); return; }
    drawRace();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function pauseRace() {
  race.playing = false;
  const b = document.getElementById('race-play');
  if (b) b.textContent = '▶';
}

// Records the race from the start, in real time, as MP4 where the browser can (else WebM). Sized for Discord's 10 MB limit.
function saveRaceVideo() {
  const button = document.getElementById('race-save');
  const out = document.getElementById('race-out');
  if (race.recording) return;
  const canvas = document.getElementById('race-canvas');
  const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!canvas.captureStream || !type) { out.textContent = 'This browser cannot record video.'; return; }
  const seconds = race.duration + RACE_HOLD;
  const bits = Math.min(2500000, Math.floor(8.5 * 8 * 1024 * 1024 / seconds));
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bits });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    race.recording = null;
    button.disabled = false; button.textContent = 'Save video';
    document.querySelectorAll('.race-controls select, .race-controls button, #race-play, #race-scrub').forEach(el => { el.disabled = false; });
    const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    const name = `${race.list.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}-race.${ext}`;
    const file = new File([blob], name, { type: blob.type });
    const url = URL.createObjectURL(blob);
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    out.innerHTML = `
      <span class="race-out-size">${escapeHTML(name)} · ${(blob.size / 1048576).toFixed(1)} MB</span>
      <a class="share-btn share-primary" href="${url}" download="${escapeHTML(name)}">Download</a>
      ${canShare ? '<button type="button" class="share-btn" id="race-share">Share…</button>' : ''}`;
    const shareBtn = document.getElementById('race-share');
    if (shareBtn) shareBtn.addEventListener('click', async () => {
      try { await navigator.share({ files: [file], title: race.list.title }); } catch (error) { /* closed without sharing */ }
    });
  };
  race.recording = rec;
  button.disabled = true;
  document.querySelectorAll('.race-controls select, .race-controls button, #race-play, #race-scrub').forEach(el => { el.disabled = true; });
  out.textContent = `Recording… keep this tab open and in view (${Math.round(seconds)}s).`;
  pauseRace();
  race.t = 0;
  drawRace();
  rec.start(1000);
  setTimeout(() => playRace(() => {
    button.textContent = 'Saving…';
    setTimeout(() => rec.stop(), 300);
  }), 400);
  button.textContent = 'Recording…';
}
