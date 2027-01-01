// --- QUEUE: the Main sheet's queues and upcoming list (data/queue.json, written by each sync from MainTab.gs) ---
// queue.html draws all of it; the Index's Up Next card (renderIndexUpNext) shows the next few of each queue.

const QUEUE_UP_NEXT = 5;

// Today on this computer as "yyyy/MM/dd", for release countdowns (releases happen on real days, not the log's)
function queueToday() {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}
const queueDay = date => { const [y, m, d] = date.split('/').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
function queueCountdown(date) {
  const days = queueDay(date) - queueDay(queueToday());
  if (days <= 0) return 'out now';
  if (days === 1) return 'tomorrow';
  return days < 60 ? `in ${days} days` : `in ${Math.round(days / 30.4)} months`;
}

// A queued game's line under its name: system, genre and release year (from the Metadata sheet), its note, and
// how long it has waited (only known for games queued since the site started keeping track)
function queueItemSub(item) {
  const meta = (typeof _metaRowsByGame !== 'undefined' && _metaRowsByGame && _metaRowsByGame.get(item.game)) || null;
  const parts = [item.system];
  if (meta && meta[META_GENRE]) parts.push(meta[META_GENRE]);
  if (meta && meta[META_RELEASE_YEAR]) parts.push(meta[META_RELEASE_YEAR]);
  if (item.note) parts.push(item.note);
  if (item.since) {
    const days = queueDay(queueToday()) - queueDay(item.since);
    parts.push(days < 1 ? 'queued today' : `queued ${days} day${days === 1 ? '' : 's'} ago`);
  }
  return parts.filter(Boolean).join(' · ');
}
const queueInLog = game => !!(rawData && rawData.gameNames && rawData.gameNames.includes(game));

// One queued game as a numbered row: its name (a profile on hover if it has been played), tags for who it's
// for and for not bought yet, and its score when it's a replay
function queueItemHtml(item, i, multiplayer) {
  const tags = [
    multiplayer && item.partner ? `<span class="queue-tag queue-tag-partner">${escapeHTML(item.partner)}</span>` : '',
    item.notBought ? '<span class="queue-tag queue-tag-wish" title="Not bought yet">Wishlist</span>' : ''
  ].join('');
  return `
    <div class="list-item queue-item">
      <div class="item-info">
        <span class="item-rank">#${i + 1}</span>
        <div class="item-text">
          <span class="item-title${queueInLog(item.game) ? ' hover-trigger' : ''}"${queueInLog(item.game) ? ` data-game="${escapeHTML(item.game)}"` : ''}>${escapeHTML(item.game)}</span>
          <span class="item-sub">${escapeHTML(queueItemSub(item))}</span>
        </div>
      </div>
      <div class="queue-side">${tags}${item.score ? `<div class="item-badge" title="Score">${escapeHTML(item.score)}</div>` : ''}</div>
    </div>`;
}

// --- INDEX: Up Next, the next few games of each queue, under the Monthly Summary ---
function renderIndexUpNext() {
  const container = document.getElementById('index-up-next');
  if (!container) return;
  // The queue file is small and optional: the Index never waits for it or fails without it
  loadData(['queue']).then(() => {
    const data = rawData.queue;
    if (!data || !data.queues) { container.hidden = true; return; }
    const columns = data.queues.map(queue => `
      <div class="up-next-col">
        <h3 class="up-next-title">${escapeHTML(queue.title)} <span>${queue.items.length}</span></h3>
        ${queue.items.length ? queue.items.slice(0, QUEUE_UP_NEXT).map((item, i) => queueItemHtml(item, i, queue.multiplayer)).join('') : '<div class="loading-text">Nothing queued.</div>'}
      </div>`).join('');
    const next = data.upcoming.find(game => game.date && queueDay(game.date) >= queueDay(queueToday()));
    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h2>Up Next</h2><a class="card-link" href="queue.html">Whole queue${next ? ` · next release ${escapeHTML(queueCountdown(next.date))}` : ''} →</a></div>
        <div class="card-content"><div class="up-next-grid">${columns}</div></div>
      </div>`;
  }).catch(() => { container.hidden = true; });
}

// --- QUEUE PAGE ---
function initQueuePage() {
  const container = document.getElementById('queue-page-container');
  const data = rawData && rawData.queue;
  if (!container) return;
  if (!data || !data.queues) { container.innerHTML = '<div class="loading-text">The queue hasn\'t been synced yet.</div>'; return; }

  const all = data.queues.flatMap(queue => queue.items);
  const wish = all.filter(item => item.notBought).length;
  const today = queueToday();
  const dated = data.upcoming.filter(game => game.date && queueDay(game.date) >= queueDay(today));
  const next = dated[0];
  const stat = (label, value, sub) => `<div class="glance-stat"><span class="sys-widget-title">${label}</span><strong>${value}</strong>${sub ? `<span class="tf-sub">${sub}</span>` : ''}</div>`;

  const queueCards = data.queues.map(queue => `
    <div class="card queue-card">
      <div class="card-header"><h2>${escapeHTML(queue.title)} <span class="goty-gap-count">${queue.items.length} game${queue.items.length === 1 ? '' : 's'}</span></h2></div>
      <div class="card-content">
        ${queue.multiplayer ? '<p class="queue-explain">Games to play together, any system. The tag says who each one is for.</p>' : ''}
        ${queue.items.length ? queue.items.map((item, i) => queueItemHtml(item, i, queue.multiplayer)).join('') : '<div class="loading-text">Nothing queued.</div>'}
      </div>
    </div>`).join('');

  // The release calendar: dated games by month, then the ones still waiting for a date
  const titleOf = key => (data.queues.find(queue => queue.key === key) || {}).title || '';
  const months = new Map();
  data.upcoming.filter(game => game.date).forEach(game => {
    const [y, m] = game.date.split('/');
    const label = `${MONTH_NAMES[Number(m) - 1]} ${y}`;
    if (!months.has(label)) months.set(label, []);
    months.get(label).push(game);
  });
  // Undated games by the year they're expected ("TBD 2027"), then those with no year at all
  const undatedGroups = new Map();
  data.upcoming.filter(game => !game.date).forEach(game => {
    const year = (String(game.when).match(/\b(\d{4})\b/) || [])[1];
    const label = year ? `Sometime in ${year}` : 'No date yet';
    if (!undatedGroups.has(label)) undatedGroups.set(label, []);
    undatedGroups.get(label).push(game);
  });
  const undated = [...undatedGroups].sort(([a], [b]) => (a === 'No date yet') - (b === 'No date yet') || a.localeCompare(b));
  const releaseRow = game => `
    <div class="list-item queue-release${game.date && queueDay(game.date) < queueDay(today) ? ' queue-release-out' : ''}">
      <div class="item-info">
        <span class="queue-date">${game.date ? escapeHTML(`${MONTH_NAMES[Number(game.date.slice(5, 7)) - 1].slice(0, 3)} ${Number(game.date.slice(8))}`) : 'TBD'}</span>
        <div class="item-text">
          <span class="item-title${queueInLog(game.game) ? ' hover-trigger' : ''}"${queueInLog(game.game) ? ` data-game="${escapeHTML(game.game)}"` : ''}>${escapeHTML(game.game)}</span>
          <span class="item-sub">${escapeHTML([game.system, titleOf(game.queue) && `joins ${titleOf(game.queue)}`].filter(Boolean).join(' · '))}</span>
        </div>
      </div>
      ${game.date ? `<div class="item-badge">${escapeHTML(queueCountdown(game.date))}</div>` : ''}
    </div>`;
  const calendar = [...months].map(([label, games]) => `<h3 class="queue-month">${escapeHTML(label)} <span>${games.length}</span></h3>${games.map(releaseRow).join('')}`).join('')
    + undated.map(([label, games]) => `<h3 class="queue-month">${escapeHTML(label)} <span>${games.length}</span></h3>${games.map(releaseRow).join('')}`).join('');

  container.innerHTML = `
    <div class="card-row grid-1"><h2 class="page-title">Queue</h2></div>
    <section class="card-row grid-1">
      <div class="glance-row queue-glance">
        ${stat('Queued', all.length, `${data.queues.map(queue => `${queue.items.length} ${escapeHTML(queue.title)}`).join(' · ')}`)}
        ${stat('Wishlist', wish, 'not bought yet')}
        ${stat('Upcoming', data.upcoming.length, `${dated.length} with a date`)}
        ${next ? stat('Next release', escapeHTML(queueCountdown(next.date)), escapeHTML(next.game)) : ''}
      </div>
    </section>
    <section class="card-row grid-3">${queueCards}</section>
    <section class="card-row grid-1">
      <div class="card queue-card">
        <div class="card-header"><h2>Release Calendar <span class="goty-gap-count">on release day a game joins its queue</span></h2></div>
        <div class="card-content">${calendar || '<div class="loading-text">Nothing on the upcoming list.</div>'}</div>
      </div>
    </section>`;
}
