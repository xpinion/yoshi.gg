// Enzo's Games account: one name + 4-digit PIN for every game on yoshi.gg, with saves kept online.
// The SAME file is copied into every game (Phiola's Mission, The Forgotten Cave, Blocks VS Humans) and the
// yoshi.gg/enzo page. All of them share one website, so signing in on one signs you in on all of them.
//
// How saves work: each game tells init() which localStorage keys hold its saves. While you're signed in,
// changes to those keys are copied to your account. Switching to another account parks the current saves
// (on this computer and online) and brings in the other person's, so people can take turns.
// Server: the leaderboard web app (Pholias_Mission/tools/leaderboard/Code.gs), types login / loadsaves / putsaves.
(function () {
  if (window.EnzoAccount) return;
  const API = (() => { try { return new URLSearchParams(location.search).get('api') || localStorage.getItem('enzo-api'); } catch (e) { return null; } })()
    || 'https://script.google.com/macros/s/AKfycbynZ54LPag1sy5rGyoq9xzWVc3TctCMzneW0N_Ekb7VrS4YW_CYVDnFoI2zAwCxrSQk/exec';
  const ACCOUNT = 'enzo-account';
  const canon = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/0/g, 'o').replace(/1/g, 'l');
  const hash = (s) => { if (s == null) return ''; let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return 'h' + x.toString(36) + '.' + s.length; };
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* full / private */ } },
    json(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  };
  const slow = (p) => Promise.race([p, new Promise((r, no) => setTimeout(() => no(new Error('slow')), 15000))]);
  // text/plain keeps the browser from sending a CORS preflight, which Apps Script can't answer
  const post = (body) => slow(fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }).then((r) => r.json()));
  const get = (q) => slow(fetch(API + '?' + q).then((r) => r.json()));

  let opts = { game: null, keys: [], title: '', reload: true, chip: true };
  let current = ls.json(ACCOUNT);             // {name, key} or null
  let lastUpload = 0, status = '', busy = false;

  // ---------- which saves belong to whom ----------
  const metaKey = () => 'enzo-saves-' + opts.game;
  const stashKey = (who) => `enzo-stash-${opts.game}-${canon(who)}`;
  const meta = () => ls.json(metaKey()) || { owner: null, keys: {} };   // keys[k] = {h: hash when last synced, t: cloud time}
  const setMeta = (m) => ls.set(metaKey(), JSON.stringify(m));
  const live = () => { const o = {}; for (const k of opts.keys) o[k] = ls.get(k); return o; };
  const changed = (m) => opts.keys.filter((k) => hash(ls.get(k)) !== ((m.keys[k] && m.keys[k].h) || ''));

  function upload(m, list, beacon) {
    if (!current || !list.length) return Promise.resolve();
    const items = list.map((k) => ({ k, v: ls.get(k) }));
    const body = { type: 'putsaves', name: current.name, key: current.key, game: opts.game, items };
    if (beacon && navigator.sendBeacon) { navigator.sendBeacon(API, new Blob([JSON.stringify(body)], { type: 'text/plain' })); return Promise.resolve(); }
    lastUpload = Date.now();
    return post(body).then((d) => {
      if (d.error === 'key') { signedOutByServer(); return; }
      if (!d.ok) throw new Error(d.error);
      const m2 = meta();
      for (const it of items) m2.keys[it.k] = { h: hash(it.v), t: d.t };
      setMeta(m2);
      say('Saved online ✓');
    }).catch(() => say("Couldn't reach the internet: saves stay on this computer for now"));
  }

  // Compare this computer's saves with the account's, key by key. Newer side wins; both changed = ask.
  async function sync() {
    if (!current || !opts.game) return;
    let d;
    try { d = await post({ type: 'loadsaves', name: current.name, key: current.key, game: opts.game }); }
    catch (e) { say("Couldn't reach the internet: playing with this computer's saves"); return; }
    if (d.error === 'key') { signedOutByServer(); return; }
    if (!d.ok) return;
    const m = meta(), cloud = {};
    for (const it of d.items) cloud[it.k] = it;
    const up = [], conflicts = [];
    let applied = false;
    for (const k of opts.keys) {
      const L = ls.get(k), mk = m.keys[k] || {}, C = cloud[k];
      const localChanged = hash(L) !== (mk.h || '') && !(L == null && !mk.h);
      const cloudChanged = C ? C.t > (mk.t || 0) : false;
      if (cloudChanged && !localChanged) { ls.set(k, C.v); m.keys[k] = { h: hash(C.v), t: C.t }; applied = true; }
      else if (localChanged && !cloudChanged) up.push(k);
      else if (localChanged && cloudChanged) {
        if (L === C.v || (L == null && C.v == null)) m.keys[k] = { h: hash(L), t: C.t };
        else conflicts.push(k);
      }
    }
    setMeta(m);
    if (conflicts.length) {
      const newest = Math.max(...conflicts.map((k) => cloud[k].t));
      const useCloud = await ask(
        `Your account already has ${opts.title || 'this game'} progress (saved ${when(newest)}), and this computer has different progress.`,
        'Use my account\u2019s progress', 'Keep this computer\u2019s progress');
      const m2 = meta();
      for (const k of conflicts) {
        if (useCloud) { ls.set(k, cloud[k].v); m2.keys[k] = { h: hash(cloud[k].v), t: cloud[k].t }; applied = true; }
        else { m2.keys[k] = { h: '', t: cloud[k].t }; up.push(k); }   // h '' = counts as changed, so it gets uploaded
      }
      setMeta(m2);
    }
    if (up.length) await upload(meta(), up);
    else say('Saves up to date ✓');
    if (applied) { if (opts.reload) location.reload(); else if (opts.onLoaded) opts.onLoaded(); }
  }

  // Switch which account this computer is playing as (also used for the first sign-in).
  async function setAccount(name, key) {
    const m = meta();
    if (opts.game && m.owner && canon(m.owner) !== canon(name)) {
      // park the current person's saves (online too, if anything changed) and bring in the new person's
      const list = changed(m);
      if (current && canon(current.name) === canon(m.owner) && list.length) await upload(m, list);
      const m1 = meta();
      ls.set(stashKey(m.owner), JSON.stringify({ items: live(), keys: m1.keys }));
      for (const k of opts.keys) ls.set(k, null);
      const st = ls.json(stashKey(name));
      const m2 = { owner: name, keys: {} };
      if (st) { for (const k of opts.keys) ls.set(k, st.items[k] ?? null); m2.keys = st.keys || {}; ls.set(stashKey(name), null); }
      setMeta(m2);
    } else if (opts.game) { m.owner = name; setMeta(m); }   // saves nobody owned yet become this account's
    current = { name, key };
    ls.set(ACCOUNT, JSON.stringify(current));
    renderChip();
    await sync();
    // the game has to show the new person's saves: reload it (or tell it, for games that read saves live)
    if (opts.game) { if (opts.reload) location.reload(); else if (opts.onLoaded) opts.onLoaded(); }
  }

  async function signOut() {
    const m = meta();
    if (opts.game && current) {
      const list = changed(m);
      if (list.length) await upload(m, list);
      ls.set(stashKey(current.name), JSON.stringify({ items: live(), keys: meta().keys }));
      for (const k of opts.keys) ls.set(k, null);
      setMeta({ owner: null, keys: {} });
    }
    current = null; ls.set(ACCOUNT, null); renderChip();
    if (opts.game && opts.reload) location.reload(); else if (opts.onLoaded) opts.onLoaded();
  }
  function signedOutByServer() { current = null; ls.set(ACCOUNT, null); renderChip(); say('Please sign in again'); }

  // A sign-in made somewhere else (another tab or game) shows up here too.
  addEventListener('storage', (e) => { if (e.key === ACCOUNT) { current = ls.json(ACCOUNT); renderChip(); } });

  // keep the account's copy up to date while playing
  setInterval(() => {
    if (!current || !opts.game || busy) return;
    const m = meta();
    if (m.owner && canon(m.owner) !== canon(current.name)) return;
    const list = changed(m);
    if (list.length && Date.now() - lastUpload > 45000) upload(m, list);
  }, 15000);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !current || !opts.game) return;
    const m = meta(), list = changed(m);
    if (list.length && (!m.owner || canon(m.owner) === canon(current.name))) upload(m, list, true);
  });

  // ---------- the sign-in box (HTML, works with mouse, keyboard, TV remote and controller) ----------
  const css = `
  #enzo-chip{position:fixed;top:12px;right:12px;z-index:9000;font:bold 16px Arial,sans-serif;color:#fff;background:rgba(20,30,60,.82);
    border:2px solid rgba(255,255,255,.35);border-radius:22px;padding:7px 14px;cursor:pointer;display:none}
  #enzo-chip:hover,#enzo-chip:focus{border-color:#ffd21f;outline:none}
  #enzo-box{position:fixed;inset:0;z-index:9001;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;font-family:Arial,sans-serif}
  #enzo-box .card{background:#1f2747;color:#fff;border-radius:18px;padding:26px 30px;width:min(440px,92vw);box-shadow:0 20px 60px rgba(0,0,0,.6);text-align:center}
  #enzo-box h2{margin:0 0 6px;font-size:24px;color:#ffd21f} #enzo-box p{margin:8px 0;font-size:15px;line-height:1.4;opacity:.92}
  #enzo-box input{display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:10px 12px;font-size:20px;border-radius:10px;border:3px solid #556;background:#fff;color:#111}
  #enzo-box button{display:block;width:100%;margin:8px 0;padding:11px;font:bold 18px Arial,sans-serif;border:3px solid transparent;border-radius:10px;cursor:pointer;background:#3b4a80;color:#fff}
  #enzo-box button.main{background:#2e8b3e} #enzo-box :focus{border-color:#ffd21f!important;outline:none}
  #enzo-box .err{color:#ff8a80;min-height:20px} #enzo-box .small{font-size:13px;opacity:.75}`;
  let box, chip, resolveAsk = null;
  function ensureDom() {
    if (box) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    chip = document.createElement('button'); chip.id = 'enzo-chip'; chip.onclick = () => open();
    box = document.createElement('div'); box.id = 'enzo-box';
    // typing in the box must not move the player or press game buttons
    for (const t of ['keydown', 'keyup', 'keypress']) box.addEventListener(t, (e) => {
      e.stopPropagation();
      if (t === 'keydown' && e.key === 'Escape' && !resolveAsk) cancel();
      if (t === 'keydown' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.tagName !== 'INPUT') { move(e.key === 'ArrowDown' ? 1 : -1); e.preventDefault(); }
    });
    document.body.append(chip, box);
    renderChip();
  }
  // keys pressed while the box is open never reach the game
  // (key releases still reach the game, so nothing it saw held down stays stuck)
  addEventListener('keydown', (e) => { if (api.isOpen && box && !box.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); first(); } }, true);

  function renderChip() { if (chip) chip.textContent = current ? '👤 ' + current.name : '👤 Sign in'; }
  const focusables = () => [...box.querySelectorAll('input,button')];
  const first = () => { const f = focusables()[0]; if (f) f.focus(); };
  function move(d) { const f = focusables(), i = f.indexOf(document.activeElement); const n = f[(i + d + f.length) % f.length]; if (n) n.focus(); }
  function show(html) { ensureDom(); box.innerHTML = `<div class="card">${html}</div>`; box.style.display = 'flex'; api.isOpen = true; setTimeout(first, 30); }
  // Esc / B: closes the box; a required sign-in goes back instead (api.onCancel)
  function cancel() { const f = api.onCancel; api.onCancel = null; close(); if (f) f(); }
  function close() { if (!box) return; box.style.display = 'none'; api.isOpen = false; if (api.onClose) { const f = api.onClose; api.onClose = null; f(); } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function when(t) {
    const d = new Date(t), days = Math.floor((Date.now() - t) / 864e5);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return days < 1 && d.getDate() === new Date().getDate() ? 'today at ' + time : days < 2 ? 'yesterday' : d.toLocaleDateString();
  }
  function say(s) { status = s; const el = box && box.querySelector('.status'); if (el) el.textContent = s; }

  function ask(text, yes, no) {
    return new Promise((res) => {
      resolveAsk = res;
      show(`<h2>Which progress?</h2><p>${esc(text)}</p><button class="main" data-a="1">${esc(yes)}</button><button data-a="0">${esc(no)}</button>`);
      box.querySelectorAll('button').forEach((b) => b.onclick = () => { resolveAsk = null; close(); res(b.dataset.a === '1'); });
    });
  }

  // the sign-in / switch-account box. forced = can't close without signing in (Phiola's Mission)
  function open(mode) {
    if (current && mode !== 'switch') {
      show(`<h2>Hi, ${esc(current.name)}!</h2><p>${opts.game ? 'Your saves are kept online in your account.' : 'You\u2019re signed in to all of Enzo\u2019s games.'}</p>
        <p class="status small">${esc(status)}</p>
        <button class="main" data-do="switch">Switch account</button><button data-do="out">Sign out</button><button data-do="close">Close</button>`);
      box.querySelector('[data-do=switch]').onclick = () => open('switch');
      box.querySelector('[data-do=out]').onclick = () => { close(); signOut(); };
      box.querySelector('[data-do=close]').onclick = cancel;
      return;
    }
    show(`<h2>${current ? 'Switch account' : 'Sign in'}</h2>
      <p>One account for all of Enzo's games. Your saves go with you to any computer.</p>
      <input id="enzo-name" maxlength="16" placeholder="Your name" autocomplete="off" spellcheck="false">
      <input id="enzo-pin" maxlength="4" placeholder="4-digit PIN" inputmode="numeric" type="password" autocomplete="off">
      <input id="enzo-pin2" maxlength="4" placeholder="Type the PIN again" inputmode="numeric" type="password" autocomplete="off" style="display:none">
      <div class="err"></div>
      <button class="main" data-do="go">${current ? 'Switch' : 'Sign in'}</button>
      <button data-do="close">${mode === 'forced' ? 'Back' : 'Cancel'}</button>
      <p class="small">New here? Type a new name and pick a PIN to make an account.</p>`);
    const $ = (s) => box.querySelector(s), err = (t) => { $('.err').textContent = t; };
    let confirming = false;
    for (const id of ['#enzo-name', '#enzo-pin', '#enzo-pin2']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    $('[data-do=close]').onclick = cancel;
    $('[data-do=go]').onclick = go;
    async function go() {
      if (busy) return;
      const name = $('#enzo-name').value.replace(/[^A-Za-z0-9 _\-.!']/g, '').replace(/\s+/g, ' ').trim().slice(0, 16), pin = $('#enzo-pin').value.trim();
      if (!/[A-Za-z0-9]/.test(name)) return err('Type your name first');
      if (!/^\d{4}$/.test(pin)) return err('The PIN is 4 numbers');
      busy = true; err('Checking…');
      try {
        const st = await get('name=' + encodeURIComponent(name));
        if (st.status === 'bad') { err('Please pick a different name'); return; }
        const create = st.status === 'free';
        if (create && !confirming) {
          confirming = true; $('#enzo-pin2').style.display = 'block'; $('#enzo-pin2').focus();
          err(`"${name}" is a new account. Type your PIN again to make it.`); return;
        }
        if (create && $('#enzo-pin2').value.trim() !== pin) { err('The two PINs don\u2019t match'); return; }
        // run ids from Phiola's Mission saves prove an older leaderboard name (from before PINs) is yours
        const runIds = [0, 1, 2].map((i) => ls.json('pholias-mission-slot-' + i)).filter((s) => s && canon(s.name) === canon(name)).map((s) => s.runId);
        const d = await post({ type: 'login', name, pin, create, runIds });
        if (!d.ok) {
          err({ pin: `Wrong PIN${d.left ? ` (${d.left} tries left)` : ''}`, wait: 'Too many wrong PINs. Try again in an hour.', taken: 'That name is taken',
            old: 'That name is on the leaderboards. Sign in on the computer where it was used first.' }[d.error] || 'That didn\u2019t work. Try again.');
          return;
        }
        err('');
        busy = false;
        api.onCancel = null;
        close();
        await setAccount(d.name, d.key);
        if (api.onSignIn) { const f = api.onSignIn; api.onSignIn = null; f(current); }
      } catch (e) { err('Couldn\u2019t reach the internet. Try again in a bit.'); }
      finally { busy = false; }
    }
  }

  // controller: up/down moves, A presses, B closes. Also opens the box from the game's title screen.
  let prevPad = [];
  function padLoop() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    const now = [];
    for (const p of pads) p.buttons.forEach((b, i) => { if (b.pressed) now[i] = true; });
    const ay = pads.reduce((a, p) => (Math.abs(p.axes[1] || 0) > Math.abs(a) ? p.axes[1] : a), 0);
    if (ay > 0.6) now[13] = true; if (ay < -0.6) now[12] = true;
    const hit = (i) => now[i] && !prevPad[i];
    if (api.isOpen) {
      if (hit(13)) move(1); if (hit(12)) move(-1);
      if (hit(0) && document.activeElement && box.contains(document.activeElement)) {
        const a = document.activeElement;
        if (a.tagName === 'BUTTON') a.click(); else { a.blur(); a.focus(); a.click(); }
      }
      if (hit(1) && !resolveAsk) cancel();
    } else if (chip && chip.style.display !== 'none' && hit(8)) open();
    prevPad = now;
    requestAnimationFrame(padLoop);
  }
  addEventListener('keydown', (e) => { if (!api.isOpen && chip && chip.style.display !== 'none' && e.code === 'KeyI' && !(e.target && e.target.tagName === 'INPUT')) open(); });

  const api = {
    isOpen: false,
    onSignIn: null, onClose: null, onCancel: null,
    get current() { return current; },
    init(o) {
      opts = { ...opts, ...o };
      if (current && opts.game) {
        const m = meta();
        if (!m.owner) { m.owner = current.name; setMeta(m); }
        if (canon(m.owner) === canon(current.name)) sync();
        else setAccount(current.name, current.key);   // signed in as someone else in another game meanwhile
      }
      if (document.body) ensureDom(); else addEventListener('DOMContentLoaded', ensureDom);
    },
    showChip(on) { ensureDom(); const v = on ? 'block' : 'none'; if (chip.style.display !== v) chip.style.display = v; },
    open, close, setAccount, signOut, sync,
    syncNow() { if (current && opts.game) { const m = meta(); upload(m, changed(m)); } },
  };
  window.EnzoAccount = api;
  requestAnimationFrame(padLoop);

  // Keep the screen awake while one of Enzo's games is open: a TV or laptop only sees controller
  // presses as "nobody is using me" and would go to sleep. Browsers without this just ignore it.
  let wake = null, asking = false;
  async function keepAwake() {
    if (wake || asking || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    asking = true;
    try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    catch (e) { /* not allowed yet (some browsers want a button press first): tried again below */ }
    asking = false;
  }
  document.addEventListener('visibilitychange', keepAwake);   // switching back to the game asks again
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, keepAwake, true);
  setInterval(keepAwake, 20000);
  keepAwake();
  api.isAwake = () => !!wake;
})();
