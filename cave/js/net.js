// The internet connection for online games, using PeerJS (js/lib/peerjs.min.js).
// The host gets a short invite code; the friend types it in and the two browsers connect directly.
// PeerJS's free public server only introduces the two computers (and relays if a network blocks a direct link).
FC.Net = (() => {
  const PREFIX = 'forgotten-cave-v1-';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0/O or 1/I, so codes are easy to read out
  let peer = null, conn = null, role = null, cb = {};

  function makeCode() { let c = ''; for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)]; return c; }
  const cleanCode = (s) => (s || '').toUpperCase().replace(/^CAVE-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 4);

  function wire(c) {
    c.on('open', () => { conn = c; if (cb.connected) cb.connected(); });
    c.on('data', (d) => { if (cb.data) cb.data(d); });
    c.on('close', () => { if (conn === c) { conn = null; if (cb.closed) cb.closed(); } });
    c.on('error', (e) => { if (cb.error) cb.error(e); });
  }
  function friendly(e) {
    const t = e && e.type;
    if (t === 'peer-unavailable') return "Couldn't find a game with that code. Check the code and try again.";
    if (t === 'unavailable-id') return 'That code is taken, making a new one...';
    if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return "Can't reach the game server. Check your internet connection.";
    if (t === 'browser-incompatible') return "This browser can't play online. Try Chrome, Firefox or Edge.";
    return 'Something went wrong with the connection' + (t ? ` (${t})` : '') + '.';
  }

  return {
    makeCode, cleanCode, friendly,
    get role() { return role; },
    get connected() { return !!(conn && conn.open); },
    // host: callbacks { ready(code), connected(), data(msg), closed(), error(err) }
    host(code, callbacks) {
      this.leave(); role = 'host'; cb = callbacks;
      if (!window.Peer) { setTimeout(() => cb.error && cb.error({ type: 'browser-incompatible' })); return; }
      peer = new window.Peer(PREFIX + code);
      peer.on('open', () => cb.ready && cb.ready(code));
      peer.on('connection', (c) => {
        if (conn) { c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 500); }); return; }   // only one friend
        wire(c);
      });
      peer.on('error', (e) => cb.error && cb.error(e));
    },
    join(code, callbacks) {
      this.leave(); role = 'guest'; cb = callbacks;
      if (!window.Peer) { setTimeout(() => cb.error && cb.error({ type: 'browser-incompatible' })); return; }
      peer = new window.Peer();
      peer.on('open', () => wire(peer.connect(PREFIX + code, { reliable: true })));
      peer.on('error', (e) => cb.error && cb.error(e));
    },
    send(msg) { if (conn && conn.open) { try { conn.send(msg); } catch (e) { /* dropped */ } } },
    leave() {
      try { if (conn) conn.close(); } catch (e) { /* ignore */ }
      try { if (peer) peer.destroy(); } catch (e) { /* ignore */ }
      conn = null; peer = null; role = null; cb = {};
    },
    // for tests: pretend to be connected through a fake link
    fake(r, link, callbacks) { role = r; cb = callbacks; conn = link; link.onData = (d) => cb.data && cb.data(d); },
  };
})();
