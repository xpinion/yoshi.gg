// card.js - The Share Cards page (card.html?game=..., ?series=..., ?system=..., ?year=... and so on, plus &size=mini for
// the small card or &size=log for a game's every session, with &part=<year or playthrough tag> for some of them): pick a
// game, series, system, genre, developer, publisher, partner or year and get its profile card as a picture to download, copy or share. The cards are built in profilecard.js.

function initCardPage() {
  const container = document.getElementById('card-page-container');
  if (!container || !rawData || !rawData.allEntries) return;
  const kinds = ['game', ...Object.keys(CARD_KINDS)].filter(kind => cardNames(kind).length);
  const names = Object.fromEntries(kinds.map(kind => [kind, cardNames(kind)]));
  const params = new URLSearchParams(window.location.search);
  let type = kinds.find(kind => params.get(kind)) || 'game', size = ['mini', 'log'].includes(params.get('size')) ? params.get('size') : 'full', part = params.get('part') || '';
  // With nothing asked for, start on the game played most recently
  let name = params.get(type) || rawData.allEntries[rawData.allEntries.length - 1].game;

  container.innerHTML = `
    <div class="card-row grid-1"><h2 class="page-title">Share Cards</h2></div>
    <section class="card-row grid-1">
      <div class="card" style="max-height: none;">
        <div class="compare-controls">
          <select id="card-type" class="milestone-year" aria-label="What the card is for">
            ${kinds.map(kind => `<option value="${kind}">${kind === 'game' ? 'Game' : CARD_KINDS[kind].label}</option>`).join('')}
          </select>
          <input type="search" id="card-name" class="spotlight-filter" list="card-list" aria-label="Game or series">
          <datalist id="card-list"></datalist>
          <select id="card-size" class="milestone-year" aria-label="Card size">
            <option value="full">Full card</option>
            <option value="mini">Mini card</option>
            <option value="log">Every session</option>
          </select>
          <select id="card-part" class="milestone-year" aria-label="Sessions on the card" hidden></select>
        </div>
        <div id="card-actions" class="share-actions card-page-actions"></div>
        <div id="card-preview" class="card-preview"></div>
      </div>
    </section>`;
  const typeSelect = document.getElementById('card-type'), input = document.getElementById('card-name'), sizeSelect = document.getElementById('card-size'), partSelect = document.getElementById('card-part');
  const preview = document.getElementById('card-preview'), actions = document.getElementById('card-actions');
  const fillList = () => {
    document.getElementById('card-list').innerHTML = names[type].map(n => `<option value="${escapeHTML(n)}">`).join('');
    input.placeholder = `Pick a ${type === 'game' ? 'game' : CARD_KINDS[type].noun}…`;
  };

  let image = null, drawing = 0;
  const draw = async () => {
    const turn = ++drawing;
    typeSelect.value = type; input.value = name;
    // Only games have a session log
    sizeSelect.querySelector('[value="log"]').hidden = type !== 'game';
    if (type !== 'game' && size === 'log') size = 'full';
    sizeSelect.value = size;
    const parts = size === 'log' ? sessionLogParts(name) : [];
    if (!parts.some(p => p.value === part)) part = '';
    partSelect.hidden = parts.length < 2;
    partSelect.innerHTML = parts.map(p => `<option value="${escapeHTML(p.value)}">${escapeHTML(p.label)}</option>`).join('');
    partSelect.value = part;
    const card = size === 'log' ? buildSessionLogCard(name, part) : size === 'mini' ? miniCard(buildCard(type, name)) : buildCard(type, name);
    actions.innerHTML = '';
    if (!card) { preview.innerHTML = `<div class="loading-text">No log entries for "${escapeHTML(name)}".</div>`; return; }
    if (typeof CanvasRenderingContext2D === 'undefined') { preview.innerHTML = `<div class="loading-text">This browser can't draw the card.</div>`; return; }
    preview.innerHTML = `<div class="loading-text">Drawing the card...</div>`;
    const made = await makeShareImage(card);
    if (turn !== drawing) { URL.revokeObjectURL(made.url); return; } // another card was picked meanwhile
    if (image) URL.revokeObjectURL(image.url);
    image = made;
    history.replaceState(null, '', `card.html?${type}=${encodeURIComponent(name)}${size === 'full' ? '' : `&size=${size}`}${size === 'log' && part ? `&part=${encodeURIComponent(part)}` : ''}`);
    document.title = `${name} Share Card | yoshi xcx's Videogame Dashboard`;
    const page = type === 'game' ? gameProfileUrl(name) : (CARD_KINDS[type].page ? CARD_KINDS[type].page(name) : '');
    actions.innerHTML = `${shareActionButtonsHtml(image)}${page ? `<a class="share-btn" href="${page}">Open its page</a>` : ''}`;
    preview.innerHTML = `<img src="${image.url}" alt="${escapeHTML(name)} share card" width="${image.canvas.width}" height="${image.canvas.height}">`;
  };

  sizeSelect.addEventListener('change', () => { size = sizeSelect.value; draw(); });
  partSelect.addEventListener('change', () => { part = partSelect.value; draw(); });
  typeSelect.addEventListener('change', () => { type = typeSelect.value; input.value = ''; fillList(); input.focus(); });
  input.addEventListener('change', () => { if (names[type].includes(input.value)) { name = input.value; draw(); } });
  actions.addEventListener('click', e => { if (e.target.dataset.shareAction && image) runShareAction(e.target, image, name); });
  fillList();
  draw();
}
