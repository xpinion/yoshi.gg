// history.js - The History page and On This Day, which the Index shares.

// --- NEW: HISTORY PAGE ROUTING ---
function initHistoryPage() {
  const select = document.getElementById('history-day-select');
  if (!select) return;

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // Allow Feb 29

  let optionsHtml = '';
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= daysInMonth[m]; d++) {
      const val = `${m}-${d}`;
      const text = `${monthNames[m]} ${d.toString().padStart(2, '0')}`;
      optionsHtml += `<option value="${val}">${text}</option>`;
    }
  }
  select.innerHTML = optionsHtml;

  const today = new Date();
  const currentMonth = today.getMonth();
  const currentDay = today.getDate();
  const todayVal = `${currentMonth}-${currentDay}`;
  
  select.value = todayVal;
  select.addEventListener('change', (e) => {
    const [m, d] = e.target.value.split('-').map(Number);
    renderOnThisDay(m, d, 'history-page-container');
  });

  renderOnThisDay(currentMonth, currentDay, 'history-page-container');
  // A year in On This Day opens that exact date below, without leaving the page
  document.getElementById('history-page-container').addEventListener('click', e => {
    const link = e.target.closest('a.day-link');
    if (!link || e.defaultPrevented) return;
    e.preventDefault();
    showDay(link.dataset.date, true);
  });
  const asked = new URLSearchParams(location.search).get('date');
  showDay(/^\d{4}-\d{2}-\d{2}$/.test(asked || '') ? asked : dataDateKey(), !!asked);
  setupLogSearch();
}

// --- A DAY IN THE LOG: one exact date, what was played and where things stood ---
let _days = null;
// Every day played, oldest first: { key, seconds, entries }, plus a lookup by "YYYY-MM-DD"
function dayIndex() {
  if (_days) return _days;
  const byKey = new Map();
  rawData.allEntries.forEach(e => {
    const key = e.date.slice(0, 10);
    if (!byKey.has(key)) byKey.set(key, { key, seconds: 0, entries: [] });
    const day = byKey.get(key);
    day.seconds += timeStringToSeconds(e.time);
    day.entries.push(e);
  });
  const list = [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
  list.forEach((d, i) => { d.index = i; });
  _days = { list, byKey };
  return _days;
}
const dayDate = key => new Date(key + 'T12:00:00Z');
const addDays = (key, n) => { const d = dayDate(key); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysApart = (a, b) => Math.round((dayDate(b) - dayDate(a)) / 86400000);
const niceDay = key => dayDate(key).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
const shortDay = key => dayDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

// Time per game over the entries whose day key passes keep(key), most first
function topGames(keep, limit) {
  const times = new Map();
  rawData.allEntries.forEach(e => {
    if (!keep(e.date.slice(0, 10))) return;
    times.set(e.game, (times.get(e.game) || 0) + timeStringToSeconds(e.time));
  });
  const total = [...times.values()].reduce((a, b) => a + b, 0);
  return { total, games: [...times.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit) };
}

function showDay(key, scroll) {
  const container = document.getElementById('day-container');
  if (!container) return;
  const { list, byKey } = dayIndex();
  const first = list[0].key, last = list[list.length - 1].key;
  if (key < first) key = first;
  if (key > last) key = last;
  if (new URLSearchParams(location.search).get('date') !== key) {
    const params = new URLSearchParams(location.search);
    params.set('date', key);
    history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
  }
  const day = byKey.get(key);
  const before = list.filter(d => d.key < key).pop(), after = list.find(d => d.key > key);
  const nav = `
    <div class="day-nav">
      ${before ? `<button type="button" class="day-step" data-day="${before.key}" title="Previous day played">‹ ${shortDay(before.key)}</button>` : ''}
      <input type="date" id="day-pick" class="spotlight-filter" value="${key}" min="${first}" max="${last}" aria-label="Pick a date">
      ${after ? `<button type="button" class="day-step" data-day="${after.key}" title="Next day played">${shortDay(after.key)} ›</button>` : ''}
      ${key !== last ? `<button type="button" class="day-step" data-day="${last}">Latest</button>` : ''}
    </div>`;

  if (!day) {
    const gap = before && after ? daysApart(before.key, after.key) - 1 : 0;
    container.innerHTML = `${nav}
      <h3 class="day-title">${niceDay(key)}</h3>
      <div class="loading-text">No gaming on this day.${gap ? ` It's day ${daysApart(before.key, key)} of a break of ${plural(gap, 'day')}, between ${shortDay(before.key)} and ${shortDay(after.key)}.` : ''}</div>`;
    wireDay(container);
    if (scroll) document.getElementById('day').scrollIntoView({ block: 'start' });
    return;
  }

  // Where the day ranks, by time
  const year = key.slice(0, 4);
  const rankAll = 1 + list.filter(d => d.seconds > day.seconds).length;
  const sameYear = list.filter(d => d.key.startsWith(year));
  const rankYear = 1 + sameYear.filter(d => d.seconds > day.seconds).length;
  // The run of days played it belongs to, and the break before it
  let s = day.index, t = day.index;
  while (s > 0 && daysApart(list[s - 1].key, list[s].key) === 1) s--;
  while (t < list.length - 1 && daysApart(list[t].key, list[t + 1].key) === 1) t++;
  const streak = t - s + 1, inStreak = day.index - s + 1;
  const offBefore = before ? daysApart(before.key, key) - 1 : 0;
  const systems = new Set(day.entries.map(e => e.system)), games = new Set(day.entries.map(e => e.game));

  const notes = [
    `Day ${(day.index + 1).toLocaleString()} of ${plural(list.length, 'day')} played`,
    `#${rankAll.toLocaleString()} of all days by time · #${rankYear} in ${year}`,
    streak > 1 ? `Day ${inStreak} of a ${streak}-day streak${t === list.length - 1 ? ' (still going)' : ''}` : 'Not part of a streak',
    offBefore > 0 ? `Back after ${plural(offBefore, 'day')} off` : ''
  ].filter(Boolean);

  const rows = day.entries.map(e => {
    const firstDay = e.gameLifetimeDays === 1;
    const sub = firstDay ? '<span class="day-first">First day played</span>'
      : `Day ${e.gameLifetimeDays} · ${formatTime(e.runningGameLifetimeSeconds)} in all so far`;
    return `
      <tr>
        <td class="text-left"><span class="hover-trigger" data-game="${escapeHTML(e.game)}">${escapeHTML(e.game)}</span><div class="day-sub">${sub}</div></td>
        <td class="text-center">${escapeHTML(e.system)}</td>
        <td class="text-center">${e.time}</td>
        <td class="text-center status-cell" style="background-color: ${getStatusColor(e.status)}; font-weight: bold;">${e.status}</td>
        <td class="text-left">${escapeHTML(e.note)}</td>
      </tr>`;
  }).join('');

  // Where things stood: that week (Monday to Sunday), that month, the year so far, all time so far
  const weekday = (dayDate(key).getUTCDay() + 6) % 7;
  const weekStart = addDays(key, -weekday), weekEnd = addDays(weekStart, 6);
  const month = key.slice(0, 7);
  const standings = [
    [`Week of ${shortDay(weekStart)}`, topGames(k => k >= weekStart && k <= weekEnd, 3)],
    [`${MONTH_NAMES[Number(month.slice(5)) - 1]} ${year}`, topGames(k => k.startsWith(month), 3)],
    [`${year} through this day`, topGames(k => k.startsWith(year) && k <= key, 3)],
    ['All time through this day', topGames(k => k <= key, 5)]
  ];
  const standingHtml = standings.map(([title, top]) => `
    <div class="day-standing">
      <div class="day-standing-head"><strong>${title}</strong><span>${formatTime(top.total)}</span></div>
      <ol>${top.games.map(([g, sec], i) => `<li><span class="day-place">${i + 1}.</span><span><span class="hover-trigger" data-game="${escapeHTML(g)}">${escapeHTML(g)}</span></span><span class="day-time">${formatTime(sec)}</span></li>`).join('')}</ol>
    </div>`).join('');

  container.innerHTML = `${nav}
    <h3 class="day-title">${niceDay(key)}</h3>
    <div class="day-notes">${notes.map(n => `<span>${n}</span>`).join('')}</div>
    <div class="glance-row day-glance">
      <div class="glance-stat"><strong>${formatTime(day.seconds)}</strong><span>played</span></div>
      <div class="glance-stat"><strong>${games.size}</strong><span>${games.size === 1 ? 'game' : 'games'}</span></div>
      <div class="glance-stat"><strong>${systems.size}</strong><span>${systems.size === 1 ? 'system' : 'systems'}</span></div>
      <div class="glance-stat"><strong>${day.entries.length}</strong><span>${day.entries.length === 1 ? 'entry' : 'entries'}</span></div>
    </div>
    <div class="monthly-table-wrapper">
      <table class="monthly-table" style="min-width: 760px;">
        <thead><tr><th>Videogame</th><th>System</th><th>Time</th><th>Status</th><th>Details</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <h4 class="day-heading">Where Things Stood</h4>
    <div class="day-standings">${standingHtml}</div>
    <h4 class="day-heading">Records and Milestones</h4>
    <div id="day-records"><div class="loading-text">Loading…</div></div>`;
  wireDay(container);
  if (scroll) document.getElementById('day').scrollIntoView({ block: 'start' });
  dayRecords(key);
}

function wireDay(container) {
  container.querySelectorAll('.day-step').forEach(b => { b.onclick = () => { if (b.dataset.day) showDay(b.dataset.day); }; });
  const pick = container.querySelector('#day-pick');
  if (pick) pick.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(pick.value)) showDay(pick.value); };
}

// Milestones reached that day and Spotlight records taken that day (loaded only when a day is shown)
function dayRecords(key) {
  loadData(['milestones', 'lists']).then(() => {
    const box = document.getElementById('day-records');
    if (!box || document.getElementById('day-pick').value !== key) return;
    const milestones = (rawData.metrics.milestones || []).filter(m => String(m.date).slice(0, 10) === key);
    const records = [];
    (rawData.metrics.top25Lists || []).forEach(list => {
      ((list.wrp && list.wrp.timeline) || []).forEach(ev => {
        if (ev.date === key) records.push({ list: list.titleLeft, text: ev.dethroned ? `${ev.champion} took it from ${ev.dethroned} (${ev.takeoverValue})` : `${ev.champion} set it (${ev.takeoverValue})` });
      });
    });
    const items = [
      ...records.map(r => `<li><strong>${escapeHTML(r.list)}:</strong> ${escapeHTML(r.text)}</li>`),
      ...milestones.map(m => `<li>${escapeHTML(m.details)}</li>`)
    ];
    box.innerHTML = items.length ? `<ul class="day-records">${items.join('')}</ul>` : '<div class="loading-text">No records or milestones that day.</div>';
  }).catch(() => {
    const box = document.getElementById('day-records');
    if (box) box.innerHTML = '<div class="loading-text">Couldn\'t load the records.</div>';
  });
}

// --- SEARCH THE LOG: every entry whose note, game or system contains all the words typed ---
const LOG_SEARCH_MAX_ROWS = 300;
function setupLogSearch() {
  const container = document.getElementById('log-search-container');
  if (!container) return;
  container.innerHTML = `
    <div class="milestone-filter-row">
      <input type="search" id="log-search" class="spotlight-filter" placeholder="Search play notes, games and systems: try boss, 100%, Mallory…" aria-label="Search the log">
      <span id="log-search-count" class="spotlight-filter-count"></span>
    </div>
    <div id="log-search-results"></div>
  `;
  const input = document.getElementById('log-search');
  const count = document.getElementById('log-search-count');
  const results = document.getElementById('log-search-results');
  const newestFirst = rawData.allEntries.slice().reverse();
  const haystacks = newestFirst.map(e => `${e.note || ''} ${e.game} ${e.system} ${e.status}`.toLowerCase());

  const render = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.join('').length < 2) {
      count.textContent = '';
      results.innerHTML = `<div class="loading-text">Type at least two letters to search all ${newestFirst.length.toLocaleString()} entries.</div>`;
      return;
    }
    const found = newestFirst.filter((e, i) => words.every(w => haystacks[i].includes(w)));
    const seconds = found.reduce((sum, e) => sum + timeStringToSeconds(e.time), 0);
    count.textContent = `${found.length.toLocaleString()} entr${found.length === 1 ? 'y' : 'ies'} · ${formatTime(seconds)}`;
    if (found.length === 0) { results.innerHTML = `<div class="loading-text">No entries match.</div>`; return; }
    results.innerHTML = `
      <div class="monthly-table-wrapper log-search-table">
        <table class="monthly-table" style="min-width: 900px;">
          <thead><tr><th>Date</th><th>Videogame</th><th>System</th><th>Time</th><th>Status</th><th>Details</th></tr></thead>
          <tbody>${found.slice(0, LOG_SEARCH_MAX_ROWS).map(e => `
            <tr>
              <td class="text-center" style="font-weight: bold;">${formatFullDate(e.date)}</td>
              <td class="text-left"><span class="hover-trigger" data-game="${escapeHTML(e.game)}">${escapeHTML(e.game)}</span></td>
              <td class="text-center">${escapeHTML(e.system)}</td>
              <td class="text-center">${e.time}</td>
              <td class="text-center status-cell" style="background-color: ${getStatusColor(e.status)}; font-weight: bold;">${e.status}</td>
              <td class="text-left">${escapeHTML(e.note)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${found.length > LOG_SEARCH_MAX_ROWS ? `<div class="loading-text">Showing the newest ${LOG_SEARCH_MAX_ROWS} of ${found.length.toLocaleString()}. Add a word to narrow it down.</div>` : ''}
    `;
  };
  input.addEventListener('input', render);
  render();
}

// --- UPDATE: RENDER ON THIS DAY (Generalize to accept month, day, container) ---
function renderOnThisDay(monthIndex = new Date().getMonth(), dayIndex = new Date().getDate(), targetContainerId = 'on-this-day-list') {
  const container = document.getElementById(targetContainerId);
  const dateSpan = document.getElementById('today-date'); // Optional, exists on Index but not History page
  
  if (!container || !rawData || !rawData.allEntries) return;

  if (dateSpan) {
    dateSpan.innerText = `${String(monthIndex + 1).padStart(2, '0')}/${String(dayIndex).padStart(2, '0')}`;
  }

  const historyEntries = rawData.allEntries.filter(e => {
    const d = new Date(e.date);
    return d.getUTCMonth() === monthIndex && d.getUTCDate() === dayIndex;
  });

  if (historyEntries.length === 0) {
    container.innerHTML = `<div class="loading-text" style="padding: 20px;">No gaming history on this day.</div>`;
    return;
  }

  historyEntries.sort((a, b) => new Date(b.date) - new Date(a.date));

  container.innerHTML = historyEntries.map(e => {
    const year = new Date(e.date).getUTCFullYear();
    const bgColor = getStatusColor(e.status);
    return `
    <div class="list-item" style="border-left-color: ${bgColor};">
      <div class="item-info">
        <a class="item-rank day-link" style="color: var(--text-muted);" href="history.html?date=${e.date.slice(0, 10)}#day" data-date="${e.date.slice(0, 10)}" title="Open this day">${year}</a>
        <div class="item-text">
          <span class="item-title hover-trigger" data-game="${escapeHTML(e.game)}">${escapeHTML(e.game)} (${escapeHTML(e.system)})</span>
          <span class="item-sub" style="color: #666;">${escapeHTML(e.note)}</span>
        </div>
      </div>
      <div class="item-badge" style="background-color: ${bgColor}; color: #000; text-shadow: 0 0 2px rgba(255,255,255,0.5);">${formatTime(timeStringToSeconds(e.time))}</div>
    </div>
    `;
  }).join('');
}
