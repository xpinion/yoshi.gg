// --- WATCH: shows and movies (data/watch.json, written by each sync from Watch.gs) ---
// Kept apart from the videogame log: nothing here counts toward its hours, streaks or completions.

const WATCH_HISTORY_SHOWN = 40;
let watchHistoryAll = false;

const watchDayNumber = date => { const [y, m, d] = date.split('/').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
function watchToday() {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}
const watchPlural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
function watchShortDate(date) {
  const [y, m, d] = date.split('/').map(Number);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${d}, ${y}`;
}
// "Enzo & Mallory" → ["Enzo", "Mallory"]; nobody → ["Just me"]
function watchPeople(text) {
  const names = String(text || '').split(/\s*(?:&|,|\band\b)\s*/i).filter(Boolean);
  return names.length ? names : ['Just me'];
}
// Posters come straight from TVmaze and TMDB; anything else in the data is ignored
function watchPosterHtml(title) {
  return /^https:\/\/(static\.tvmaze\.com|image\.tmdb\.org)\//.test(title.poster || '')
    ? `<img class="watch-poster" src="${escapeHTML(title.poster)}" alt="" loading="lazy">`
    : `<div class="watch-poster watch-poster-none" aria-hidden="true">${title.type === 'Movie' ? '🎬' : '📺'}</div>`;
}
const watchRewatchTag = title => title.rewatch ? '<span class="queue-tag queue-tag-partner">Rewatch</span>' : '';

function watchTitleCard(title, line) {
  return `
    <div class="watch-title">
      ${watchPosterHtml(title)}
      <div class="watch-title-text">
        <span class="item-title">${escapeHTML(title.title)}</span>
        <span class="item-sub">${escapeHTML([title.type, title.year].filter(Boolean).join(' · '))}</span>
        ${line ? `<span class="item-sub">${escapeHTML(line)}</span>` : ''}
        ${title.lastWith ? `<span class="item-sub">with ${escapeHTML(title.lastWith)}</span>` : ''}
        ${watchRewatchTag(title)}
      </div>
    </div>`;
}
const watchEpisode = next => `S${next.s} E${next.e}${next.title ? ` · ${next.title}` : ''}`;

// Titles by who they're watched with: Self, one person, then people together
function watchGroups(titles) {
  const groups = new Map();
  titles.forEach(t => {
    const names = t.with ? watchPeople(t.with).sort() : [], name = names.join(' & ') || 'Self';
    if (!groups.has(name)) groups.set(name, { name, size: names.length, titles: [] });
    groups.get(name).titles.push(t);
  });
  const partners = ((rawData && rawData.partners) || []).map(p => p.name), place = g => partners.includes(g.name) ? partners.indexOf(g.name) : partners.length;
  return [...groups.values()].sort((a, b) => a.size - b.size || place(a) - place(b) || a.name.localeCompare(b.name));
}

// Everything finished with a date: movies, and each season of a show, latest first
function watchFinished(titles) {
  const done = [];
  titles.forEach(t => {
    if (t.type === 'Movie') { if (t.state === 'finished' && t.date) done.push({ t, date: t.date, what: 'Movie' }); }
    else t.seasons.filter(s => s.date).forEach(s => done.push({ t, date: s.date, what: `Season ${s.s}`, season: s.s }));
  });
  return done.sort((a, b) => b.date.localeCompare(a.date) || a.t.title.localeCompare(b.t.title) || (b.season || 0) - (a.season || 0));
}

// Episodes and movies by person. A sitting with two people counts for both; a movie counts once per person.
function watchByPerson(titles, log) {
  const byId = new Map(titles.map(t => [t.id, t])), people = new Map();
  log.forEach(e => {
    const title = byId.get(e.id);
    if (!title || (e.event !== 'Watched' && !(title.type === 'Movie' && e.event === 'Finished'))) return;
    watchPeople(e.with).forEach(name => {
      if (!people.has(name)) people.set(name, { name, episodes: 0, movies: new Set(), shows: new Set() });
      const p = people.get(name);
      if (title.type === 'Movie') p.movies.add(e.id); else { p.episodes += e.count; p.shows.add(e.id); }
    });
  });
  return [...people.values()].sort((a, b) => b.episodes + b.movies.size - a.episodes - a.movies.size || a.name.localeCompare(b.name));
}

function watchHistoryHtml(titles, log) {
  const byId = new Map(titles.map(t => [t.id, t]));
  // Latest day first; within a day, the last one logged first
  const rows = log.map((e, i) => ({ e, i })).filter(({ e }) => byId.has(e.id)).sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i).map(({ e }) => e);
  const shown = watchHistoryAll ? rows : rows.slice(0, WATCH_HISTORY_SHOWN);
  const days = new Map();
  shown.forEach(e => { if (!days.has(e.date)) days.set(e.date, []); days.get(e.date).push(e); });
  return [...days].map(([date, entries]) => `
    <h3 class="queue-month">${escapeHTML(watchShortDate(date))}</h3>
    ${entries.map(e => `
      <div class="list-item">
        <div class="item-info"><div class="item-text">
          <span class="item-title">${escapeHTML(byId.get(e.id).title)}</span>
          <span class="item-sub">${escapeHTML(e.what)}</span>
        </div></div>
        ${e.with ? `<div class="queue-side"><span class="queue-tag queue-tag-partner">${escapeHTML(e.with)}</span></div>` : ''}
      </div>`).join('')}`).join('')
    + (rows.length > WATCH_HISTORY_SHOWN ? `<button type="button" class="watch-more" id="watch-more">${watchHistoryAll ? 'Show fewer' : `Show all ${rows.length.toLocaleString('en-US')}`}</button>` : '');
}

function initWatchPage() {
  const container = document.getElementById('watch-page-container');
  if (!container) return;
  const data = (rawData && rawData.watch) || { titles: [], log: [] }, { titles, log, want = [] } = data;
  const heading = '<div class="card-row grid-1"><h2 class="page-title">Watch</h2></div>';
  if (!titles.length && !want.length) {
    container.innerHTML = `${heading}<section class="card-row grid-1"><div class="card queue-card"><div class="card-content"><div class="loading-text">No shows or movies logged yet.</div></div></div></section>`;
    return;
  }
  const today = watchToday(), year = today.slice(0, 4);
  // A next episode that has aired since the last sync counts as out
  const isOut = t => t.state === 'watching' || (t.state === 'waiting' && t.next && t.next.air && t.next.air <= today);
  const latest = (a, b) => (b.last || '').localeCompare(a.last || '') || a.title.localeCompare(b.title);
  const watching = titles.filter(isOut).sort(latest);
  const waiting = titles.filter(t => t.state === 'waiting' && !isOut(t)).sort((a, b) => ((a.next && a.next.air) || '9999').localeCompare((b.next && b.next.air) || '9999') || latest(a, b));
  const quit = titles.filter(t => t.state === 'abandoned').sort((a, b) => b.date.localeCompare(a.date));
  const finished = watchFinished(titles), movies = finished.filter(f => f.t.type === 'Movie'), seasons = finished.filter(f => f.t.type === 'Show');
  const episodes = log.reduce((n, e) => n + e.count, 0), inYear = list => list.filter(x => x.date.slice(0, 4) === year);
  const stat = (label, value, sub) => `<div class="glance-stat"><span class="sys-widget-title">${label}</span><strong>${value.toLocaleString('en-US')}</strong><span class="tf-sub">${sub}</span></div>`;
  const card = (title, count, body) => `<section class="card-row grid-1"><div class="card queue-card"><div class="card-header"><h2>${title}${count ? ` <span class="goty-gap-count">${count}</span>` : ''}</h2></div><div class="card-content">${body}</div></div></section>`;

  const nextLine = t => t.type === 'Movie' ? `Last watched ${watchShortDate(t.last)}` : t.next ? `Next: ${watchEpisode(t.next)}` : 'All caught up';
  const waitLine = t => {
    if (!t.next) return 'All caught up';
    if (!t.next.air) return `S${t.next.s} E${t.next.e} has no date yet`;
    const days = watchDayNumber(t.next.air) - watchDayNumber(today);
    return `S${t.next.s} E${t.next.e} ${days === 1 ? 'tomorrow' : days < 60 ? `in ${days} days` : watchShortDate(t.next.air)}`;
  };
  const grid = (list, line) => `<div class="watch-grid">${list.map(t => watchTitleCard(t, line(t))).join('')}</div>`;

  const years = new Map();
  finished.forEach(f => { const y = f.date.slice(0, 4); if (!years.has(y)) years.set(y, []); years.get(y).push(f); });
  const finishedHtml = [...years].map(([y, list]) => {
    const m = list.filter(f => f.t.type === 'Movie').length, s = list.length - m;
    return `
    <h3 class="queue-month">${y} <span>${[s && watchPlural(s, 'season'), m && watchPlural(m, 'movie')].filter(Boolean).join(' · ')}</span></h3>
    ${list.map(f => `
      <div class="list-item">
        <div class="item-info">${watchPosterHtml(f.t)}<div class="item-text">
          <span class="item-title">${escapeHTML(f.t.title)}</span>
          <span class="item-sub">${escapeHTML([f.what, f.t.type === 'Movie' && f.t.year].filter(Boolean).join(' · '))}</span>
        </div></div>
        <div class="queue-side">${watchRewatchTag(f.t)}<div class="item-badge">${escapeHTML(watchShortDate(f.date).replace(/, \d+$/, ''))}</div></div>
      </div>`).join('')}`;
  }).join('');

  const peopleHtml = watchByPerson(titles, log).map(p => `
    <div class="list-item">
      <div class="item-info"><div class="item-text"><span class="item-title">${escapeHTML(p.name)}</span>
        <span class="item-sub">${escapeHTML(p.shows.size ? `across ${watchPlural(p.shows.size, 'show')}` : '')}</span></div></div>
      <div class="queue-side">${p.episodes ? `<div class="item-badge">${watchPlural(p.episodes, 'episode')}</div>` : ''}${p.movies.size ? `<div class="item-badge">${watchPlural(p.movies.size, 'movie')}</div>` : ''}</div>
    </div>`).join('');

  container.innerHTML = `
    ${heading}
    <section class="card-row grid-1"><div class="glance-row queue-glance">
      ${stat('Watching now', watching.length, waiting.length ? `${waiting.length} waiting for more` : 'shows and movies')}
      ${stat('Episodes', episodes, `${log.filter(e => e.date.slice(0, 4) === year).reduce((n, e) => n + e.count, 0).toLocaleString('en-US')} in ${year}`)}
      ${stat('Seasons finished', seasons.length, `${inYear(seasons).length} in ${year}`)}
      ${stat('Movies finished', movies.length, `${inYear(movies).length} in ${year}`)}
    </div></section>
    ${watchGroups(watching).map(g => card(`Watching Now (${escapeHTML(g.name)})`, '', grid(g.titles, nextLine))).join('')}
    ${waiting.length ? card('Waiting for New Episodes', '', grid(waiting, waitLine)) : ''}
    ${watchGroups(want.map(t => ({ ...t, with: t.lastWith, lastWith: '' }))).map(g => card(`Want to Watch (${escapeHTML(g.name)})`, watchPlural(g.titles.length, 'title'), `<div class="watch-grid">${g.titles.map(t => watchTitleCard(t, '')).join('')}</div>`)).join('')}
    ${finishedHtml ? card('Finished', 'seasons and movies', finishedHtml) : ''}
    ${peopleHtml ? card('Who Watched', 'a sitting together counts for each person', peopleHtml) : ''}
    ${log.length ? card('History', '', '<div id="watch-history"></div>') : ''}
    ${quit.length ? card('Abandoned', '', grid(quit, t => `Stopped ${watchShortDate(t.date)}`)) : ''}
    <p class="watch-credit">Show data and posters from TVmaze (CC BY-SA). Movie data and posters from TMDB: this product uses the TMDB API but is not endorsed or certified by TMDB.</p>`;

  const drawHistory = () => {
    const box = document.getElementById('watch-history');
    if (!box) return;
    box.innerHTML = watchHistoryHtml(titles, log);
    const more = document.getElementById('watch-more');
    if (more) more.addEventListener('click', () => { watchHistoryAll = !watchHistoryAll; drawHistory(); });
  };
  drawHistory();
}
