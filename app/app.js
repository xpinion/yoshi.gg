// app.js - The yoshi.gg phone app: its screens, navigation, and keeping the phone's copy of the data fresh.
//
// It lives on yoshi.gg (app/), and the Game Log app downloads it with the site's scripts and data, so a site change
// reaches the phone without a new APK. The site's own scripts (js/*.js) are loaded first, so every number here
// comes from the same code as yoshi.gg. The app draws its own screens for Home, Spotlight, Search, Years, Browse and
// More, and shows the site's other pages inside its frame by calling their PAGE_INIT functions.
//
// Files: the Android side serves its saved copy of the files in app/files.json (code and data together).
// On start and when the app comes back to the front, it asks Android to check yoshi.gg for newer files.

const HAS_ANDROID = typeof window.Android !== 'undefined';
const SITE_URL = 'https://yoshi.gg/';
const RESYNC_MS = 10 * 60 * 1000;     // coming back to the app checks again after this long
const START_RELOAD_MS = 8000;         // new data this soon after start is shown at once; later, a banner offers it

// --- Titles for the site's pages, from its menu ---
const PAGE_TITLES = { index: 'Dashboard', game: 'Game', review: 'Year in Review' };
NAV_GROUPS.forEach(g => (g.links || [[g.label, g.href]]).forEach(([label, href]) => { PAGE_TITLES[href.replace('.html', '')] = PAGE_TITLES[href.replace('.html', '')] || label; }));
PAGE_TITLES.master = 'All Games';

// The More screen: every part of the site, grouped like its menu
const MORE_GROUPS = [
  { label: 'Log', items: [['Queue & Release Calendar', '/p/queue'], ['Shows & Movies', '/p/watch'], ['Monthly', '/p/monthly'], ['Yearly', '/p/yearly'], ['Year in Review', '/years'], ['Timeline', '/p/timeline'], ['On This Day & Log Search', '/p/history'], ['Completions', '/p/completions'], ['All Games', '/p/master']] },
  { label: 'Collections', items: [['Systems', '/browse/system'], ['Franchises', '/browse/series'], ['Genres', '/browse/genre'], ['Release Years', '/browse/releaseYear'], ['Partners', '/browse/partner']] },
  { label: 'Records', items: [['Spotlight', '/spotlight'], ['Spotlight Medals', '/spotlight/medals'], ['Spotlight Races', '/races'], ['Hall of Fame', '/p/halloffame'], ['Milestones', '/p/milestones'], ['Within Reach', '/p/reach'], ['Game of the Year', '/p/goty']] },
  { label: 'Stats', items: [['Analysis', '/p/analysis'], ['Metrics & Heatmaps', '/p/metrics'], ['Ratings', '/p/ratings'], ['Patterns', '/p/patterns'], ['Eras', '/p/eras'], ['Charts', '/p/charts'], ['Compare', '/p/compare'], ['Data Checks', '/p/checks'], ['The Full Dashboard', '/p/index']] }
];
const TABS = [['/home', 'Home', '⌂'], ['/spotlight', 'Spotlight', '★'], ['/search', 'Search', '⌕'], ['/years', 'Years', '◷'], ['/more', 'More', '☰']];
// Inside the Game Log app, a last tab goes back to its logging side
const IN_GAME_LOG = HAS_ANDROID && typeof window.Android.showLog === 'function';
if (IN_GAME_LOG) TABS.push(['@log', 'Game Log', '✎']);

// Links into the site go through the app: game names open the app's game screen
gameProfileUrl = name => `#/game/${encodeURIComponent(name)}`; // eslint-disable-line no-global-assign

// ---------------------------------------------------------------------------------------------------------------
// DATA
// ---------------------------------------------------------------------------------------------------------------
let _metaLoad = null;
// Loads the named data groups (and the Metadata sheet once), the way the site's initDashboard does
function ensureData(groups) {
  if (!_metaLoad) {
    _metaLoad = fetch('metadata_data.json', { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error('The data isn\'t on this phone yet');
      return r.json();
    }).then(metaData => {
      for (let i = 1; i < metaData.values.length; i++) {
        const row = metaData.values[i];
        if (!row || !row[META_GAME]) continue;
        const score = parseFloat(row[META_YOSCORE]);
        metaGames.push({
          name: row[META_GAME], releaseYear: row[META_RELEASE_YEAR] || 'Unknown', genre: row[META_GENRE] || 'Unknown',
          developer: row[META_DEVELOPER] || 'Unknown', publisher: row[META_PUBLISHER] || 'Unknown', franchise: row[META_SERIES] || 'Unknown',
          score: isNaN(score) ? null : score
        });
        metaScores.set(row[META_GAME], isNaN(score) ? '-' : score);
      }
      _metaRowsByGame = new Map(metaData.values.slice(1).filter(row => row && row[META_GAME]).map(row => [row[META_GAME], row]));
      hydrateEntries();
    }).catch(e => { _metaLoad = null; throw e; });
  }
  return Promise.all([_metaLoad, loadData(groups)]).then(() => hydrateEntries());
}

// --- Sync with yoshi.gg ---
const sync = { running: false, startedAt: Date.now(), shown: false, waiting: null };
function startSync(manual = false) {
  if (!HAS_ANDROID || sync.running) return;
  sync.running = true;
  syncStatus(manual ? 'Checking yoshi.gg…' : null);
  window.Android.sync();
}
window.__synced = result => {
  sync.running = false;
  const changed = (result && result.changed) || [];
  if (sync.waiting) { const go = sync.waiting; sync.waiting = null; go(); return; }
  if (!changed.length) { syncStatus('Up to date'); refreshDataInfo(); return; }
  // Data already on screen is replaced by reloading the page (the site's scripts keep their numbers in globals).
  if (!sync.shown || Date.now() - sync.startedAt < START_RELOAD_MS) reloadKeepingPlace();
  else showBanner('New data from yoshi.gg', 'Show it', reloadKeepingPlace);
};
window.__syncFailed = why => {
  sync.running = false;
  if (sync.waiting) { firstRunScreen(why); return; }
  syncStatus(`Couldn't check yoshi.gg: ${why}`);
  refreshDataInfo();
};
window.__resume = () => {
  if (HAS_ANDROID && Date.now() - window.Android.lastChecked() > RESYNC_MS) startSync();
};
function reloadKeepingPlace() {
  saveScroll();
  saveNav();
  location.reload();
}

// ---------------------------------------------------------------------------------------------------------------
// NAVIGATION: a stack of routes kept in sessionStorage, so a reload (new data) lands in the same place
// ---------------------------------------------------------------------------------------------------------------
let nav = [];               // [{ route, scroll }]
let renderToken = 0;

function saveNav() { try { sessionStorage.setItem('yoshi-nav', JSON.stringify(nav)); } catch (e) { /* full */ } }
function saveScroll() { if (nav.length) nav[nav.length - 1].scroll = window.scrollY; }
function currentRoute() { return nav.length ? nav[nav.length - 1].route : '/home'; }

function go(route, { replace = false, reset = false } = {}) {
  route = normalizeRoute(route);
  if (!route) return;
  saveScroll();
  if (reset) nav = [];
  if (replace && nav.length) nav[nav.length - 1] = { route, scroll: 0 };
  else if (!nav.length || nav[nav.length - 1].route !== route) nav.push({ route, scroll: 0 });
  saveNav();
  render();
}
window.__go = route => go(route);

window.__back = () => {
  const overlay = document.querySelector('.story-overlay');
  if (overlay) { overlay.querySelector('.story-close').click(); return true; }
  if (closeSheet()) return true;
  if (nav.length > 1) { nav.pop(); saveNav(); render(true); return true; }
  if (currentRoute() !== '/home') { nav = [{ route: '/home', scroll: 0 }]; saveNav(); render(); return true; }
  return false;
};

// Turns "game.html?name=X", "#/game/X", "spotlight.html#slug" or a yoshi.gg address into an app route
function normalizeRoute(route) {
  if (!route) return null;
  if (route.startsWith('#/')) return route.slice(1);
  if (route.startsWith('/')) return route;
  return siteHrefToRoute(route);
}
function siteHrefToRoute(href) {
  let url;
  try { url = new URL(href, SITE_URL); } catch (e) { return null; }
  if (url.host !== 'yoshi.gg' && url.host !== location.host) return null;
  let page = url.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  const query = url.search.slice(1), hash = decodeURIComponent(url.hash.slice(1));
  const params = new URLSearchParams(query);
  if (page === 'index' && !query && !hash) return '/home';
  if (page === 'game') return `/game/${encodeURIComponent(params.get('name') || '')}`;
  if (page === 'review') return params.get('year') ? `/review/${params.get('year')}` : '/years';
  if (page === 'spotlight') return hash ? `/spotlight/list/${encodeURIComponent(hash)}` : '/spotlight';
  if (page === 'card') return null; // share cards are made on yoshi.gg
  if (page === 'races') return '/races'; // races are recorded and shared on yoshi.gg
  if (!PAGE_INIT[`${page}.html`]) return null;
  return `/p/${page}${query ? `?${query}` : ''}${hash ? `#${encodeURIComponent(hash)}` : ''}`;
}
// Spotlight Races run on yoshi.gg in the phone's browser, which can record the race and share the video
function racesScreen() {
  const url = `${SITE_URL}races.html`;
  screenEl.innerHTML = `<div class="ap-empty"><strong>Spotlight Races</strong>
    <span>Any Spotlight list replayed month by month since January 2006, as a 30, 60 or 90 second video. Save it there and Share sends the video to Discord or anywhere else.</span>
    <a class="ap-btn" href="${url}" id="races-open" target="_blank" rel="noopener">Open Races in the browser</a></div>`;
  document.getElementById('races-open').addEventListener('click', e => {
    if (!HAS_ANDROID) return;
    e.preventDefault();
    window.Android.openSite(url);
  });
}
function siteUrlFor(route) {
  const at = route.search(/[?#]/), path = at === -1 ? route : route.slice(0, at), rest = at === -1 ? '' : route.slice(at);
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'game': return `${SITE_URL}game.html?name=${encodeURIComponent(parts[1])}`;
    case 'review': return `${SITE_URL}review.html?year=${parts[1]}`;
    case 'spotlight': return parts[1] === 'list' ? `${SITE_URL}spotlight.html#${parts[2]}` : `${SITE_URL}spotlight.html`;
    case 'p': return `${SITE_URL}${parts[1] === 'index' ? '' : `${parts[1]}.html`}${rest}`;
    case 'browse': return `${SITE_URL}${{ system: 'systems', series: 'franchise', genre: 'genre', releaseYear: 'releaseyear', partner: 'partner' }[parts[1]]}.html`;
    case 'years': return `${SITE_URL}review.html`;
    case 'races': return `${SITE_URL}races.html`;
    default: return SITE_URL;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// RENDERING
// ---------------------------------------------------------------------------------------------------------------
const screenEl = document.getElementById('screen');
const barTitle = document.getElementById('bar-title');
const barBack = document.getElementById('bar-back');

async function render(restoring = false) {
  const token = ++renderToken;
  const entry = nav[nav.length - 1];
  const route = entry.route;
  const at = route.search(/[?#]/), path = at === -1 ? route : route.slice(0, at), extra = at === -1 ? '' : route.slice(at); // extra: ?query#hash
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const query = extra.startsWith('?') ? extra.slice(1).split('#')[0] : '';
  const hash = extra.includes('#') ? decodeURIComponent(extra.split('#')[1]) : '';

  closeSheet();
  barBack.hidden = nav.length < 2;
  const tabRoute = '/' + (parts[0] === 'p' || parts[0] === 'game' || parts[0] === 'browse' ? (nav[0].route.split('/')[1] || 'home') : parts[0]);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.route === tabRoute || (tabRoute === '/review' && b.dataset.route === '/years')));
  document.body.dataset.screenEl = parts[0] || 'home';
  screenEl.innerHTML = `<div class="ap-loading"><div class="ap-spinner"></div></div>`;
  window.scrollTo(0, 0);
  // The site's scripts read the page address (?name=, #list); give them this screen's
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${hash ? `#${encodeURIComponent(hash)}` : ''}`);

  try {
    switch (parts[0]) {
      case 'home': setTitle('yoshi.gg'); await homeScreen(token); break;
      case 'spotlight':
        if (parts[1] === 'list') await spotlightListScreen(token, parts[2]);
        else await spotlightScreen(token, parts[1] || 'lists', parts[2]);
        break;
      case 'search': setTitle('Search'); await searchScreen(token); break;
      case 'years': setTitle('Years'); await yearsScreen(token); break;
      case 'more': setTitle('More'); moreScreen(); break;
      case 'races': setTitle('Spotlight Races'); racesScreen(); break;
      case 'browse': await browseScreen(token, parts[1]); break;
      case 'game': setTitle(parts[1]); await sitePage(token, 'game', `name=${encodeURIComponent(parts[1])}`, ''); break;
      case 'review': setTitle(`${parts[1]} in Review`); await sitePage(token, 'review', `year=${parts[1]}`, ''); break;
      case 'p': setTitle(PAGE_TITLES[parts[1]] || parts[1]); await sitePage(token, parts[1], query, hash); break;
      default: nav = [{ route: '/home', scroll: 0 }]; saveNav(); return render();
    }
  } catch (error) {
    if (token !== renderToken) return;
    console.error(error);
    screenEl.innerHTML = `<div class="ap-empty"><strong>Couldn't show this</strong><span>${escapeHTML(error.message || String(error))}</span>
      <button type="button" class="ap-btn" data-action="retry">Try again</button></div>`;
    return;
  }
  if (token !== renderToken) return;
  sync.shown = true;
  if (restoring && entry.scroll) requestAnimationFrame(() => window.scrollTo(0, entry.scroll));
  else if (hash && parts[0] === 'p') requestAnimationFrame(() => { const t = document.getElementById(hash); if (t) t.scrollIntoView({ block: 'start' }); });
}
function setTitle(text) { barTitle.textContent = text; document.title = `${text} · yoshi.gg`; }
function stale(token) { return token !== renderToken; }

// A site page's <main> markup, read from its .html file (kept with the rest of the site's files)
const _pageMarkup = new Map();
function pageMarkup(page) {
  if (!_pageMarkup.has(page)) {
    _pageMarkup.set(page, fetch(`${page}.html`, { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(html => { const m = html.match(/<main\b[\s\S]*?<\/main>/); return m ? m[0] : ''; })
      .catch(() => { _pageMarkup.delete(page); return ''; }));
  }
  return _pageMarkup.get(page);
}

// One of the site's pages inside the app
async function sitePage(token, page, query, hash) {
  const init = PAGE_INIT[`${page}.html`];
  if (!init) throw new Error(`No ${page} page`);
  const [markup] = await Promise.all([pageMarkup(page), ensureData(PAGE_DATA[`${page}.html`] || DATA_GROUPS)]);
  if (stale(token)) return;
  screenEl.innerHTML = `<div class="ap-site ap-site-${page}">${markup || `<main class="dashboard-container" id="${page}-page-container"></main>`}</div>`;
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${hash ? `#${encodeURIComponent(hash)}` : ''}`);
  init();
  // The game page sets its own title from the name; use it in the bar when it differs
  if (page === 'game') { const h = screenEl.querySelector('.game-hero h2, h2.page-title'); if (h && !barTitle.textContent) setTitle(h.textContent); }
}

// ---------------------------------------------------------------------------------------------------------------
// SCREENS
// ---------------------------------------------------------------------------------------------------------------
const section = (title, body, { id = '', more = null, cls = '' } = {}) => `
  <section class="ap-section ${cls}"${id ? ` id="${id}"` : ''}>
    ${title ? `<div class="ap-section-head"><h2>${title}</h2>${more ? `<a class="ap-more" href="#${more[1]}">${more[0]} ›</a>` : ''}</div>` : ''}
    <div class="ap-section-body">${body}</div>
  </section>`;

// --- HOME ---
async function homeScreen(token) {
  await ensureData(['entries', 'playthroughs', 'games', 'genres']);
  if (stale(token)) return;
  const today = new Date();
  const year = getDataDate().getFullYear();
  screenEl.innerHTML = `
    <div class="ap-hello">
      <div class="ap-hello-date">Log through ${formatNiceDate(dataDateKey())}</div>
      <div class="ap-hello-sync" id="home-sync">${dataInfoText()}</div>
    </div>
    <div class="ap-site ap-home">
      <section id="index-glance"></section>
      <section id="index-highlight" class="ap-swipe"></section>
      ${section('Now Playing', '<div id="now-playing-list"></div>')}
      ${section('Quick Links', quickLinksHtml(year))}
      ${section(`${year} Pace`, '<div id="year-pace-content"></div>', { more: ['Year in Review', `/review/${year}`] })}
      ${section('Recent Records', '<div id="recent-records-list"><div class="loading-text">Loading…</div></div>', { more: ['Spotlight', '/spotlight/recent'] })}
      ${section(`This Month, Years Ago`, '<div id="throwback-content"></div>')}
      ${section(`On This Day · ${MONTH_NAMES[today.getMonth()]} ${today.getDate()}`, '<div id="on-this-day-list"></div>', { more: ['History', '/p/history'] })}
    </div>`;
  renderIndexGlance();
  renderIndexHighlights();
  renderNowPlaying();
  renderYearPace();
  renderThrowback();
  renderOnThisDay(today.getMonth(), today.getDate(), 'on-this-day-list');
  setupHighlightSwipe();
  ensureData(['milestones']).then(() => { if (!stale(token)) renderRecentRecords(); }).catch(() => {});
}
function quickLinksHtml(year) {
  const links = [['▶', `${year} Story`, `story:${year}`], ['★', 'Spotlight', '/spotlight'], ['🏅', 'Medals', '/spotlight/medals'], ['🎯', 'Within Reach', '/p/reach'],
    ['🏛', 'Hall of Fame', '/p/halloffame'], ['✓', 'Completions', '/p/completions'], ['📅', 'Monthly', '/p/monthly'], ['🎮', 'All Games', '/p/master']];
  return `<div class="ap-quick">${links.map(([icon, label, route]) => route.startsWith('story:')
    ? `<button type="button" class="ap-quick-item" data-story-year="${route.slice(6)}"><span>${icon}</span>${label}</button>`
    : `<a class="ap-quick-item" href="#${route}"><span>${icon}</span>${label}</a>`).join('')}</div>`;
}
// The highlight card: swipe left or right as well as the arrows
function setupHighlightSwipe() {
  const box = document.getElementById('index-highlight');
  if (!box) return;
  let x = null;
  box.addEventListener('touchstart', e => { x = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', e => {
    if (x === null) return;
    const dx = e.changedTouches[0].clientX - x;
    x = null;
    if (Math.abs(dx) < 40) return;
    const button = box.querySelector(`.highlight-nav[data-step="${dx < 0 ? 1 : -1}"]`);
    if (button) button.click();
  });
}

// --- SPOTLIGHT ---
let _spotlightSearch = '';
async function spotlightScreen(token, view, arg) {
  setTitle('Spotlight');
  await ensureData(['lists']);
  if (stale(token)) return;
  const lists = rawData.metrics.top25Lists || [];
  const slugs = spotlightSlugs(lists);
  const views = [['lists', 'Lists'], ['recent', 'Recent'], ['medals', 'Medals'], ['career', 'All-Time Medals']];
  const head = `<div class="ap-segment">${views.map(([id, label]) => `<a href="#/spotlight/${id}" class="${id === view ? 'active' : ''}">${label}</a>`).join('')}</div>`;

  if (view === 'recent') {
    const html = spotlightRecentHtml(lists, slugs);
    screenEl.innerHTML = `${head}<div class="ap-site ap-spot-recent">${html || '<div class="ap-empty"><span>No Spotlight records changed hands in the last 30 days.</span></div>'}</div>`;
    return;
  }
  if (view === 'medals' || view === 'career') {
    await ensureData(['podiums']);
    if (stale(token)) return;
    const years = Object.keys((rawData.metrics.spotlightPodiums[0] || {}).y || {}).sort().reverse();
    const year = years.includes(arg) ? arg : years[0];
    const inProgress = dataDateKey().startsWith(year);
    const yearPicker = view === 'medals' ? `<div class="ap-chips ap-year-chips">${years.map(y => `<a href="#/spotlight/medals/${y}" class="${y === year ? 'active' : ''}">${y}</a>`).join('')}</div>` : '';
    const body = view === 'medals' ? spotlightMedalsHtml(year, inProgress) : careerMedalsHtml(year);
    screenEl.innerHTML = `${head}${yearPicker}<div class="ap-site ap-medals">${body || '<div class="ap-empty"><span>No medals for this year.</span></div>'}</div>`;
    const active = screenEl.querySelector('.ap-year-chips .active');
    if (active) active.scrollIntoView({ inline: 'center', block: 'nearest' });
    return;
  }

  // The directory: a filter, then each category's lists as cards showing the record holder
  const categories = new Map();
  lists.forEach((list, i) => {
    const cat = list.category || 'Other';
    if (!categories.has(cat)) categories.set(cat, []);
    categories.get(cat).push(i);
  });
  const year = String(getDataDate().getFullYear());
  const searchText = lists.map(l => [l.titleLeft, l.titleRight, l.category, ...l.allTime.flat(), ...l.yearly.flat()].join(' ').toLowerCase());
  const card = i => {
    const list = lists[i], top = list.allTime[0] || [];
    const fresh = String(top[5] || '').startsWith(year) || String(top[4] || '').startsWith(year);
    return `<a class="sp-card${fresh ? ' sp-fresh' : ''}" href="#/spotlight/list/${encodeURIComponent(slugs[i])}" data-list="${i}">
      <span class="sp-card-title">${escapeHTML(list.titleLeft)}</span>
      <span class="sp-card-holder">${escapeHTML(String(top[1] || '-'))}${top[2] && top[2] !== '-' ? ` <em>${escapeHTML(String(top[2]))}</em>` : ''}</span>
      <span class="sp-card-value">${escapeHTML(String(top[3] || '-'))}</span>
    </a>`;
  };
  const openCats = JSON.parse(sessionStorage.getItem('yoshi-spot-open') || '[]');
  screenEl.innerHTML = `${head}
    <div class="ap-filter"><input type="search" id="sp-filter" placeholder="Filter ${lists.length} lists: hiatus, Zelda, January…" value="${escapeHTML(_spotlightSearch)}"><span id="sp-count"></span></div>
    <div class="sp-legend"><i></i> record set or extended in ${year}</div>
    ${[...categories.entries()].map(([cat, items]) => `
      <details class="sp-cat" data-cat="${escapeHTML(cat)}"${openCats.includes(cat) ? ' open' : ''}>
        <summary><span>${escapeHTML(cat)}</span><b class="sp-cat-count">${items.length}</b></summary>
        <div class="sp-grid">${items.map(card).join('')}</div>
      </details>`).join('')}`;
  const input = document.getElementById('sp-filter'), count = document.getElementById('sp-count');
  const apply = () => {
    const q = input.value.trim().toLowerCase();
    _spotlightSearch = input.value;
    let shown = 0;
    screenEl.querySelectorAll('.sp-cat').forEach(cat => {
      let visible = 0;
      cat.querySelectorAll('.sp-card').forEach(c => { const hit = !q || searchText[c.dataset.list].includes(q); c.hidden = !hit; if (hit) visible++; });
      cat.hidden = visible === 0;
      cat.querySelector('.sp-cat-count').textContent = visible;
      if (q) cat.open = visible > 0;
      shown += visible;
    });
    count.textContent = q ? `${shown} of ${lists.length}` : '';
  };
  input.addEventListener('input', apply);
  screenEl.querySelectorAll('.sp-cat').forEach(cat => cat.addEventListener('toggle', () => {
    if (input.value.trim()) return;
    const open = [...screenEl.querySelectorAll('.sp-cat[open]')].map(c => c.dataset.cat);
    sessionStorage.setItem('yoshi-spot-open', JSON.stringify(open));
  }));
  if (_spotlightSearch) apply();
}

// One Spotlight list: the record, then All-Time / By Year / Record History / Podiums
const HUB_ROUTE_KINDS = { System: 'system', Series: 'series', Genre: 'genre', 'Release Year': 'releaseYear' };
async function spotlightListScreen(token, slug) {
  await ensureData(['lists']);
  if (stale(token)) return;
  const lists = rawData.metrics.top25Lists || [];
  const slugs = spotlightSlugs(lists);
  const index = slugs.indexOf(slug);
  if (index < 0) { setTitle('Spotlight'); screenEl.innerHTML = `<div class="ap-empty"><strong>That list isn't on Spotlight any more.</strong><a class="ap-btn" href="#/spotlight">All lists</a></div>`; return; }
  const list = lists[index];
  setTitle(list.titleLeft);
  const isGame = list.headersLeft[1] === 'Videogame';
  const hubKind = HUB_ROUTE_KINDS[list.headersLeft[1]];
  const year = String(getDataDate().getFullYear());
  const nameHtml = (name, empty) => {
    const text = escapeHTML(String(name));
    if (empty) return `<span class="sp-muted">${text}</span>`;
    if (isGame && rawData.gameNames.includes(String(name))) return `<span class="hover-trigger" data-game="${text}">${text}</span>`;
    if (hubKind) return `<a href="#/hub/${hubKind}/${encodeURIComponent(String(name))}">${text}</a>`;
    return text;
  };
  const rowHtml = (row, headers, byYear, markCurrent = true) => {
    const [key, name, context, value, start, end, sub, empty] = row;
    const current = markCurrent && !empty && (String(end || '').startsWith(year) || String(key) === year);
    const dates = start || end ? `${escapeHTML(String(start || ''))}${end && end !== start ? ` – ${escapeHTML(String(end))}` : ''}` : '';
    return `<div class="sp-row${current ? ' sp-row-current' : ''}${empty ? ' sp-row-empty' : ''}">
      <div class="sp-rank${byYear ? ' sp-rank-year' : ''}">${escapeHTML(String(key || ''))}</div>
      <div class="sp-main">
        <div class="sp-name">${nameHtml(name || '', empty)}${context ? ` <span class="sp-context">${escapeHTML(String(context))}</span>` : ''}</div>
        ${sub ? `<div class="sp-sub">${escapeHTML(String(sub))}</div>` : ''}
        ${dates ? `<div class="sp-dates">${dates}</div>` : ''}
      </div>
      <div class="sp-value${empty ? ' sp-muted' : ''}">${escapeHTML(String(value || ''))}</div>
    </div>`;
  };
  const top = list.allTime[0] || [];
  const wrp = list.wrp && list.wrp.timeline && list.wrp.timeline.length ? list.wrp : null;
  const since = wrp ? wrp.timeline[wrp.timeline.length - 1].date : null;
  const bestByYear = `<div class="sp-colhead"><span>${escapeHTML(list.titleRight)}</span><span></span><span>${escapeHTML(list.headersRight[3])}</span></div>
      ${list.yearly.map(r => rowHtml(r, list.headersRight, true)).join('')}`;
  const tabs = [['all', 'All-Time'], ['year', 'By Year']].concat(wrp ? [['history', 'Record History']] : []).concat([['podiums', 'Podiums']]);
  const tab = sessionStorage.getItem('yoshi-spot-tab') || 'all';
  const pick = tabs.some(t => t[0] === tab) ? tab : 'all';
  screenEl.innerHTML = `
    <div class="sp-hero">
      <div class="sp-hero-cat">${escapeHTML(list.category)}</div>
      <div class="sp-hero-label">The record</div>
      <div class="sp-hero-name">${nameHtml(top[1] || '-', false)}${top[2] && top[2] !== '-' ? ` <span class="sp-context">${escapeHTML(String(top[2]))}</span>` : ''}</div>
      <div class="sp-hero-value">${escapeHTML(String(top[3] || '-'))}</div>
      ${top[6] ? `<div class="sp-sub">${escapeHTML(String(top[6]))}</div>` : ''}
      <div class="sp-dates">${escapeHTML(String(top[4] || ''))}${top[5] && top[5] !== top[4] ? ` – ${escapeHTML(String(top[5]))}` : ''}${since ? ` · held since ${formatFullDate(since)}` : ''}</div>
    </div>
    <div class="ap-segment sp-tabs">${tabs.map(([id, label]) => `<button type="button" data-tab="${id}" class="${id === pick ? 'active' : ''}">${label}</button>`).join('')}</div>
    <div class="sp-panel" data-panel="all"${pick === 'all' ? '' : ' hidden'}>
      <div class="sp-colhead"><span>${escapeHTML(list.headersLeft[0])}</span><span>${escapeHTML(list.headersLeft[1])}</span><span>${escapeHTML(list.headersLeft[3])}</span></div>
      ${list.allTime.map(r => rowHtml(r, list.headersLeft, false)).join('')}
    </div>
    <div class="sp-panel" data-panel="year"${pick === 'year' ? '' : ' hidden'}>
      ${list.hasYears ? `<div class="ap-chips sp-year-chips"><button type="button" data-spot-year="" class="active">Best by Year</button>${list.yearly.filter(r => r[0] && r[7] !== true).map(r => `<button type="button" data-spot-year="${r[0]}">${r[0]}</button>`).join('')}</div>` : ''}
      <div class="sp-year-rows">${bestByYear}</div>
    </div>
    ${wrp ? `<div class="sp-panel" data-panel="history"${pick === 'history' ? '' : ' hidden'}>${recordHistoryHtml(wrp, isGame)}</div>` : ''}
    <div class="sp-panel" data-panel="podiums"${pick === 'podiums' ? '' : ' hidden'}><div class="ap-loading"><div class="ap-spinner"></div></div></div>
    <div class="ap-row-actions"><button type="button" class="ap-btn ap-btn-quiet" data-share-route>Share link</button></div>`;
  const showTab = id => {
    sessionStorage.setItem('yoshi-spot-tab', id);
    screenEl.querySelectorAll('.sp-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    screenEl.querySelectorAll('.sp-panel').forEach(p => { p.hidden = p.dataset.panel !== id; });
    if (id === 'podiums') fillPodiums(token, list, isGame);
  };
  screenEl.querySelector('.sp-tabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) showTab(b.dataset.tab); });
  if (pick === 'podiums') fillPodiums(token, list, isGame);

  // By Year: each year's best, or the top 25 of the year tapped (spotlightRightSide in js/spotlight.js)
  const chips = screenEl.querySelector('.sp-year-chips'), yearRows = screenEl.querySelector('.sp-year-rows');
  if (chips) chips.addEventListener('click', async e => {
    const chip = e.target.closest('button[data-spot-year]');
    if (!chip) return;
    const picked = chip.dataset.spotYear;
    chips.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === chip));
    if (!picked) { yearRows.innerHTML = bestByYear; return; }
    yearRows.innerHTML = '<div class="ap-loading"><div class="ap-spinner"></div></div>';
    let html;
    try {
      const { headers, rows, more } = await spotlightRightSide(list, picked);
      html = `<div class="sp-colhead"><span>Rank</span><span>Top 25 of ${picked}</span><span>${escapeHTML(headers[3])}</span></div>
        ${rows.map(r => rowHtml(r, headers, false, false)).join('')}
        ${more ? `<div class="sp-tl-note">${more} more tied with the last row</div>` : ''}`;
    } catch (error) { html = `<div class="ap-empty"><span>Could not load ${picked}. Tap it again to retry.</span></div>`; }
    if (chip.classList.contains('active') && !stale(token)) yearRows.innerHTML = html;
  });
}

// The record's line of holders, newest first
function recordHistoryHtml(wrp, isGame) {
  const t = wrp.timeline;
  const name = n => isGame && rawData.gameNames.includes(n) ? `<span class="hover-trigger" data-game="${escapeHTML(n)}">${escapeHTML(n)}</span>` : escapeHTML(String(n));
  const items = [];
  for (let i = t.length - 1; i >= 0; i--) {
    const ev = t[i], current = i === t.length - 1;
    const days = Math.round(((current ? Date.parse(dataDateKey()) : Date.parse(t[i + 1].date)) - Date.parse(ev.date)) / 86400000);
    items.push(`<li class="${current ? 'sp-tl-current' : ''}">
      <div class="sp-tl-date">${formatFullDate(ev.date)}${current ? ' · now' : ''}</div>
      <div class="sp-tl-name">${name(ev.champion)}</div>
      <div class="sp-tl-sub">${i === 0 ? 'First holder' : `Took it from ${escapeHTML(String(ev.dethroned || '-'))}`} at <b>${escapeHTML(String(ev.takeoverValue))}</b>${current ? `, now <b>${escapeHTML(String(wrp.val))}</b>` : ev.peakValue ? `, raised to <b>${escapeHTML(String(ev.peakValue))}</b>` : ''}</div>
      <div class="sp-tl-held">held ${days.toLocaleString()} day${days === 1 ? '' : 's'}${current ? ' so far' : ''}</div>
    </li>`);
  }
  return `<div class="sp-tl-note">${t.length} holder${t.length === 1 ? '' : 's'} since ${formatFullDate(t[0].date)}</div><ol class="sp-timeline">${items.join('')}</ol>`;
}

// Every year's top three on this list, from the medal data
async function fillPodiums(token, list, isGame) {
  const panel = screenEl.querySelector('.sp-panel[data-panel="podiums"]');
  if (!panel || panel.dataset.filled) return;
  await ensureData(['podiums']);
  if (stale(token)) return;
  const p = (rawData.metrics.spotlightPodiums || []).find(x => x.t === list.titleLeft);
  panel.dataset.filled = '1';
  if (!p) { panel.innerHTML = '<div class="ap-empty"><span>No podiums for this list.</span></div>'; return; }
  const name = r => {
    const who = r[8] || r[1];
    return isGame && r[8] && rawData.gameNames.includes(r[8]) ? `<span class="hover-trigger" data-game="${escapeHTML(r[8])}">${escapeHTML(r[1])}</span>` : escapeHTML(String(who || r[1]));
  };
  const years = Object.keys(p.y).sort().reverse();
  panel.innerHTML = `<div class="sp-tl-note">${p.annual ? `Where each year placed among all ${p.n} years.` : 'The top three of each year.'} Tap a year for its medals.</div>` +
    years.map(y => {
      const rows = p.y[y].filter(r => r[0] >= 1).slice(0, p.annual ? 1 : 3);
      if (!rows.length) return '';
      return `<div class="sp-podium"><a class="sp-podium-year" href="#/spotlight/medals/${y}">${y}</a><div class="sp-podium-rows">${rows.map(r => `
        <div class="sp-podium-row">${medalHtml(r[0])}<div class="sp-main"><div class="sp-name">${p.annual ? `${ordinalText(r[0])} of ${p.n} years` : name(r)}${r[2] && !p.annual ? ` <span class="sp-context">${escapeHTML(String(r[2]))}</span>` : ''}</div>${p.annual && (r[6] || r[1]) ? `<div class="sp-sub">${escapeHTML(String(r[6] || r[1]))}</div>` : ''}</div><div class="sp-value">${escapeHTML(String(r[3]))}</div></div>`).join('')}</div></div>`;
    }).join('');
}

// --- SEARCH: games, systems, franchises, genres, release years, partners, Spotlight lists, years and pages ---
let _searchText = '';
async function searchScreen(token) {
  await ensureData(['entries', 'lists']);
  if (stale(token)) return;
  const totals = hubTotals();
  const lists = rawData.metrics.top25Lists || [], slugs = spotlightSlugs(lists);
  const gameSec = new Map(Object.entries(rawData.metrics.allTimeGameStats || {}).map(([g, s]) => [g, s.totalSeconds]));
  const pool = [];
  rawData.gameNames.forEach(g => pool.push({ kind: 'Games', label: g, sub: formatTime(gameSec.get(g) || 0), route: `/game/${encodeURIComponent(g)}`, weight: gameSec.get(g) || 0 }));
  [['system', 'Systems'], ['series', 'Franchises'], ['genre', 'Genres'], ['releaseYear', 'Release Years']].forEach(([key, kind]) =>
    totals[key].forEach((v, name) => pool.push({ kind, label: name, sub: `${formatTime(v.seconds)} · ${v.games.size} game${v.games.size === 1 ? '' : 's'}`, route: `/hub/${key}/${encodeURIComponent(name)}`, weight: v.seconds })));
  getPartners().forEach(p => pool.push({ kind: 'Partners', label: p.name, sub: 'Played with', route: `/p/partner?name=${encodeURIComponent(p.name)}`, weight: 1 }));
  lists.forEach((l, i) => pool.push({ kind: 'Spotlight', label: l.titleLeft, sub: `${l.category} · record: ${(l.allTime[0] || [])[1] || '-'}`, route: `/spotlight/list/${encodeURIComponent(slugs[i])}`, weight: 0 }));
  MORE_GROUPS.forEach(g => g.items.forEach(([label, route]) => pool.push({ kind: 'Pages', label, sub: g.label, route, weight: 0 })));
  const KIND_ORDER = ['Games', 'Spotlight', 'Franchises', 'Systems', 'Genres', 'Release Years', 'Partners', 'Pages'];

  screenEl.innerHTML = `
    <div class="ap-filter ap-search-box"><input type="search" id="ap-search" placeholder="Games, series, systems, Spotlight lists…" value="${escapeHTML(_searchText)}" autocomplete="off"></div>
    <div id="ap-results"></div>`;
  const input = document.getElementById('ap-search'), out = document.getElementById('ap-results');
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    _searchText = input.value;
    if (!q) {
      const recent = JSON.parse(localStorage.getItem('yoshi-recent') || '[]');
      out.innerHTML = recent.length
        ? `<div class="ap-result-group"><h3>Recently opened</h3>${recent.map(r => resultHtml(r)).join('')}</div>`
        : '<div class="ap-empty"><span>Type a game, a series, a system, a genre, a year, or part of a Spotlight list\'s name.</span></div>';
      return;
    }
    // The site search's matching (js/core.js); its guesses at a typo only show when nothing really matches
    const folded = searchFold(q), scored = pool.map(p => ({ ...p, score: searchScore(folded, p.label) })).filter(p => p.score);
    const real = scored.filter(p => p.score > 20), hits = real.length ? real : scored;
    if (/^(19|20)\d\d$/.test(q)) hits.unshift({ kind: 'Years', label: `${q} in Review`, sub: 'The year\'s story and summary', route: `/review/${q}`, score: 101 });
    const groups = new Map();
    hits.sort((a, b) => b.score - a.score || b.weight - a.weight || a.label.localeCompare(b.label)).forEach(h => {
      if (!groups.has(h.kind)) groups.set(h.kind, []);
      groups.get(h.kind).push(h);
    });
    out.innerHTML = hits.length ? ['Years', ...KIND_ORDER].filter(k => groups.has(k)).map(k => {
      const rows = groups.get(k);
      return `<div class="ap-result-group"><h3>${k} <span>${rows.length}</span></h3>${rows.slice(0, k === 'Games' ? 40 : 12).map(r => resultHtml(r)).join('')}${rows.length > (k === 'Games' ? 40 : 12) ? `<div class="ap-result-more">and ${rows.length - (k === 'Games' ? 40 : 12)} more: type more of the name</div>` : ''}</div>`;
    }).join('') : `<div class="ap-empty"><span>Nothing matches "${escapeHTML(input.value)}".</span><a class="ap-btn ap-btn-quiet" href="#/p/history">Search the log's notes instead</a></div>`;
  };
  input.addEventListener('input', draw);
  draw();
  if (!_searchText) setTimeout(() => input.focus(), 50);
}
function resultHtml(r) {
  return `<a class="ap-result" href="#${r.route}" data-remember='${escapeHTML(JSON.stringify({ kind: r.kind, label: r.label, sub: r.sub, route: r.route }))}'>
    <span class="ap-result-label">${escapeHTML(r.label)}</span><span class="ap-result-sub">${escapeHTML(r.kind === 'Games' || !r.sub ? r.sub || '' : r.sub)}</span></a>`;
}
function rememberResult(data) {
  try {
    const item = JSON.parse(data);
    const recent = JSON.parse(localStorage.getItem('yoshi-recent') || '[]').filter(r => r.route !== item.route);
    recent.unshift(item);
    localStorage.setItem('yoshi-recent', JSON.stringify(recent.slice(0, 12)));
  } catch (e) { /* nothing to remember */ }
}

// Totals for every system, series, genre and release year: Map name → { seconds, games: Set, last }
let _hubTotals = null;
function hubTotals() {
  if (_hubTotals) return _hubTotals;
  const out = { system: new Map(), series: new Map(), genre: new Map(), releaseYear: new Map() };
  rawData.allEntries.forEach(e => {
    const sec = timeStringToSeconds(e.time);
    Object.keys(out).forEach(key => {
      const v = e[key];
      if (!v || v === 'N/A' || v === 'ZZNONE' || v === 'Unknown') return;
      const t = out[key].get(String(v)) || { seconds: 0, games: new Set(), first: e.date, last: e.date };
      t.seconds += sec; t.games.add(e.game); t.last = e.date;
      out[key].set(String(v), t);
    });
  });
  return (_hubTotals = out);
}

// --- BROWSE: every system, franchise, genre or release year, then its hub page ---
const BROWSE = {
  system: { title: 'Systems', page: 'systems' }, series: { title: 'Franchises', page: 'franchise' },
  genre: { title: 'Genres', page: 'genre' }, releaseYear: { title: 'Release Years', page: 'releaseyear' }
};
async function browseScreen(token, kind) {
  if (kind === 'partner') {
    setTitle('Partners');
    await ensureData(['entries']);
    if (stale(token)) return;
    const rows = getPartners().map(p => ({ p, sum: summarizeEntries(partnerEntries(p)) }));
    screenEl.innerHTML = `<div class="ap-list">${rows.map(({ p, sum }) => `<a class="ap-list-row" href="#/p/partner?name=${encodeURIComponent(p.name)}">
      <span class="ap-list-main"><b>${escapeHTML(p.name)}</b><em>${sum.days.size} days · ${sum.games.size} games · since ${sum.first ? formatFullDate(sum.first.date) : '-'}</em></span><span class="ap-pill">${formatTime(sum.seconds)}</span></a>`).join('')}</div>`;
    return;
  }
  const b = BROWSE[kind];
  if (!b) throw new Error('Nothing to browse here');
  setTitle(b.title);
  await ensureData(['entries']);
  if (stale(token)) return;
  const totals = [...hubTotals()[kind].entries()];
  const sort = sessionStorage.getItem(`yoshi-browse-${kind}`) || (kind === 'releaseYear' ? 'name' : 'time');
  const sorters = { time: (a, b) => b[1].seconds - a[1].seconds, games: (a, b) => b[1].games.size - a[1].games.size || b[1].seconds - a[1].seconds, recent: (a, b) => b[1].last.localeCompare(a[1].last), name: (a, b) => kind === 'releaseYear' ? b[0].localeCompare(a[0]) : a[0].localeCompare(b[0]) };
  totals.sort(sorters[sort]);
  const max = Math.max(...totals.map(t => t[1].seconds), 1);
  screenEl.innerHTML = `
    <div class="ap-filter"><input type="search" id="browse-filter" placeholder="Filter ${totals.length} ${b.title.toLowerCase()}"></div>
    <div class="ap-chips">${[['time', 'Most played'], ['games', 'Most games'], ['recent', 'Recently played'], ['name', kind === 'releaseYear' ? 'Newest' : 'A–Z']].map(([id, label]) => `<button type="button" data-sort="${id}" class="${id === sort ? 'active' : ''}">${label}</button>`).join('')}</div>
    <div class="ap-list">${totals.map(([name, t], i) => `<a class="ap-list-row" href="#/hub/${kind}/${encodeURIComponent(name)}" data-name="${escapeHTML(name.toLowerCase())}">
      <span class="ap-list-rank">${sort === 'name' ? '' : i + 1}</span>
      <span class="ap-list-main"><b>${escapeHTML(name)}</b><em>${t.games.size} game${t.games.size === 1 ? '' : 's'} · last played ${formatFullDate(t.last)}</em><i class="ap-bar" style="width: ${(t.seconds / max * 100).toFixed(1)}%"></i></span>
      <span class="ap-pill">${formatTime(t.seconds)}</span></a>`).join('')}</div>`;
  screenEl.querySelector('.ap-chips').addEventListener('click', e => {
    const btn = e.target.closest('[data-sort]');
    if (!btn) return;
    sessionStorage.setItem(`yoshi-browse-${kind}`, btn.dataset.sort);
    render();
  });
  const filter = document.getElementById('browse-filter');
  filter.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    screenEl.querySelectorAll('.ap-list-row').forEach(r => { r.hidden = q && !r.dataset.name.includes(q); });
  });
}
// A hub page (Systems, Franchise, Genre, Release Year) opened at one item
function hubRoute(kind, name) { return `/p/${BROWSE[kind].page}?item=${encodeURIComponent(name)}`; }

// --- YEARS: every year of the log, each with its story and its Year in Review ---
async function yearsScreen(token) {
  await ensureData(['entries', 'playthroughs']);
  if (stale(token)) return;
  const byYear = new Map();
  rawData.allEntries.forEach(e => {
    const y = e.date.slice(0, 4);
    const t = byYear.get(y) || { seconds: 0, games: new Map(), days: new Set() };
    const sec = timeStringToSeconds(e.time);
    t.seconds += sec; t.days.add(e.date.slice(0, 10)); t.games.set(e.game, (t.games.get(e.game) || 0) + sec);
    byYear.set(y, t);
  });
  const done = {};
  getSortedCompletions('All-Time').forEach(pt => { const y = String(pt.displayDate.getUTCFullYear()); done[y] = (done[y] || 0) + 1; });
  const years = [...byYear.keys()].sort().reverse();
  const max = Math.max(...[...byYear.values()].map(t => t.seconds));
  screenEl.innerHTML = `
    <div class="ap-note">Tap ▶ for a year's story, or the year for everything about it.</div>
    <div class="ap-years">${years.map(y => {
      const t = byYear.get(y), [top] = topOfMap(t.games, 1);
      return `<div class="ap-year">
        <a class="ap-year-main" href="#/review/${y}">
          <span class="ap-year-num">${y}</span>
          <span class="ap-year-stats"><b>${formatTime(t.seconds)}</b> · ${t.games.size} games · ${done[y] || 0} finished</span>
          <span class="ap-year-top">${top ? escapeHTML(top[0]) : ''}</span>
          <i class="ap-bar" style="width: ${(t.seconds / max * 100).toFixed(1)}%"></i>
        </a>
        <button type="button" class="ap-year-play" data-story-year="${y}" aria-label="Play the ${y} story">▶</button>
      </div>`;
    }).join('')}</div>
    <div class="ap-row-actions"><a class="ap-btn ap-btn-quiet" href="#/p/yearly">Yearly archive</a><a class="ap-btn ap-btn-quiet" href="#/p/monthly">Monthly archive</a></div>`;
}
async function playStory(year) {
  await ensureData(['entries', 'playthroughs', 'milestones', 'podiums']);
  openYearStory(String(year));
}

// --- MORE ---
function moreScreen() {
  screenEl.innerHTML = `
    ${MORE_GROUPS.map(g => `<div class="ap-more-group"><h3>${g.label}</h3><div class="ap-more-grid">${g.items.map(([label, route]) => `<a href="#${route}">${escapeHTML(label)}</a>`).join('')}</div></div>`).join('')}
    <div class="ap-more-group"><h3>App</h3>
      <div class="ap-settings">
        <div class="ap-setting"><span>Data</span><span id="more-sync">${dataInfoText()}</span></div>
        <button type="button" class="ap-btn" data-action="sync">Check yoshi.gg now</button>
        <div class="ap-setting"><span>Theme</span><span class="ap-chips ap-theme">${['system', 'light', 'dark'].map(t => `<button type="button" data-theme="${t}" class="${themeChoice() === t ? 'active' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</span></div>
        ${HAS_ANDROID ? '<button type="button" class="ap-btn ap-btn-quiet" data-action="gamelog">Open Game Log</button>' : ''}
        <button type="button" class="ap-btn ap-btn-quiet" data-action="site">Open yoshi.gg in the browser</button>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------------------------------------------
// DATA STATUS, THEME, SHEET, BANNER
// ---------------------------------------------------------------------------------------------------------------
function agoText(ms) {
  if (!ms) return 'never';
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}
function dataInfoText() {
  if (!HAS_ANDROID) return 'Reading the files next to this page';
  return `Checked ${agoText(window.Android.lastChecked())} · new data ${agoText(window.Android.lastChanged())}`;
}
function refreshDataInfo() {
  ['home-sync', 'more-sync'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = dataInfoText(); });
}
function syncStatus(text) {
  if (text) showToast(text);
}
function formatNiceDate(key) {
  return new Date(key + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function themeChoice() { return localStorage.getItem('yoshi-theme') || 'system'; }
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const choice = themeChoice();
  const dark = choice === 'dark' || (choice === 'system' && systemDark.matches);
  document.body.classList.toggle('dark-theme', dark);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#121212' : '#f4f5f7';
}
systemDark.addEventListener('change', applyTheme);

let toastTimer = null;
function showToast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
function showBanner(text, action, onTap) {
  const b = document.getElementById('banner');
  b.innerHTML = `<span>${escapeHTML(text)}</span><button type="button">${escapeHTML(action)}</button>`;
  b.hidden = false;
  b.querySelector('button').onclick = () => { b.hidden = true; onTap(); };
}

// The ⋯ menu: share, open in the browser, Game Log
function openSheet() {
  const route = currentRoute();
  const sheet = document.getElementById('sheet');
  const game = route.startsWith('/game/') ? decodeURIComponent(route.split('/')[2]) : null;
  sheet.innerHTML = `<div class="ap-sheet-panel">
    ${HAS_ANDROID ? '<button type="button" data-action="share">Share a link to this page</button>' : ''}
    <button type="button" data-action="open-site">Open this page on yoshi.gg</button>
    ${game ? `<button type="button" data-action="card">Make a share card for ${escapeHTML(game)}</button><button type="button" data-action="log-card">Share every session of ${escapeHTML(game)}</button>` : ''}
    ${HAS_ANDROID ? '<button type="button" data-action="gamelog">Open Game Log</button>' : ''}
    <button type="button" data-action="sync">Check for new data</button>
    <button type="button" data-action="close" class="ap-sheet-cancel">Cancel</button>
  </div>`;
  sheet.hidden = false;
}
function closeSheet() {
  const sheet = document.getElementById('sheet');
  if (sheet.hidden) return false;
  sheet.hidden = true;
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// TAPS
// ---------------------------------------------------------------------------------------------------------------
document.addEventListener('click', e => {
  const actionEl = e.target.closest('[data-action]');
  if (actionEl) {
    const route = currentRoute();
    switch (actionEl.dataset.action) {
      case 'retry': render(); break;
      case 'sync': closeSheet(); startSync(true); break;
      case 'gamelog': closeSheet(); if (IN_GAME_LOG) window.Android.showLog(); else if (!window.Android.openGameLog()) showToast('Game Log isn\'t installed'); break;
      case 'site': window.Android ? window.Android.openSite(SITE_URL) : window.open(SITE_URL); break;
      case 'share': closeSheet(); window.Android.shareLink(document.title, siteUrlFor(route)); break;
      case 'open-site': closeSheet(); HAS_ANDROID ? window.Android.openSite(siteUrlFor(route)) : window.open(siteUrlFor(route)); break;
      case 'card': case 'log-card': { closeSheet(); const url = `${SITE_URL}card.html?game=${encodeURIComponent(decodeURIComponent(route.split('/')[2]))}${actionEl.dataset.action === 'log-card' ? '&size=log' : ''}`; HAS_ANDROID ? window.Android.openSite(url) : window.open(url); break; }
      case 'close': closeSheet(); break;
    }
    return;
  }
  if (e.target.closest('[data-share-route]')) { const url = siteUrlFor(currentRoute()); HAS_ANDROID ? window.Android.shareLink(document.title, url) : window.open(url); return; }
  const themeBtn = e.target.closest('[data-theme]');
  if (themeBtn) {
    localStorage.setItem('yoshi-theme', themeBtn.dataset.theme);
    applyTheme();
    themeBtn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === themeBtn));
    return;
  }
  const story = e.target.closest('[data-story-year]');
  if (story) { playStory(story.dataset.storyYear); return; }
  if (e.target.id === 'sheet') { closeSheet(); return; }

  // A game name anywhere (the site marks them .hover-trigger) opens its profile
  const trigger = e.target.closest('.hover-trigger[data-game]');
  if (trigger && !trigger.closest('a')) {
    const name = trigger.getAttribute('data-game');
    if (rawData && rawData.gameNames && rawData.gameNames.includes(name)) { e.preventDefault(); closeStory(); go(`/game/${encodeURIComponent(name)}`); }
    return;
  }

  const link = e.target.closest('a[href]');
  if (!link || e.defaultPrevented) return;
  const href = link.getAttribute('href');
  if (link.dataset.remember) rememberResult(link.dataset.remember);
  if (href.startsWith('#/')) {
    e.preventDefault();
    closeStory();
    const route = href.slice(1);
    const hub = route.match(/^\/hub\/([^/]+)\/(.+)$/);
    go(hub ? hubRoute(hub[1], decodeURIComponent(hub[2])) : route);
    return;
  }
  if (href.startsWith('#')) {
    // A jump within the page; on the Spotlight screens, "#slug" is a list
    e.preventDefault();
    const id = decodeURIComponent(href.slice(1));
    const target = id && document.getElementById(id);
    if (target && screenEl.contains(target)) { if (target.tagName === 'DETAILS') target.open = true; target.scrollIntoView({ block: 'start' }); return; }
    if (rawData && rawData.metrics && rawData.metrics.top25Lists && spotlightSlugs(rawData.metrics.top25Lists).includes(id)) go(`/spotlight/list/${encodeURIComponent(id)}`);
    return;
  }
  e.preventDefault();
  closeStory();
  const route = siteHrefToRoute(href);
  if (route) { go(route); return; }
  let url;
  try { url = new URL(href, SITE_URL); } catch (err) { return; }
  if (url.host === 'yoshi.gg') HAS_ANDROID ? window.Android.openSite(url.href) : window.open(url.href);
}, true);

function closeStory() {
  const overlay = document.querySelector('.story-overlay');
  if (overlay) overlay.querySelector('.story-close').click();
}

// A site script that sets location.href = gameProfileUrl(...) lands here
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#/')) go(location.hash.slice(1));
});

document.getElementById('tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-route]');
  if (!b) return;
  if (b.dataset.route === '@log') { window.Android.showLog(); return; }
  if (currentRoute() === b.dataset.route && nav.length === 1) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  go(b.dataset.route, { reset: true });
});
barBack.addEventListener('click', () => window.__back());
document.getElementById('bar-menu').addEventListener('click', openSheet);

// ---------------------------------------------------------------------------------------------------------------
// START
// ---------------------------------------------------------------------------------------------------------------
// The site's chart tips and phone table labels, without its share buttons
new MutationObserver(() => {
  document.querySelectorAll('table.monthly-table:not(.has-cell-labels)').forEach(labelTableCells);
  convertTitlesToTips(screenEl);
}).observe(screenEl, { childList: true, subtree: true });
setupChartTips();

function firstRunScreen(error) {
  setTitle('yoshi.gg');
  screenEl.innerHTML = error
    ? `<div class="ap-empty"><strong>Couldn't download the data</strong><span>${escapeHTML(error)}</span><span>The app needs to reach yoshi.gg once. After that it works offline.</span><button type="button" class="ap-btn" id="first-retry">Try again</button></div>`
    : `<div class="ap-empty"><div class="ap-spinner"></div><strong>Getting the log from yoshi.gg</strong><span>About 10 MB, once. After this, only files that changed are downloaded.</span></div>`;
  const retry = document.getElementById('first-retry');
  if (retry) retry.addEventListener('click', () => { firstRunScreen(); sync.waiting = () => location.reload(); startSync(); });
}

function start() {
  document.getElementById('tabs').innerHTML = TABS.map(([route, label, icon]) => `<button type="button" data-route="${route}"><span>${icon}</span>${label}</button>`).join('');
  applyTheme();
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('yoshi-nav')); } catch (e) { /* none */ }
  const asked = location.hash.startsWith('#/') ? location.hash.slice(1) : null;
  nav = asked ? [{ route: '/home', scroll: 0 }, { route: normalizeRoute(asked) || '/home', scroll: 0 }] : (Array.isArray(saved) && saved.length ? saved : [{ route: '/home', scroll: 0 }]);
  if (nav.length > 1 && nav[0].route === nav[1].route) nav.shift();
  saveNav();
  if (HAS_ANDROID && !window.Android.hasData()) {
    firstRunScreen();
    sync.waiting = () => location.reload();
    startSync();
    return;
  }
  render(true);
  if (HAS_ANDROID && Date.now() - window.Android.lastChecked() > 60 * 1000) startSync();
}
start();
