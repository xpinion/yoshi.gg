// core.js - Shared by every page of Yoshi's Videogame Dashboard: data loading, the header, the theme,
// game-name tooltips, formatting helpers, and the start-up that calls the page's own script.
//
// Each page loads core.js first, then the files in js/ that draw it (see its <script> tags):
//   index.js      Index widgets; also uses timeframe, game, spotlight, metrics, analysis and history
//   timeframe.js  Monthly and Yearly        hubs.js        Systems, Franchise, Genre, Release Year
//   completions.js, goty.js, game.js, spotlight.js, metrics.js, milestones.js, analysis.js, history.js
//   reach.js (Within Reach), review.js (Year in Review), partner.js, compare.js, ratings.js (also uses hubs)
//   timeline.js, patterns.js (Seasonality, System Lifecycles), checks.js (Data Checks), charts.js (Charts)
//   watch.js (Watch: shows and movies, kept apart from the games)
//   eras.js (Eras; uses charts.js), halloffame.js (Hall of Fame; uses eras.js)
//   share.js      Share cards, loaded by the pages that offer them (game, review, spotlight, monthly, yearly), and by
//                 any page the first time one of its sections is shared (see SECTION SHARING below)

// Global State
let rawData = null;
let metaGames = [];
let metaScores = new Map();

// Constants for Metadata Columns
const META_GAME = 0;
const META_RELEASE_YEAR = 1;
const META_GENRE = 2;
const META_DEVELOPER = 3;
const META_PUBLISHER = 4;
const META_SERIES = 5;
const META_YOSCORE = 6;

// "Now" for the dashboard: the day of the latest log entry, not today's date. Entries are often
// added a week at a time, so measuring against today would shorten streaks, lower projections,
// and make active games look idle.
let _dataDate = null;
function getDataDate() {
  if (!_dataDate) {
    const [y, m, d] = rawData.latestEntryDate.slice(0, 10).split('-').map(Number);
    _dataDate = new Date(y, m - 1, d);
  }
  return new Date(_dataDate);
}
function dataDateKey() {
  const d = getDataDate();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A game's score from the Metadata sheet, or null if it isn't scored
function getGameScore(game) {
  const score = metaScores.get(game);
  return typeof score === 'number' ? score : null;
}
function formatScore(score) {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

// Utilities
function formatTime(totalSeconds) {
  if (!totalSeconds || totalSeconds === 0) return "0m";
  const mins = Math.floor(totalSeconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`;
}
function formatShortDate(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
}
// Utility: Format date to "YYYY/MM/DD"
function formatFullDate(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
}
function timeStringToSeconds(timeString) {
  if (!timeString || typeof timeString !== 'string') return 0;
  const p = timeString.split(':').map(s => parseInt(s, 10));
  if (p.length === 3) return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0);
  if (p.length === 2) return (p[0] || 0) * 3600 + (p[1] || 0) * 60;
  return 0;
}
function formatHHMM(totalSeconds) {
  if (isNaN(totalSeconds) || totalSeconds <= 0) return "00:00";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}
// Status colors live in dashboard.css (--status-*) so light and dark mode can each get a fitting shade
function getStatusColor(status) {
  switch (status) {
    case 'Completed': case 'M-Completed': case 'Postgame': return 'var(--status-completed)';
    case 'Active': return 'var(--status-active)';
    case 'Multiplayer': return 'var(--status-multiplayer)';
    case 'Abandoned': return 'var(--status-abandoned)';
    case 'Non-Completable': return 'var(--status-noncompletable)';
    default: return '#FFFFFF';
  }
}
// What a playthrough is: 'main', or 'dlc' / 'mode' when its notes start "Game N - [DLC: Name]" or "[Mode: Name]".
// Only main playthroughs complete (or abandon) a game; DLC and modes finished are counted on their own.
function ptKind(pt) { return (pt && pt.kind) || 'main'; }
function isMainPt(pt) { return ptKind(pt) === 'main'; }
function ptFinished(pt) { return (pt.completionDates && pt.completionDates.length > 0) || ['Completed', 'M-Completed', 'Postgame'].includes(pt.finalStatus); }
const PT_KIND_LABELS = { dlc: 'DLC', mode: 'Mode' };
// The DLC and modes finished (optionally for one year), oldest first: [{ gameName, kind, name, date, system, ptTag, time }]
function getExtraCompletions(year) {
  return (rawData.metrics.extraCompletions || []).filter(x => !year || year === 'All-Time' || String(x.date).slice(0, 4) === String(year));
}

// Completed main playthroughs (optionally for one year), oldest first, with displayDate and entryNum set
function getSortedCompletions(year) {
  return Object.values(rawData.playthroughHistory)
    .filter(pt => isMainPt(pt) && ptFinished(pt))
    .map(pt => {
      pt.displayDate = new Date((pt.completionDates && pt.completionDates.length > 0) ? pt.completionDates[0] : pt.lastDate);
      pt.entryNum = getCompletionEntryNum(pt.ptTag);
      return pt;
    })
    .filter(pt => year === 'All-Time' || pt.displayDate.getUTCFullYear().toString() === year)
    .sort((a, b) => (a.displayDate - b.displayDate) || (a.entryNum - b.entryNum));
}
// Other dates this playthrough's game was completed, formatted and without repeats
let _completionDatesByGame = null;
function getOtherCompletionDates(pt) {
  if (!_completionDatesByGame) {
    _completionDatesByGame = new Map((rawData.metrics.completionStats || []).map(g => [g.gameName, g.completionDates]));
  }
  const dates = _completionDatesByGame.get(pt.gameName) || [];
  if (dates.length < 2) return [];
  const current = formatFullDate(pt.displayDate);
  return [...new Set(dates.map(d => formatFullDate(d)).filter(d => d !== current))];
}
// Values that may be a Set, an array, or a serialized {data: [...]} as a plain array
function toList(v) {
  if (v instanceof Set || Array.isArray(v)) return [...v];
  return (v && v.data) || [];
}
// Entry # of each playthrough's last completion-status entry, used to order same-day completions
let _completionEntryNums = null;
function getCompletionEntryNum(ptTag) {
  if (!_completionEntryNums) {
    _completionEntryNums = new Map();
    rawData.allEntries.forEach(e => {
      if (['Completed', 'M-Completed', 'Postgame'].includes(e.status)) _completionEntryNums.set(e.ptTag, Number(e.entryNum));
    });
  }
  return _completionEntryNums.get(ptTag) || 0;
}
// --- JUMPING ON LONG PAGES ---
// Monthly, Yearly and Spotlight let the browser skip drawing off-screen sections (content-visibility in
// dashboard.css), so the sections passed on the way to a target only get their real heights once drawn and the
// target slides away after a plain jump. jumpToElement jumps, then re-aims each frame until the target holds still.
const LONG_PAGES = '#monthly-page-container, #yearly-page-container, #spotlight-page-container';
function jumpToElement(el, block = 'start') {
  let frames = 0, still = 0, aimedTop = null;
  const aim = () => {
    const top = Math.round(el.getBoundingClientRect().top);
    if (aimedTop === null || top !== aimedTop) {
      el.scrollIntoView({ behavior: 'instant', block });
      aimedTop = Math.round(el.getBoundingClientRect().top);
      still = 0;
    } else still++;
    if (still < 3 && ++frames < 60) requestAnimationFrame(aim);
  };
  aim();
}
// In-page links (#list-name, #monthly-2016-10) on those pages go through jumpToElement too
document.addEventListener('click', e => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest('a[href^="#"]');
  if (!link || link.classList.contains('spotlight-back')) return; // the Directory button scrolls itself
  const hash = link.getAttribute('href');
  const target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!target || !target.closest(LONG_PAGES)) return;
  e.preventDefault();
  history.pushState(null, '', hash);
  jumpToElement(target);
});
// Back/Forward between those links, or a new #hash typed in the address bar
window.addEventListener('popstate', () => {
  const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && target.closest(LONG_PAGES)) jumpToElement(target);
});

function escapeHTML(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag));
}

// --- UPDATE: GLOBAL HEADER ---
const NAV_GROUPS = [
  { label: 'Index', href: 'index.html' },
  { label: 'All Games', href: 'master.html' },
  { label: 'Queue', href: 'queue.html' },
  { label: 'Log', links: [['Monthly', 'monthly.html'], ['Yearly', 'yearly.html'], ['Year in Review', 'review.html'], ['Timeline', 'timeline.html'], ['History', 'history.html'], ['Completions', 'completions.html'], ['Watch', 'watch.html']] },
  { label: 'Collections', links: [['Systems', 'systems.html'], ['Franchise', 'franchise.html'], ['Genre', 'genre.html'], ['Release Year', 'releaseyear.html'], ['Partners', 'partner.html']] },
  { label: 'Records', links: [['Spotlight', 'spotlight.html'], ['Races', 'races.html'], ['Hall of Fame', 'halloffame.html'], ['Milestones', 'milestones.html'], ['Within Reach', 'reach.html'], ['GotY', 'goty.html']] },
  { label: 'Stats', links: [['Analysis', 'analysis.html'], ['Metrics', 'metrics.html'], ['Ratings', 'ratings.html'], ['Patterns', 'patterns.html'], ['Eras', 'eras.html'], ['Charts', 'charts.html'], ['Compare', 'compare.html'], ['Share Cards', 'card.html'], ['Data Checks', 'checks.html']] }
];

function renderGlobalHeader() {
  const headerContainer = document.getElementById('global-header');
  if (!headerContainer) return;

  const current = window.location.pathname.split('/').pop() || 'index.html';
  const link = (label, href) => `<a href="${href}" class="nav-link${href === current ? ' active' : ''}"${href === current ? ' aria-current="page"' : ''}>${label}</a>`;
  const groupsHtml = NAV_GROUPS.map(group => {
    if (group.href) return link(group.label, group.href);
    const active = group.links.some(([, href]) => href === current);
    return `
      <div class="nav-group${active ? ' active' : ''}" data-label="${group.label}">
        <button type="button" class="nav-group-button" aria-expanded="false">${group.label} <span aria-hidden="true">▾</span></button>
        <div class="nav-menu">${group.links.map(([label, href]) => link(label, href)).join('')}</div>
      </div>`;
  }).join('');

  headerContainer.innerHTML = `
    <div class="site-bar">
      <a href="index.html" class="site-brand"><img src="favicon.svg" alt="" width="26" height="26"> <span>yoshi xcx's videogame dashboard</span></a>
      <button type="button" class="nav-menu-toggle" aria-expanded="false" aria-controls="site-nav-panel">Menu</button>
      <div class="site-nav-panel" id="site-nav-panel">
        <nav class="site-nav" aria-label="Site">${groupsHtml}</nav>
        <div class="site-tools">
          <div class="search-box"><input type="search" id="site-search" class="site-search" placeholder="${window.matchMedia && matchMedia('(hover: hover)').matches ? 'Search…  ( / )' : 'Search…'}" aria-label="Search games, series and pages"></div>
          <button id="theme-toggle" class="theme-btn" type="button" aria-label="Switch to dark mode">🌙</button>
        </div>
      </div>
    </div>
  `;

  // Menus open on hover (desktop) and on tap/click; tapping elsewhere or Escape closes them
  const groups = [...headerContainer.querySelectorAll('.nav-group')];
  const closeAll = except => groups.forEach(g => {
    if (g === except) return;
    g.classList.remove('open');
    g.querySelector('.nav-group-button').setAttribute('aria-expanded', 'false');
  });
  groups.forEach(group => {
    const button = group.querySelector('.nav-group-button');
    button.addEventListener('click', e => {
      e.stopPropagation();
      const open = !group.classList.contains('open');
      closeAll(group);
      group.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      if (!open) button.blur(); // or the focused button would hold the menu open
    });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.nav-group')) closeAll(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeAll();
    if (document.activeElement && document.activeElement.closest('.nav-group')) document.activeElement.blur();
  });

  // Phone: the Menu button shows the whole panel
  const toggle = headerContainer.querySelector('.nav-menu-toggle');
  toggle.addEventListener('click', () => {
    const open = headerContainer.classList.toggle('menu-open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  setupSearchBox(document.getElementById('site-search'), () => siteSearchPool());
  // "/" jumps to the search from anywhere but a text field
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const search = document.getElementById('site-search');
    if (!search.offsetParent) return; // inside the closed phone menu
    e.preventDefault();
    search.focus();
    search.select();
  });
}

// --- SEARCH: matching that forgives accents, punctuation, initials and small typos ---
// "Pokémon: Let's Go" → "pokemon lets go"
function searchFold(text) {
  return String(text).normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();
}
const SEARCH_NUMERALS = Object.fromEntries(['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi'].map((n, i) => [n, String(i + 1)]));
// A name ready to search: its folded text, its words (a VII is also a 7) and its initials ("Breath of the Wild" → "botw")
const _searchKeys = new Map();
function searchKey(name) {
  let key = _searchKeys.get(name);
  if (!key) {
    const text = searchFold(name), own = text.split(' '), numbers = own.filter(w => SEARCH_NUMERALS[w]).map(w => SEARCH_NUMERALS[w]);
    const initials = [w => w[0], w => SEARCH_NUMERALS[w] || w[0]].map(letter => own.map(w => /^\d+$/.test(w) ? w : letter(w)).join(''));
    _searchKeys.set(name, key = { text, words: [...own, ...numbers], solid: own.join(''), initials });
  }
  return key;
}
// Whether a word is within `limit` letters (added, dropped, changed or swapped) of the start of another
function nearStart(word, other, limit) {
  if (word[0] !== other[0]) return false; // a typo is rarely the first letter, and this keeps guesses sensible
  let before = null, row = Array.from({ length: other.length + 1 }, (_, i) => i);
  for (let i = 1; i <= word.length; i++) {
    const next = [i];
    for (let j = 1; j <= other.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (word[i - 1] === other[j - 1] ? 0 : 1));
      if (before && word[i - 1] === other[j - 2] && word[i - 2] === other[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row; row = next;
  }
  return Math.min(...row) <= limit;
}
// How well a name answers a search, 0 for not at all. query: from searchFold
function searchScore(query, name) {
  if (!query) return 0;
  const key = searchKey(name), words = query.split(' '), solid = words.join('');
  if (key.text === query || key.solid === solid) return 100;
  if (key.text.startsWith(query)) return 90;
  if (key.solid.startsWith(solid)) return 85;
  if (words.every(w => key.words.includes(w))) return 80;
  if (words.every(w => key.words.some(k => k.startsWith(w)))) return 70;
  if (words.length === 1 && query.length >= 2 && key.initials.includes(query)) return 65;
  if (words.length === 1 && key.initials.some(i => query.length >= 3 ? i.includes(query) : query.length === 2 && i.startsWith(query))) return 60;
  if (words.every(w => key.text.includes(w)) || (solid.length >= 4 && key.solid.includes(solid))) return 50;
  const near = w => key.words.some(k => k.startsWith(w) || (w.length >= 4 && nearStart(w, k, w.length >= 8 ? 2 : 1)));
  return words.every(near) ? 20 : 0;
}
// The best matches: pool items are { label, kind, href }. Guesses at a typo only show when nothing really matches
function searchPool(pool, text, limit = 10) {
  const query = searchFold(text);
  const hits = pool.map(item => ({ item, score: searchScore(query, item.label) })).filter(h => h.score);
  const best = hits.reduce((m, h) => Math.max(m, h.score), 0);
  return hits.filter(h => h.score > 20 || best === 20)
    .sort((a, b) => b.score - a.score || a.item.label.length - b.item.label.length || a.item.label.localeCompare(b.item.label)).slice(0, limit).map(h => h.item);
}
function gameSearchPool() { return ((rawData && rawData.gameNames) || []).map(g => ({ label: g, kind: 'Game', href: gameProfileUrl(g) })); }
let _sitePool = null;
function siteSearchPool() {
  if (_sitePool) return _sitePool;
  const played = new Set((rawData && rawData.gameNames) || []);
  const series = [...new Set(metaGames.filter(g => played.has(g.name)).map(g => g.franchise))].filter(f => f && f !== 'Unknown' && f !== 'N/A' && f.toUpperCase() !== 'ZZNONE');
  const pages = NAV_GROUPS.flatMap(g => g.href ? [[g.label, g.href]] : g.links);
  const pool = [...gameSearchPool(), ...series.map(f => ({ label: f, kind: 'Series', href: `franchise.html?item=${encodeURIComponent(f)}` })), ...pages.map(([label, href]) => ({ label, kind: 'Page', href }))];
  if (played.size && metaGames.length) _sitePool = pool; // kept once the names have arrived
  return pool;
}
// Turns a text field (inside a .search-box) into a search with a list of matches under it: arrows and Enter, or a tap
let _searchBoxes = 0;
function setupSearchBox(input, poolOf) {
  const list = document.createElement('div');
  list.className = 'search-results'; list.id = `search-results-${++_searchBoxes}`; list.setAttribute('role', 'listbox'); list.hidden = true;
  input.after(list);
  Object.entries({ role: 'combobox', autocomplete: 'off', 'aria-autocomplete': 'list', 'aria-controls': list.id, 'aria-expanded': 'false' }).forEach(([k, v]) => input.setAttribute(k, v));
  let shown = [], at = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = () => {
    [...list.querySelectorAll('.search-result')].forEach((el, i) => { el.classList.toggle('on', i === at); el.setAttribute('aria-selected', String(i === at)); if (i === at) el.scrollIntoView({ block: 'nearest' }); });
    if (shown.length) input.setAttribute('aria-activedescendant', `${list.id}-${at}`); else input.removeAttribute('aria-activedescendant');
  };
  const draw = () => {
    if (!searchFold(input.value)) { shown = []; close(); return; }
    shown = searchPool(poolOf(), input.value); at = 0;
    list.innerHTML = shown.length
      ? shown.map((item, i) => `<a class="search-result" role="option" tabindex="-1" id="${list.id}-${i}" href="${escapeHTML(item.href)}"><span>${escapeHTML(item.label)}</span>${item.kind === 'Game' ? '' : `<em>${item.kind}</em>`}</a>`).join('')
      : `<div class="search-none">${rawData && rawData.gameNames ? 'Nothing matches.' : 'Loading the games…'}</div>`;
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    mark();
  };
  input.addEventListener('input', draw);
  input.addEventListener('focus', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); return; }
    if (list.hidden || !shown.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); list.querySelectorAll('.search-result')[at].click(); }
  });
  list.addEventListener('mousedown', e => e.preventDefault()); // keeps the field focused until the click lands
  list.addEventListener('click', e => { if (e.target.closest('.search-result')) close(); });
  input.addEventListener('blur', close);
}

// --- DATA LOADING ---
// The data is split into one file per group in data/ (built by buildWebDataFiles in Integration.gs),
// so a page only downloads the groups it shows.
const DATA_GROUPS = ['core', 'entries', 'playthroughs', 'games', 'genres', 'analysis', 'lists', 'milestones', 'podiums'];
// Groups each page needs, counting everything its dropdowns can show. A page not listed loads them all.
// If a page starts reading something new, add its group here (tools/usage.js lists what a page reads).
// The hub pages (Systems, Franchise, Genre, Release Year) also fetch 'lists' after drawing, for their Spotlight records card.
const PAGE_DATA = {
  'index.html': ['entries', 'playthroughs', 'games', 'genres'], // its other tabs load theirs: see INDEX_TAB_DATA
  'analysis.html': ['analysis'],
  'card.html': ['entries', 'playthroughs', 'games', 'milestones', 'lists', 'podiums'],
  'charts.html': ['entries'],
  'checks.html': ['entries', 'playthroughs'],
  'compare.html': ['entries', 'playthroughs'],
  'eras.html': ['entries', 'playthroughs'],
  'completions.html': ['entries', 'playthroughs'],
  'franchise.html': ['entries', 'playthroughs', 'games'],
  'game.html': ['entries', 'playthroughs', 'games', 'milestones', 'lists'],
  'genre.html': ['entries', 'playthroughs', 'games'],
  'goty.html': ['games'],
  'halloffame.html': ['entries', 'playthroughs'],
  'history.html': ['entries'],
  'master.html': ['playthroughs'],
  'metrics.html': ['entries', 'games', 'genres'],
  'milestones.html': ['milestones'],
  'monthly.html': ['entries', 'playthroughs', 'games', 'genres', 'milestones'],
  'partner.html': ['entries'],
  'patterns.html': ['entries', 'playthroughs'],
  'queue.html': ['queue'],
  'ratings.html': ['games'],
  'reach.html': ['entries', 'playthroughs', 'games', 'lists'],
  'releaseyear.html': ['entries', 'playthroughs', 'games'],
  'review.html': ['entries', 'playthroughs', 'milestones', 'podiums'],
  'races.html': ['lists'],
  'spotlight.html': ['lists'],
  'systems.html': ['entries', 'playthroughs', 'games'],
  'timeline.html': ['entries', 'playthroughs'],
  'watch.html': ['watch'],
  'yearly.html': ['entries', 'playthroughs', 'games', 'genres', 'milestones']
};

// The function that draws each page. It lives in the page's own script file, loaded after this one.
const PAGE_INIT = {
  'index.html': () => initIndexPage(),
  'analysis.html': () => initAnalysisPage(),
  'card.html': () => initCardPage(),
  'charts.html': () => initChartsPage(),
  'checks.html': () => initChecksPage(),
  'compare.html': () => initComparePage(),
  'eras.html': () => initErasPage(),
  'completions.html': () => initCompletionsPage(),
  'franchise.html': () => initFranchisePage(),
  'game.html': () => initGamePage(),
  'genre.html': () => initGenrePage(),
  'goty.html': () => initGotyPage(),
  'halloffame.html': () => initHallOfFamePage(),
  'history.html': () => initHistoryPage(),
  'master.html': () => initMasterPage(),
  'metrics.html': () => initMetricsPage(),
  'milestones.html': () => initMilestonesPage(),
  'monthly.html': () => initMonthlyPage(),
  'partner.html': () => initPartnerPage(),
  'patterns.html': () => initPatternsPage(),
  'queue.html': () => initQueuePage(),
  'ratings.html': () => initRatingsPage(),
  'reach.html': () => initReachPage(),
  'releaseyear.html': () => initReleaseYearPage(),
  'review.html': () => initReviewPage(),
  'races.html': () => initRacesPage(),
  'spotlight.html': () => initSpotlightPage(),
  'systems.html': () => initSystemsPage(),
  'timeline.html': () => initTimelinePage(),
  'watch.html': () => initWatchPage(),
  'yearly.html': () => initYearlyPage()
};

// Downloads the named groups (once each) and adds them to rawData. core is always included.
const _dataLoads = {};
function loadData(groups) {
  if (!rawData) rawData = { metrics: {} };
  // With the log on hand, the games and genres groups are worked out from it instead of downloaded
  if (_dataLoads.entries || groups.includes('entries')) {
    groups = groups.filter(group => !(group in STATS_FROM_LOG) || _dataLoads[group] || !_statsWanted.add(group));
  }
  return Promise.all(['core', ...groups].map(group => {
    if (!_dataLoads[group]) {
      _dataLoads[group] = fetch(`data/${group}.json`, { cache: 'no-cache' })
        .then(response => {
          if (!response.ok) throw new Error(`Could not load data/${group}.json (${response.status})`);
          return response.text();
        })
        .then(text => {
          const part = JSON.parse(text, (key, value) => {
            if (value && typeof value === 'object' && value._dataType === 'Set') {
              return new Set(value.value || value.data || []);
            }
            return value;
          });
          const { metrics, ...rest } = part;
          if (rest.allEntries) restoreEntryFields(rest.allEntries);
          Object.assign(rawData.metrics, metrics);
          Object.assign(rawData, rest);
          hydrateEntries();
        })
        .catch(error => { delete _dataLoads[group]; throw error; }); // asking again tries again
    }
    return _dataLoads[group];
  })).then(() => hydrateEntries());
}

// The games and genres data groups, built from the log exactly as the Apps Script builds the files (updateBasicTimeStats
// and updateMetadataStats in DataAggregator.gs). Pages that don't load the log (GotY, Ratings) still download the file.
const STATS_FROM_LOG = { games: buildGameStats, genres: buildGenreStats };
const _statsWanted = new Set();
function statsOf(table, key, make) { return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : (table[key] = make()); }
function buildGameStats(entries) {
  const allTimeGameStats = {}, yearlyGameStats = {}, monthlyStats = {};
  const totals = () => ({ totalSeconds: 0, days: new Set(), systems: new Set() });
  entries.forEach(e => {
    const day = e.date.slice(0, 10), sec = timeStringToSeconds(e.time);
    const all = statsOf(allTimeGameStats, e.game, () => ({ ...totals(), firstPlayedDate: e.date, lastPlayedDate: null }));
    all.lastPlayedDate = e.date;
    [all, statsOf(statsOf(yearlyGameStats, day.slice(0, 4), () => ({})), e.game, totals), statsOf(statsOf(monthlyStats, day.slice(0, 7), () => ({})), e.game, totals)].forEach(s => {
      s.totalSeconds += sec; s.days.add(day); s.systems.add(e.system);
    });
  });
  return { allTimeGameStats, yearlyGameStats, monthlyStats };
}
function buildGenreStats(entries) {
  const allTimeGenreStats = {}, yearlyGenreStats = {}, monthlyGenreStats = {};
  entries.forEach(e => {
    if (!e.genre || e.genre === 'N/A' || String(e.genre).toUpperCase() === 'ZZNONE') return;
    const day = e.date.slice(0, 10), sec = timeStringToSeconds(e.time);
    const all = statsOf(allTimeGenreStats, e.genre, () => ({ totalSeconds: 0, minDate: e.date, maxDate: e.date, games: new Set(), gamesPlaytime: {}, days: new Set() }));
    all.maxDate = e.date;
    const year = statsOf(statsOf(yearlyGenreStats, day.slice(0, 4), () => ({})), e.genre, () => ({ totalSeconds: 0, games: new Set(), days: new Set(), gamesPlaytime: {} }));
    [all, year].forEach(s => { s.totalSeconds += sec; s.days.add(day); s.games.add(e.game); s.gamesPlaytime[e.game] = (s.gamesPlaytime[e.game] || 0) + sec; });
    const month = statsOf(statsOf(monthlyGenreStats, day.slice(0, 7), () => ({})), e.genre, () => ({ totalSeconds: 0, days: new Set() }));
    month.totalSeconds += sec; month.days.add(day);
  });
  return { allTimeGenreStats, yearlyGenreStats, monthlyGenreStats };
}

// The sync stores each entry's date as "YYYY-MM-DD" and leaves out three running counts that follow from the log's
// order (entries come oldest first). Both are put back here the same way the Apps Script works them out
// (aggregateMasterData), so page code still reads e.date as before and e.ptLifetimeDays, e.gameLifetimeDays and
// e.runningGameLifetimeSeconds.
function restoreEntryFields(entries) {
  if (!entries.length || 'ptLifetimeDays' in entries[0]) return; // a file from before the fields were dropped
  const ptDays = {}, gameDays = {}, gameSeconds = {};
  entries.forEach(e => {
    if (e.date.length === 10) e.date += 'T12:00:00.000Z';
    const day = e.date.slice(0, 10);
    (ptDays[e.ptTag] = ptDays[e.ptTag] || new Set()).add(day);
    (gameDays[e.game] = gameDays[e.game] || new Set()).add(day);
    gameSeconds[e.game] = (gameSeconds[e.game] || 0) + timeStringToSeconds(e.time);
    e.ptLifetimeDays = ptDays[e.ptTag].size;
    e.gameLifetimeDays = gameDays[e.game].size;
    e.runningGameLifetimeSeconds = gameSeconds[e.game];
  });
}

// The log's entries are stored without their game's series, release year, genre, developer and publisher, which
// would repeat on every entry. They are filled in here from the Metadata sheet, the same way the Apps Script
// does it, once both the entries and the metadata have arrived (whichever comes last calls this).
let _metaRowsByGame = null;
function hydrateEntries() {
  if (!_metaRowsByGame || !rawData || !rawData.allEntries) return;
  if (!rawData.allEntries.hydrated) fillEntryMetadata();
  _statsWanted.forEach(group => {
    _statsWanted.delete(group);
    if (_dataLoads[group]) return; // downloaded or built before
    Object.assign(rawData.metrics, STATS_FROM_LOG[group](rawData.allEntries));
    _dataLoads[group] = Promise.resolve();
  });
}
function fillEntryMetadata() {
  rawData.allEntries.forEach(e => {
    const row = _metaRowsByGame.get(e.game);
    if (!row || 'genre' in e) return; // no Metadata row, or a file from before the fields were dropped
    const series = row[META_SERIES];
    e.series = (series && series.toUpperCase() !== 'ZZNONE') ? series : null;
    e.releaseYear = row[META_RELEASE_YEAR]; e.genre = row[META_GENRE]; e.developer = row[META_DEVELOPER]; e.publisher = row[META_PUBLISHER];
  });
  rawData.allEntries.hydrated = true;
}

// --- UPDATE: DASHBOARD INIT (Add routing and global parsing) ---
async function initDashboard() {
  // The header and theme come first: the menus work, and a dark page never starts out white, while the data loads
  renderGlobalHeader();
  setupThemeToggle();
  document.body.classList.add('loading'); // dashboard.css holds the Index and History back until they can appear in one piece
  try {
    // Route on the page's file name only, so a #tab or ?name= in the address can't pick the wrong page.
    // The site also answers to addresses without ".html" (yoshi.gg/monthly).
    let page = window.location.pathname.toLowerCase().split('/').pop() || 'index.html';
    if (!page.endsWith('.html')) page += '.html';
    if (!PAGE_INIT[page]) page = 'index.html';

    // 'no-cache' asks GitHub whether the file changed; it's only re-downloaded after a sync
    const [, metaResponse] = await Promise.all([
      loadData(PAGE_DATA[page] || DATA_GROUPS),
      fetch('metadata_data.json', { cache: 'no-cache' })
    ]);

    if (!metaResponse.ok) throw new Error(`Could not load metadata_data.json (${metaResponse.status})`);
    const metaData = await metaResponse.json();

    for (let i = 1; i < metaData.values.length; i++) {
      const row = metaData.values[i];
      if (row && row[META_GAME]) {
        const score = parseFloat(row[META_YOSCORE]);
        metaGames.push({
          name: row[META_GAME], releaseYear: row[META_RELEASE_YEAR] || 'Unknown',
          genre: row[META_GENRE] || 'Unknown', developer: row[META_DEVELOPER] || 'Unknown',
          publisher: row[META_PUBLISHER] || 'Unknown', franchise: row[META_SERIES] || 'Unknown',
          score: isNaN(score) ? null : score
        });
        metaScores.set(row[META_GAME], isNaN(score) ? '-' : score);
      }
    }

    _metaRowsByGame = new Map(metaData.values.slice(1).filter(row => row && row[META_GAME]).map(row => [row[META_GAME], row]));
    hydrateEntries();

    setupHoverHistory();

    PAGE_INIT[page]();
    document.body.dataset.loaded = 'true'; // for the test tools: the page is drawn

  } catch (error) {
    console.error("Dashboard Error:", error);
    document.querySelectorAll('.card-content, .dashboard-container').forEach(el => {
      el.innerHTML = `<div class="loading-text" style="color: red; padding: 20px;">
        <h3>Error Loading Dashboard</h3>
        <p>${error.message}</p>
      </div>`;
    });
  } finally {
    document.body.classList.remove('loading');
  }
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const TOOLTIP_INITIAL_ENTRIES = 20;
let _entriesByGame = null;
function getGameEntriesNewestFirst(gameName) {
  if (!_entriesByGame) {
    _entriesByGame = new Map();
    for (let i = rawData.allEntries.length - 1; i >= 0; i--) {
      const e = rawData.allEntries[i];
      if (!_entriesByGame.has(e.game)) _entriesByGame.set(e.game, []);
      _entriesByGame.get(e.game).push(e);
    }
  }
  return _entriesByGame.get(gameName) || [];
}
function tooltipEntryHtml(entry) {
  return `
        <div class="tooltip-entry">
          <div class="tooltip-meta">${formatShortDate(entry.date)} (${entry.date.substring(0,4)}) | ${escapeHTML(entry.system)} | ${entry.time} | <span style="color:${getStatusColor(entry.status)}">${entry.status}</span></div>
          <div class="tooltip-note">${escapeHTML(entry.note)}</div>
        </div>
      `;
}

function gameProfileUrl(gameName) {
  return `game.html?name=${encodeURIComponent(gameName)}`;
}

function setupHoverHistory() {
  const tooltip = document.getElementById('game-tooltip');
  let tooltipTimeout; // The grace-period timer

  // Clicking a game name opens its profile (links keep their own destination)
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('.hover-trigger');
    if (!trigger || trigger.closest('a') || e.defaultPrevented) return;
    const gameName = trigger.getAttribute('data-game');
    if (gameName && rawData.gameNames.includes(gameName)) window.location.href = gameProfileUrl(gameName);
  });

  tooltip.addEventListener('click', (e) => {
    const button = e.target.closest('.tooltip-show-all');
    if (!button) return;
    const rest = getGameEntriesNewestFirst(button.getAttribute('data-game')).slice(TOOLTIP_INITIAL_ENTRIES);
    button.insertAdjacentHTML('beforebegin', rest.map(tooltipEntryHtml).join(''));
    button.remove();
  });

  document.addEventListener('mouseover', (e) => {
    // If hovering over the game name OR the tooltip itself, cancel the closing timer
    if (e.target.classList.contains('hover-trigger') || e.target.closest('#game-tooltip')) {
      clearTimeout(tooltipTimeout);
    }

    // If hovering over a game name, build and show the tooltip
    if (e.target.classList.contains('hover-trigger')) {
      const gameName = e.target.getAttribute('data-game');
      if (!gameName) return;

      // Pages that don't show the log fetch it the first time a game name is hovered
      if (!rawData.allEntries) {
        const target = e.target;
        loadData(['entries']).then(() => {
          if (target.matches(':hover')) target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        }).catch(() => {});
        return;
      }

      const entries = getGameEntriesNewestFirst(gameName);
      if (entries.length === 0) return;

      // Latest entries first; the full history is one click away
      let html = `<h3>${escapeHTML(gameName)} History</h3>`;
      html += entries.slice(0, TOOLTIP_INITIAL_ENTRIES).map(tooltipEntryHtml).join('');
      if (entries.length > TOOLTIP_INITIAL_ENTRIES) {
        html += `<button type="button" class="tooltip-show-all" data-game="${escapeHTML(gameName)}">Show all ${entries.length} entries</button>`;
      }

      tooltip.innerHTML = html;
      tooltip.classList.add('visible');

      // Positioning logic
      const rect = e.target.getBoundingClientRect();
      let top = rect.bottom + window.scrollY + 10;
      let left = rect.left + window.scrollX;

      // Prevent it from flying off the right side of the screen
      if (left + 350 > window.innerWidth) left = window.innerWidth - 370;

      tooltip.style.top = top + 'px';
      tooltip.style.left = left + 'px';
    }
  });

  document.addEventListener('mouseout', (e) => {
    // If the mouse leaves the game name OR leaves the tooltip, start the countdown
    if (e.target.classList.contains('hover-trigger') || e.target.closest('#game-tooltip')) {
      tooltipTimeout = setTimeout(() => {
        tooltip.classList.remove('visible');
      }, 300); // 300ms gives you time to casually move the mouse into the box
    }
  });
}

function milestoneItemHtml(m) {
  return `
  <div class="milestone-item">
    <div class="milestone-date">${formatShortDate(m.date)}/${new Date(m.date).getUTCFullYear()}</div>
    <div class="milestone-detail">${escapeHTML(m.details)}</div>
  </div>
  `;
}

// Accordion Helper
window.toggleAccordion = function(targetClass, toggleRow) {
  const rows = document.querySelectorAll(`.${targetClass}`);
  const icon = toggleRow.querySelector('.toggle-icon');

  let isHidden = true;
  rows.forEach(row => {
    if (row.style.display === 'none') {
      row.style.display = 'table-row';
      isHidden = false;
    } else {
      row.style.display = 'none';
    }
  });

  // Update the text and icon direction based on the state
  if (!isHidden) {
    icon.innerHTML = '▼';
    toggleRow.innerHTML = toggleRow.innerHTML.replace(/Show \d+ Past/, "Hide Past");
  } else {
    icon.innerHTML = '▶';
    toggleRow.innerHTML = toggleRow.innerHTML.replace("Hide Past", `Show ${rows.length} Past`);
  }
};

// --- THEME TOGGLE LOGIC ---
// A saved choice wins; otherwise the device's light/dark setting
function wantsDarkTheme() {
  const saved = localStorage.getItem('yoshi-theme');
  return saved ? saved === 'dark' : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
function setupThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  const systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const apply = isDark => {
    document.body.classList.toggle('dark-theme', isDark);
    btn.textContent = isDark ? '☀️' : '🌙';
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.title = btn.getAttribute('aria-label');
  };

  // Without a saved choice, later changes to the device's setting are followed too
  apply(wantsDarkTheme());
  if (systemDark && systemDark.addEventListener) {
    systemDark.addEventListener('change', e => { if (!localStorage.getItem('yoshi-theme')) apply(e.matches); });
  }

  btn.addEventListener('click', () => {
    const isDark = !document.body.classList.contains('dark-theme');
    localStorage.setItem('yoshi-theme', isDark ? 'dark' : 'light');
    apply(isDark);
  });
}

// Link-friendly ids from list titles ("Top 25 Series Hiatuses" -> "top-25-series-hiatuses"), unique per page
function spotlightSlugs(lists) {
  const used = new Set();
  return lists.map(list => {
    const base = String(list.titleLeft).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'list';
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return slug;
  });
}


// --- SPOTLIGHT MEDALS (the 'podiums' data group) ---
const MEDAL_NAMES = ['', 'gold', 'silver', 'bronze'];

function medalHtml(place, big = false) {
  return place >= 1 && place <= 3
    ? `<span class="medal medal-${MEDAL_NAMES[place]}${big ? ' medal-big' : ''}" title="${['', '1st', '2nd', '3rd'][place]} place">${place}</span>`
    : `<span class="medal medal-none" title="${ordinalText(place)} place">${place || '-'}</span>`;
}
function ordinalText(n) {
  return n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
}

// A year's Spotlight medals, from rawData.metrics.spotlightPodiums (the 'podiums' data group; built by buildListPodium
// in DataAggregator.gs). Rows are [place, name, context, value, start, end, detail, tied, who]. Returns the lists with a
// row that year ({ ...podium, slug, rows }), the medal table for each kind (Map of who → { who, medals: [, gold, silver,
// bronze], lists }) counting each game, series and so on once per list at its best place, the gold/silver/bronze totals
// across every list, and every list's Spotlight slug. null when the podium data isn't loaded.
const MEDAL_KIND_ORDER = ['Games', 'Series', 'Systems', 'Genres', 'Developers', 'Publishers', 'Release Years'];
function spotlightMedals(year) {
  const podiums = rawData.metrics && rawData.metrics.spotlightPodiums;
  if (!podiums) return null;
  const slugs = spotlightSlugs(podiums.map(p => ({ titleLeft: p.t })));
  const lists = podiums.map((p, i) => ({ ...p, slug: slugs[i], rows: (p.y[year] || []).filter(r => r[0] >= 1) })).filter(p => p.rows.length);
  const tables = {}, counts = [0, 0, 0, 0];
  lists.forEach(p => p.rows.forEach(r => { if (r[0] <= 3) counts[r[0]]++; }));
  lists.filter(p => p.k && !p.annual).forEach(p => {
    const best = new Map();
    p.rows.forEach(r => { if (r[8] && r[0] <= 3 && (!best.has(r[8]) || r[0] < best.get(r[8]))) best.set(r[8], r[0]); });
    const table = tables[p.k] || (tables[p.k] = new Map());
    best.forEach((place, who) => {
      const t = table.get(who) || { who, medals: [0, 0, 0, 0], lists: [] };
      t.medals[place]++;
      t.lists.push(`${['', '🥇', '🥈', '🥉'][place]} ${p.t}`);
      table.set(who, t);
    });
  });
  return { podiums, lists, tables, counts, slugs };
}
// A medal table's rows, most golds first, then silvers, then bronzes
function sortedMedalRows(table) {
  return [...table.values()].sort((a, b) => b.medals[1] - a.medals[1] || b.medals[2] - a.medals[2] || b.medals[3] - a.medals[3] || a.who.localeCompare(b.who));
}

// Medals over every year: the career medal table for each kind (each list and year counted once per name, at its best
// place), and each year's leading game. { tables: { kind: Map(who → { who, medals, years: Set }) }, leaders: [{ year, row }] }
function careerMedals() {
  const podiums = rawData.metrics && rawData.metrics.spotlightPodiums;
  if (!podiums) return null;
  const tables = {}, byYear = {};
  podiums.filter(p => p.k && !p.annual).forEach(p => Object.entries(p.y).forEach(([year, rows]) => {
    const best = new Map();
    rows.forEach(r => { if (r[8] && r[0] >= 1 && r[0] <= 3 && (!best.has(r[8]) || r[0] < best.get(r[8]))) best.set(r[8], r[0]); });
    const table = tables[p.k] || (tables[p.k] = new Map());
    best.forEach((place, who) => {
      const t = table.get(who) || { who, medals: [0, 0, 0, 0], years: new Set(), lists: [] };
      t.medals[place]++;
      t.years.add(year);
      table.set(who, t);
      if (p.k === 'Games') {
        const y = byYear[year] || (byYear[year] = new Map());
        const g = y.get(who) || { who, medals: [0, 0, 0, 0], lists: [] };
        g.medals[place]++;
        y.set(who, g);
      }
    });
  }));
  const leaders = Object.keys(byYear).sort().reverse().map(year => ({ year, row: sortedMedalRows(byYear[year])[0], tally: byYear[year] }));
  return { tables, leaders };
}
// Every medal one game won: [{ year, place, list, slug, value }], newest year first, then by place
function gameMedals(game) {
  const podiums = rawData.metrics && rawData.metrics.spotlightPodiums;
  if (!podiums) return null;
  const slugs = spotlightSlugs(podiums.map(p => ({ titleLeft: p.t })));
  const medals = [];
  podiums.forEach((p, i) => {
    if (p.k !== 'Games' || p.annual) return;
    Object.entries(p.y).forEach(([year, rows]) => {
      const mine = rows.filter(r => r[8] === game && r[0] >= 1 && r[0] <= 3).sort((a, b) => a[0] - b[0])[0];
      if (mine) medals.push({ year, place: mine[0], list: p.t, slug: slugs[i], value: mine[3] });
    });
  });
  return medals.sort((a, b) => b.year.localeCompare(a.year) || a.place - b.place || a.list.localeCompare(b.list));
}

// --- MULTIPLAYER PARTNERS ---
// The people with their own multiplayer lists, as set in the Apps Script config: [{ name, noteNames }]
function getPartners() { return rawData.partners || []; }
function isMultiplayerEntry(e) { return e.status === 'Multiplayer' || e.status === 'M-Completed'; }
// Multiplayer sessions whose note mentions the partner (any spelling in noteNames)
function partnerEntries(partner) {
  return rawData.allEntries.filter(e => isMultiplayerEntry(e) && partner.noteNames.some(n => (e.note || '').toUpperCase().includes(n)));
}

// --- SHARED SUMMARIES AND CHARTS ---
// Totals for any set of log entries (oldest first), used by the Compare, Partner and Year in Review pages
function summarizeEntries(entries) {
  const sum = {
    entries, seconds: 0, multiplayerSeconds: 0, sessions: entries.length, days: new Set(), games: new Map(), systems: new Map(),
    genres: new Map(), series: new Map(), byYear: {}, byMonth: {}, byWeekday: [0, 0, 0, 0, 0, 0, 0], longest: null,
    first: entries.length ? entries[0] : null, last: entries.length ? entries[entries.length - 1] : null
  };
  const add = (map, key, sec) => { if (key && key !== 'N/A' && key !== 'ZZNONE') map.set(key, (map.get(key) || 0) + sec); };
  entries.forEach(e => {
    const sec = timeStringToSeconds(e.time), day = e.date.slice(0, 10);
    sum.seconds += sec;
    if (isMultiplayerEntry(e)) sum.multiplayerSeconds += sec;
    sum.days.add(day);
    add(sum.games, e.game, sec); add(sum.systems, e.system, sec); add(sum.genres, e.genre, sec); add(sum.series, e.series, sec);
    sum.byYear[day.slice(0, 4)] = (sum.byYear[day.slice(0, 4)] || 0) + sec;
    sum.byMonth[day.slice(0, 7)] = (sum.byMonth[day.slice(0, 7)] || 0) + sec;
    sum.byWeekday[new Date(e.date).getUTCDay()] += sec;
    if (!sum.longest || sec > sum.longest.sec) sum.longest = { sec, entry: e };
  });
  return sum;
}
// Where a year ranks among every year of the log on each of its totals. A year still in progress is measured
// against the other years up to the same day. Returns { seconds, days, games, newGames, completions, partial },
// each { rank, of, text } with text like "3rd of 21 years".
function yearRankings(year) {
  const today = dataDateKey(), partial = today.startsWith(year) && today.slice(5) < '12-31';
  const cutoff = partial ? today.slice(5) : '12-31';
  const firstSeen = new Map(), years = new Map();
  const yearOf = y => {
    if (!years.has(y)) years.set(y, { seconds: 0, days: new Set(), games: new Set(), newGames: 0, completions: 0 });
    return years.get(y);
  };
  rawData.allEntries.forEach(e => {
    const y = e.date.slice(0, 4), counted = e.date.slice(5, 10) <= cutoff;
    if (!firstSeen.has(e.game)) {
      firstSeen.set(e.game, y);
      if (counted) yearOf(y).newGames++;
    }
    if (!counted) return;
    const t = yearOf(y);
    t.seconds += timeStringToSeconds(e.time);
    t.days.add(e.date.slice(0, 10));
    t.games.add(e.game);
  });
  if (rawData.playthroughHistory) {
    getSortedCompletions('All-Time').forEach(pt => {
      const date = pt.displayDate.toISOString();
      if (date.slice(5, 10) <= cutoff) yearOf(date.slice(0, 4)).completions++;
    });
  }
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
  const all = [...years.values()], result = { partial };
  const value = { seconds: t => t.seconds, days: t => t.days.size, games: t => t.games.size, newGames: t => t.newGames, completions: t => t.completions };
  Object.entries(value).forEach(([key, of]) => {
    const mine = years.has(year) ? of(years.get(year)) : 0;
    const rank = 1 + all.filter(t => of(t) > mine).length;
    result[key] = { rank, of: all.length, text: rank === 1 ? `Best of ${all.length} years` : `${ordinal(rank)} of ${all.length} years` };
  });
  return result;
}
// The rank as a small line under a stat
function yearRankHtml(rank, partial) {
  return `<span class="tf-rank${rank.rank === 1 ? ' tf-rank-best' : ''}">${rank.text}${partial ? ' at this point' : ''}</span>`;
}

// Days since January 1 of the date's own year (0 for January 1), from a "YYYY-MM-DD..." string
function dayOfYear(date) {
  return Math.round((Date.parse(date.slice(0, 10)) - Date.parse(date.slice(0, 4) + '-01-01')) / 86400000);
}
// [[name, seconds], ...] from one of a summary's maps, longest first
function topOfMap(map, limit = 10) { return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit); }
// The longest run of back-to-back days in a set of "YYYY-MM-DD" days: { length, start, end }
function longestDayStreak(days) {
  let best = { length: 0, start: null, end: null }, run = null;
  [...days].sort().forEach(day => {
    const t = Date.parse(day + 'T12:00:00Z');
    run = run && Math.round((t - run.endTime) / 86400000) === 1 ? { ...run, length: run.length + 1, end: day, endTime: t } : { length: 1, start: day, end: day, endTime: t };
    if (run.length > best.length) best = run;
  });
  return best;
}
// A ranked list in the site's list-item style. rows: [{ title, sub, badge, game }]; game makes the title a profile link
function rankedListHtml(rows, emptyText = 'Nothing to show.') {
  if (rows.length === 0) return `<div class="loading-text">${emptyText}</div>`;
  return rows.map((row, i) => `
    <div class="list-item">
      <div class="item-info">
        <span class="item-rank">${row.rank !== undefined ? escapeHTML(String(row.rank)) : `#${i + 1}`}</span>
        <div class="item-text">
          <span class="item-title${row.game ? ' hover-trigger' : ''}"${row.game ? ` data-game="${escapeHTML(row.game)}"` : ''}>${escapeHTML(row.title)}</span>
          ${row.sub ? `<span class="item-sub">${escapeHTML(row.sub)}</span>` : ''}
        </div>
      </div>
      ${row.badge !== undefined ? `<div class="item-badge">${escapeHTML(String(row.badge))}</div>` : ''}
    </div>`).join('');
}
// Line chart. series: [{ label, color, points: [[x, y], ...], width, dashed, opacity }]; xTicks: [[x, label], ...]
// width is the drawing's own width: pass about 600 for a chart in a half-width card so its labels stay readable
function lineChartSvg(series, { xMin = 0, xMax, xTicks = [], yFormat = v => `${Math.round(v)}h`, width = 1000, height = 320 } = {}) {
  const padL = 60, padR = 20, padT = 16, padB = 34;
  const innerW = width - padL - padR, innerH = height - padT - padB;
  const yMax = Math.max(1, ...series.flatMap(s => s.points.map(p => p[1]))) * 1.05;
  const x = v => padL + ((v - xMin) / Math.max(1e-9, xMax - xMin)) * innerW;
  const y = v => padT + innerH - (v / yMax) * innerH;
  let svg = `<svg class="hub-chart" viewBox="0 0 ${width} ${height}">`;
  [0, 0.25, 0.5, 0.75, 1].forEach(f => {
    svg += `<line x1="${padL}" y1="${y(f * yMax)}" x2="${width - padR}" y2="${y(f * yMax)}" stroke="var(--border-table)" />`;
    svg += `<text x="${padL - 8}" y="${y(f * yMax) + 4}" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="var(--text-muted)" text-anchor="end">${yFormat(f * yMax)}</text>`;
  });
  xTicks.forEach(([v, label]) => {
    svg += `<text x="${x(v)}" y="${height - 10}" font-family="Inter, sans-serif" font-size="11" font-weight="700" fill="var(--text-muted)" text-anchor="middle">${escapeHTML(String(label))}</text>`;
  });
  series.forEach(s => {
    if (s.points.length === 0) return;
    const path = s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    svg += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" opacity="${s.opacity || 1}"${s.dashed ? ' stroke-dasharray="6 5"' : ''}><title>${escapeHTML(s.label)}: ${yFormat(s.points[s.points.length - 1][1])}</title></path>`;
  });
  return svg + `</svg>`;
}
function chartLegendHtml(items) {
  return `<div class="chart-legend">${items.map(i => `<span><i style="background: ${i.color};"></i>${escapeHTML(i.label)}</span>`).join('')}</div>`;
}

// --- PHONE CARD LAYOUT FOR SUMMARY TABLES ---
// Gives each cell of a .monthly-table a data-label from its column header(s), e.g. "Active Month · Time",
// so the phone layout in dashboard.css can show every row as a card of label/value pairs.
function labelTableCells(table) {
  const headerRows = [...table.querySelectorAll('thead tr')];
  const labels = [];
  const pending = []; // columns whose group header is waiting for a second-row sub-label
  headerRows.forEach((row, r) => {
    let col = 0;
    [...row.children].forEach(th => {
      const text = th.textContent.trim();
      if (r === 0) {
        const span = th.colSpan || 1;
        for (let k = 0; k < span; k++) {
          labels.push(text);
          if (span > 1 || (th.rowSpan || 1) < headerRows.length) pending.push(labels.length - 1);
        }
      } else {
        const idx = pending[col++];
        if (idx !== undefined) labels[idx] = `${labels[idx]} · ${text}`;
      }
    });
  });
  table.querySelectorAll('tbody tr').forEach(row => {
    let col = 0;
    [...row.children].forEach(td => {
      const span = td.colSpan || 1;
      if (span === 1 && labels[col]) {
        td.setAttribute('data-label', labels[col]);
        if (/details/i.test(labels[col])) clampLongNote(td);
      }
      col += span;
    });
  });
  table.classList.add('has-cell-labels');
}

// Long playthrough notes show two lines, with a button to expand
const NOTE_CLAMP_CHARS = 140;
function clampLongNote(td) {
  if (td.closest('.tf-table')) return; // the Monthly/Yearly summaries show notes in full
  if (td.textContent.trim().length <= NOTE_CLAMP_CHARS) return;
  td.innerHTML = `<div class="note-clamp">${td.innerHTML}</div><button type="button" class="note-toggle">more</button>`;
}
document.addEventListener('click', e => {
  const button = e.target.closest('.note-toggle');
  if (!button) return;
  const expanded = button.previousElementSibling.classList.toggle('expanded');
  button.textContent = expanded ? 'less' : 'more';
});

// Chart and grid hover labels: move native title text into data-tip, shown by one styled tooltip
function convertTitlesToTips(root) {
  root.querySelectorAll('svg title').forEach(t => {
    if (t.parentElement) t.parentElement.setAttribute('data-tip', t.textContent.trim());
    t.remove();
  });
  root.querySelectorAll('main [title]').forEach(el => {
    el.setAttribute('data-tip', el.getAttribute('title'));
    el.removeAttribute('title');
  });
}

function setupChartTips() {
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let hideTimer;
  const place = (x, y) => {
    const rect = tip.getBoundingClientRect();
    const left = Math.min(x + 14, window.innerWidth - rect.width - 8);
    const top = y - rect.height - 12 < 8 ? y + 16 : y - rect.height - 12;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${top}px`;
  };
  const show = (el, x, y) => {
    clearTimeout(hideTimer);
    tip.textContent = el.getAttribute('data-tip');
    tip.hidden = false;
    place(x, y);
  };
  document.addEventListener('pointerover', e => {
    const el = e.target.closest('[data-tip]');
    if (el && e.pointerType !== 'touch') show(el, e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', e => { if (!tip.hidden && e.pointerType !== 'touch') place(e.clientX, e.clientY); });
  document.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]') && e.pointerType !== 'touch') tip.hidden = true; });
  // Touch: a tap shows the tip for a few seconds
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    const el = e.target.closest('[data-tip]');
    if (!el) { tip.hidden = true; return; }
    show(el, e.clientX, e.clientY);
    hideTimer = setTimeout(() => { tip.hidden = true; }, 2500);
  });
  window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
}

// --- SECTION SHARING ---
// Every section (.card) gets a Share button that saves it as a picture, unless it already has its own share card:
// in its header when it has one, otherwise in its top corner. The stat tiles and a game's top card are left out,
// since the page's own share card covers them. js/share.js and the picture library load on first use.
const SECTION_SHARE_SKIP = '.hub-stat-card, .game-hero, .share-dialog';
function addSectionShareButtons() {
  document.querySelectorAll('.card:not([data-section-share])').forEach(card => {
    card.dataset.sectionShare = '';
    if (card.matches(SECTION_SHARE_SKIP) || card.querySelector('#card-actions')) return;
    const header = card.querySelector('.card-header');
    if (header && header.querySelector('.share-btn')) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'share-btn section-share-btn'; button.textContent = 'Share';
    button.title = 'Share this section as a picture';
    if (header) (header.querySelector('h2') || header).appendChild(button);
    else { card.classList.add('has-corner-share'); card.appendChild(button); }
  });
}
const _scriptLoads = {};
function loadScript(src) {
  return _scriptLoads[src] || (_scriptLoads[src] = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src; script.onload = resolve;
    script.onerror = () => { delete _scriptLoads[src]; reject(new Error(`Could not load ${src}`)); };
    document.head.appendChild(script);
  }));
}
// The section's name for the file: its header without the button, or its first heading
function sectionTitle(card) {
  const heading = card.querySelector('.card-header h2, .card-header, h2, h3');
  if (!heading) return document.title.split('|')[0].trim();
  const copy = heading.cloneNode(true);
  copy.querySelectorAll('button, select, input').forEach(el => el.remove());
  return copy.textContent.replace(/\s+/g, ' ').trim() || document.title.split('|')[0].trim();
}
document.addEventListener('click', async e => {
  const button = e.target.closest('.section-share-btn');
  if (!button) return;
  e.preventDefault(); e.stopPropagation();
  const card = button.closest('.card'), label = button.textContent;
  button.disabled = true; button.textContent = 'Making…';
  try {
    await loadScript('js/vendor/html-to-image.js');
    if (typeof showShareImage !== 'function') await loadScript('js/share.js');
    const title = sectionTitle(card);
    showShareImage(await makeSectionImage(card, title), title, true);
    button.textContent = label;
  } catch (error) {
    button.textContent = error.code === 'too-big' ? 'Too long: filter it first' : 'Could not share';
    setTimeout(() => { button.textContent = label; }, 3000);
  } finally { button.disabled = false; }
}, true);

// The site's start-up. The phone app's page (app/index.html) sets YOSHI_APP and starts itself instead.
if (!window.YOSHI_APP) {
  new MutationObserver(() => {
    addSectionShareButtons();
    document.querySelectorAll('table.monthly-table:not(.has-cell-labels)').forEach(labelTableCells);
    convertTitlesToTips(document);
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', setupChartTips);
  if (document.readyState !== 'loading') setupChartTips();

  // Start once the page's other script files (listed after this one) have loaded
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDashboard);
  else initDashboard();
}
