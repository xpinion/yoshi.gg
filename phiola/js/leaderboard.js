// Online leaderboards (a Google Apps Script web app writing to the "Pholia Leaderboard" sheet).
// Source for the server side is in tools/leaderboard/Code.gs.
(function () {
  const URL = 'https://script.google.com/macros/s/AKfycbynZ54LPag1sy5rGyoq9xzWVc3TctCMzneW0N_Ekb7VrS4YW_CYVDnFoI2zAwCxrSQk/exec';
  const NAME_KEY = 'pholias-mission-name';
  const PENALTY = 60;   // seconds added per game over on the Time + Penalty board (matches the server)

  const get = (q) => fetch(URL + '?' + q).then((r) => r.json());
  // text/plain keeps the browser from sending a CORS preflight, which Apps Script can't answer
  const post = (body) => fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }).then((r) => r.json());

  // usernames belong to one player each (a PIN proves it). Signing in gives this browser a key for the name,
  // which goes along with everything posted under it.
  const KEYS = 'pholias-mission-keys';
  const canon = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/0/g, 'o').replace(/1/g, 'l');
  const keys = () => { try { return JSON.parse(localStorage.getItem(KEYS)) || {}; } catch (e) { return {}; } };
  function setKey(name, key) {
    const k = keys(); if (key) { k[canon(name)] = key; k['~' + canon(name)] = name; } else delete k[canon(name)];
    try { localStorage.setItem(KEYS, JSON.stringify(k)); } catch (e) { /* ignore */ }
  }
  const postAs = (body) => post({ ...body, key: keys()[canon(body.name)] }).then((d) => {
    if (d && d.error === 'key') setKey(body.name, null);   // the PIN was reset: ask for it again next time
    return d;
  });
  const spelled = (name) => keys()['~' + canon(name)] || name;   // the name as its owner first typed it
  let offlineAs = null;   // playing without signing in because the internet was down (until the page is reloaded)
  const soon = (p) => Promise.race([p, new Promise((r, no) => setTimeout(() => no(new Error('slow')), 12000))]);

  function fmt(t) {
    t = Math.max(0, t || 0);
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  // a level-clear time, with tenths (level runs are short)
  function fmtShort(t) { return fmt(t) + '.' + Math.floor(((t || 0) % 1) * 10); }

  function newRunId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  // furthest level reached by this save (51 = beat the game)
  function reached(s) { return Math.min(51, Math.max(s.replayReturn || s.level, ...(s.beaten || []).map((b) => b + 1))); }

  // Any number of players can use one computer: every new game asks for a name, and each save keeps its own.
  // Playing through localhost (the family computer's dev server) is "shared": typing a name always asks for its PIN.
  // Anywhere else a name that has signed in on this browser before isn't asked again.
  const shared = ['localhost', '127.0.0.1'].includes(location.hostname);

  PM.LB = {
    PENALTY, reached, fmt, fmtShort, newRunId, shared,
    // the Enzo's Games account (js/account.js) signed in: use its key for the leaderboards too
    adopt(name, key) { setKey(name, key); try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* ignore */ } },
    keyFor(name) { return keys()[canon(name)] || null; },
    signedIn(name) { return !!name && (!!keys()[canon(name)] || offlineAs === canon(name)); },
    spelled,
    playOffline(name) { offlineAs = canon(name); },
    nameStatus(name) { return soon(get('name=' + encodeURIComponent(name))).then((d) => { if (!d.status) throw new Error('bad reply'); return d.status; }); },
    login(name, pin, create) {
      // run ids from this browser's saves prove that an older name (from before PINs) is ours
      const runIds = [0, 1, 2].map((i) => PM.Save.load(i)).filter((s) => s && canon(s.name) === canon(name)).map((s) => s.runId);
      return soon(post({ type: 'login', name, pin, create: !!create, runIds })).then((d) => { if (d.ok) setKey(d.name, d.key); return d; });
    },
    lastName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } },
    rememberName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ } },
    cleanName(n) { return String(n || '').replace(/[^A-Za-z0-9 _\-.!']/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); },
    board(kind) { return get('board=' + kind).then((d) => d.rows || []); },
    // furthest level a player has reached on any computer (0 = not on the board)
    reachedOnline(name) {
      return this.board('furthest').then((rows) => { const r = rows.find((x) => String(x.name).toLowerCase() === name.toLowerCase()); return r ? Number(r.level) || 0 : 0; });
    },
    level(n) { return get('level=' + n).then((d) => d.rows || []); },
    // recommendations: short public posts from players
    ideas() { return get('ideas=1').then((d) => { if (!d.rows) throw new Error('bad reply'); return d.rows; }); },
    postIdea(name, text) { return postAs({ type: 'idea', name, text }); },
    // save transfers: park a save online under a short one-use code, or pick one up
    stash(save) { return post({ type: 'stash', save: JSON.stringify(save) }).then((d) => { if (!d.code) throw new Error(d.error); return d; }); },
    claim(code) { return post({ type: 'claim', code }).then((d) => { if (!d.save) throw new Error(d.error); return JSON.parse(d.save); }); },
    submitLevel(s, level, time) {
      if (!s.name) return Promise.reject(new Error('no name'));
      return postAs({ type: 'level', name: s.name, level, time, hard: !!s.hard, runId: s.runId });
    },
    submitRun(s, finished) {
      if (!s || !s.name) return Promise.resolve();
      return postAs({ type: 'run', runId: s.runId, name: s.name, level: finished ? 51 : reached(s), time: s.playTime, gameOvers: s.gameOvers || 0, finished: !!finished, hard: !!s.hard })
        .catch(() => { /* offline: the next update sends the latest numbers anyway */ });
    },
  };
})();
