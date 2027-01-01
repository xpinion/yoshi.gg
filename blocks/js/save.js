// Auto-save in this browser (localStorage).
const KEY = 'blocks_vs_humans_save_v1';

export function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function store(data) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...data, savedAt: Date.now() })); } catch { /* storage full or blocked */ }
}
export function clear() { localStorage.removeItem(KEY); }
