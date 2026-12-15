// Saves progress in this browser (localStorage). Online games (that you host) have their own save.
FC.Save = {
  KEYS: { main: 'forgottencave_save1', online: 'forgottencave_online1' },
  key(slot) { return this.KEYS[slot || 'main']; },
  load(slot) { try { return JSON.parse(localStorage.getItem(this.key(slot))); } catch (e) { return null; } },
  write(d) { try { localStorage.setItem(this.key(d && d.online ? 'online' : 'main'), JSON.stringify(d)); } catch (e) { /* private mode */ } },
  clear(slot) { try { localStorage.removeItem(this.key(slot)); } catch (e) { /* ignore */ } },
};
