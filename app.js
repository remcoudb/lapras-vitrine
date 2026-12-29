'use strict';
const TYPES = ['Kaart', 'Knuffel', 'Figuur', 'Overig'];
const GRADERS = ['PSA', 'BGS', 'CGC', 'ACE', 'TAG', 'PCA', 'Anders'];
const GRADES = ['Pristine 10', 'Black Label 10', '10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6', '5.5', '5', '4', '3', '2', '1'];
const PLACES = { vitrine: 'In de vitrine', map: 'In de map', opgeborgen: 'Opgeborgen', wens: 'Verlanglijst' };
const FIELDS = ['name', 'type', 'place', 'shelf', 'set', 'year', 'lang', 'variant', 'state', 'grader', 'grade', 'cert', 'price', 'value', 'story'];
// Komt mee met een online gekozen kaart, niet te bewerken in het formulier.
const EXTRA = ['cardId', 'rarity', 'artist', 'sort', 'pos', 'valued'];

/* ---------- Opslag (IndexedDB, alleen op dit apparaat) ---------- */
const dbReady = new Promise((ok, fail) => {
  const r = indexedDB.open('lapras', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => fail(r.error);
});
async function write(fn) {
  const db = await dbReady;
  return new Promise((ok, fail) => {
    const t = db.transaction('items', 'readwrite');
    fn(t.objectStore('items'));
    t.oncomplete = ok;
    t.onerror = t.onabort = () => fail(t.error);
  });
}
async function readAll() {
  const db = await dbReady;
  return new Promise((ok, fail) => {
    const r = db.transaction('items').objectStore('items').getAll();
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
let items = [];
const urls = new Map();
async function refresh() {
  items = (await readAll()).sort((a, b) => a.name.localeCompare(b.name, 'nl', { numeric: true }));
  urls.forEach(u => URL.revokeObjectURL(u));
  urls.clear();
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ---------- Hulpjes ---------- */
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const euro = n => Number(n).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });
const gradeText = i => i.grader ? `${i.grader === 'Anders' ? 'Graded' : i.grader} ${i.grade || ''}`.trim() : '';
const hasValue = i => i.value != null && i.value !== '' && isFinite(Number(i.value));
const money = n => Number(n).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('sv');
const showDate = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
// In de vitrine, map en diavoorstelling alleen als dat bij Instellingen aanstaat
const worth = i => hasValue(i) && i.place !== 'wens' && pref('worth') === '1' ? money(i.value) : '';
const sub = i => i.type === 'Kaart' ? [gradeText(i), i.set, i.year].filter(Boolean).join(', ') : [i.type, i.set, i.year].filter(Boolean).join(', ');
let toastTimer;
function toast(t) {
  const el = $('#toast');
  el.textContent = t; el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3500);
}
const LAPRAS = `
  <path d="M30 139c-14 3-22 12-25 22 16 2 31-2 42-11z" fill="#3f8dbb"/>
  <path d="M29 145c8-31 35-46 68-43 19 2 31 0 36-14 5-13-2-25-2-39 0-18 13-29 29-28 13 1 21 9 28 17 6 5 9 9 6 14-4 6-17 7-28 6-3 16 5 32 4 52-2 34-29 51-70 52-39 1-64-4-71-17z" fill="#5fb0db"/>
  <path d="M166 60c-2 17 5 32 4 50-2 28-22 44-52 50 20-14 31-29 32-51 1-19-5-34-2-48z" fill="#f7e9c6"/>
  <path d="M33 128c1-32 24-52 52-51 27 1 43 20 42 43-22 15-67 20-94 8z" fill="#7d8894"/>
  <path d="M31 126c22 14 68 10 97-8l1 9c-28 19-75 23-99 9z" fill="#dfe5e9"/>
  <g fill="#a5afb8"><path d="M50 98l6-15 10 11z"/><path d="M75 90l9-17 9 16z"/><path d="M103 95l11-12 3 16z"/><path d="M61 118l8-14 10 12z"/><path d="M92 114l9-14 9 11z"/></g>
  <path d="M153 23l5-17 7 16z" fill="#dcebf3"/>
  <path d="M139 29c-10-6-16-3-17 4 1 7 9 9 15 6z" fill="#3f8dbb"/>
  <circle cx="165" cy="37" r="4" fill="#122a3a"/><circle cx="166.300" cy="35.600" r="1.300" fill="#fff"/>
  <path d="M176 49c5 1 9 0 13-2" fill="none" stroke="#2c6e96" stroke-width="2" stroke-linecap="round"/>
  <path d="M112 146c16 1 27 10 32 25-18 1-34-6-42-19z" fill="#3f8dbb"/>`;
const cut = (t, n) => t.length > n ? t.slice(0, n - 1).trim() + '…' : t;
function photoUrl(i) {
  if (!urls.has(i.id)) urls.set(i.id, URL.createObjectURL(i.photo));
  return urls.get(i.id);
}
// Graded kaart in een plastic houder. Bij een eigen foto staat de echte houder al op de foto.
function slab(i) {
  const special = (i.grade || '').split(' ').slice(0, -1).join(' '); // Pristine, Black Label
  const art = i.photo
    ? `<image href="${photoUrl(i)}" x="23" y="88" width="174" height="243" preserveAspectRatio="xMidYMid meet"/>`
    : `<rect x="23" y="88" width="174" height="243" rx="8" fill="#f7e9c6"/><rect x="33" y="112" width="154" height="112" rx="3" fill="#1d4f70"/><svg x="40" y="118" width="140" height="100" viewBox="0 0 200 180">${LAPRAS}</svg>`;
  return `<svg viewBox="0 0 220 354" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(i.name + ', ' + gradeText(i))}">
    <rect x="1.500" y="1.500" width="217" height="351" rx="11" fill="#cfe6f1" fill-opacity=".2" stroke="#e4f3fa" stroke-opacity=".75" stroke-width="2"/>
    <rect x="13" y="13" width="194" height="56" rx="4" fill="#f9f6ec"/><rect x="13" y="13" width="194" height="6" rx="2" fill="#4fa3d1"/>
    <g fill="#122a3a" font-family="Roboto,system-ui,sans-serif"><text x="21" y="36" font-size="12.500" font-weight="700">${esc(cut(i.name, 20))}</text>
    <text x="21" y="49" font-size="9">${esc(cut(i.set || '', 29))}</text><text x="21" y="61" font-size="9">${esc([i.grader === 'Anders' ? 'Graded' : i.grader, i.year].filter(Boolean).join('  '))}</text>
    <text x="200" y="${special ? 60 : 56}" font-size="${i.grade ? 31 : 20}" font-weight="700" text-anchor="end">${esc(i.grade ? i.grade.split(' ').pop() : '?')}</text>
    ${special ? `<text x="200" y="33" font-size="8" font-weight="700" text-anchor="end">${esc(special.toUpperCase())}</text>` : ''}</g>
    <rect x="15" y="80" width="190" height="259" rx="9" fill="#0a2030" fill-opacity=".35" stroke="#e4f3fa" stroke-opacity=".4"/>${art}
    <path d="M12 6h54L10 150V16z" fill="#fff" fill-opacity=".1"/></svg>`;
}
const isSlab = i => i.type === 'Kaart' && i.grader && !i.own;
function picture(i) {
  if (isSlab(i)) return `<div class="pic">${slab(i)}</div>`;
  if (i.photo) return `<div class="pic"><img src="${photoUrl(i)}" alt="${esc(i.name)}"></div>`;
  const inner = i.type === 'Kaart'
    ? `<rect x="42" y="4" width="136" height="194" rx="9" fill="#f7e9c6"/><rect x="51" y="24" width="118" height="86" rx="3" fill="#1d4f70"/>
       <svg x="55" y="29" width="110" height="78" viewBox="0 0 200 180">${LAPRAS}</svg>
       <g fill="#c9b98f"><rect x="51" y="11" width="62" height="7" rx="3"/><rect x="51" y="122" width="118" height="6" rx="3"/><rect x="51" y="136" width="96" height="6" rx="3"/><rect x="51" y="158" width="118" height="6" rx="3"/><rect x="51" y="172" width="74" height="6" rx="3"/></g>`
    : i.type === 'Figuur'
    ? `<ellipse cx="110" cy="180" rx="92" ry="14" fill="#0d2a3f"/><ellipse cx="110" cy="175" rx="92" ry="14" fill="#dcebf3"/><svg x="17" y="8" width="186" height="168" viewBox="0 0 200 180">${LAPRAS}</svg>`
    : `<svg x="8" y="10" width="204" height="184" viewBox="0 0 200 180">${LAPRAS}</svg>`;
  return `<div class="pic"><svg viewBox="0 0 220 198" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Nog geen foto">${inner}</svg></div>`;
}

// Grote kaart die kantelt en glanst onder je vinger.
function bigPicture(i) {
  if (i.type !== 'Kaart' || i.own || !i.photo) return picture(i);
  const foil = /holo|reverse/i.test(i.variant || '') || /\((RR|RRR|SR|HR|SSR|AR)\)|holo|ultra|secret|rainbow/i.test(i.rarity || '');
  return `<div class="pic"><div class="tilt ${isSlab(i) ? 'slabbed' : ''} ${foil ? 'foil' : ''}">${isSlab(i) ? slab(i) : `<img src="${photoUrl(i)}" alt="${esc(i.name)}">`}<i></i></div></div>`;
}
function tilt() {
  const t = $('.tilt');
  if (!t) return;
  t.onpointermove = e => {
    const b = t.parentNode.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
    t.classList.add('live');
    t.style.setProperty('--x', x * 100 + '%'); t.style.setProperty('--y', y * 100 + '%');
    t.style.setProperty('--ry', (x - .5) * 26 + 'deg'); t.style.setProperty('--rx', (.5 - y) * 20 + 'deg');
  };
  t.onpointerleave = t.onpointercancel = () => {
    t.classList.remove('live');
    ['--ry', '--rx'].forEach(k => t.style.setProperty(k, '0deg'));
  };
}
const wave = c => `<svg class="wave ${c}" viewBox="0 0 2400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24${'q75-22 150 0t150 0'.repeat(8)}V60H0z"/></svg>`;

/* ---------- Schermen ---------- */
const actions = h => { $('#actions').innerHTML = h; };
const byId = id => items.find(i => i.id === id);
const posOf = i => i.pos == null || i.pos === '' ? Infinity : Number(i.pos);
const shelfOf = i => i.shelf || 'Overige stukken';
// Volgorde in de vitrine: plank, eigen indeling, en nieuwe stukken achteraan. items staat al op naam.
const shown = () => items.filter(i => i.place === 'vitrine').sort((a, b) =>
  shelfOf(a).localeCompare(shelfOf(b), 'nl', { numeric: true }) || (posOf(a) === posOf(b) ? 0 : posOf(a) - posOf(b)));
let arranging = false;
const empty = (t, p, b = '') => `<div class="empty"><h2>${t}</h2><p>${p}</p>${b}</div>`;

function vitrine() {
  const list = shown();
  if (arranging) {
    actions('<button class="btn main" id="done">Klaar</button>');
    $('#done').onclick = () => { arranging = false; vitrine(); armIdle(); };
  } else {
    actions(`<button class="btn" id="full">Volledig scherm</button>${list.length ? '<button class="btn" id="arrange">Indelen</button><button class="btn main" id="play">Diavoorstelling</button>' : ''}`);
    $('#full').onclick = toggleFull;
    if (list.length) {
      $('#play').onclick = startShow;
      $('#arrange').onclick = () => { arranging = true; vitrine(); armIdle(); };
    }
  }
  const shelves = {};
  list.forEach(i => { const k = shelfOf(i); (shelves[k] = shelves[k] || []).push(i); });
  const names = Object.keys(shelves).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));
  view.innerHTML = `<div class="sea"><div><h1>Mijn Lapras-vitrine</h1><p>${list.length} ${list.length === 1 ? 'stuk' : 'stukken'} te zien. ${arranging ? 'Sleep een stuk naar een andere plek of plank.' : 'Tik op een Lapras voor het verhaal.'}</p></div>${wave('far')}<svg class="swim" viewBox="0 0 200 180" aria-hidden="true">${LAPRAS}</svg>${wave('near')}</div>` +
    (list.length ? names.map(n => `<section class="shelf"><h2>${esc(n)}</h2><div class="row" data-shelf="${esc(shelves[n][0].shelf || '')}">${shelves[n].map(i =>
      `<a class="piece" data-id="${i.id}" draggable="false" href="#/bekijk/${i.id}">${picture(i)}<div class="txt"><strong>${esc(i.name)}</strong><small>${esc(sub(i))}</small>${worth(i) ? `<span class="worth">${worth(i)}</span>` : ''}</div></a>`).join('')}</div></section>`).join('')
      : empty('De vitrine is nog leeg', 'Voeg een Lapras toe en kies "In de vitrine" als plek.', '<div class="btns"><a class="btn" href="#/kaarten">Kaarten kiezen</a><a class="btn" href="#/nieuw">Zelf toevoegen</a></div>')) +
    `<div class="facts"><span><b>Lapras</b> is Pokémon nummer <b>131</b></span><span>Type <b>Water en IJs</b></span><span>Lengte <b>2,5 m</b></span><span>Gewicht <b>220 kg</b></span></div>`;
  view.classList.toggle('arrange', arranging);
  if (arranging) enableDrag();
}

/* Stukken verslepen, met vinger, muis of pijltjestoetsen */
function enableDrag() {
  const rows = [...view.querySelectorAll('.row')];
  const save = guard(async () => {
    const changed = [];
    rows.forEach(row => [...row.children].forEach((el, n) => {
      const i = byId(el.dataset.id);
      if (i && (posOf(i) !== n || (i.shelf || '') !== row.dataset.shelf)) changed.push(Object.assign(i, { pos: n, shelf: row.dataset.shelf }));
    }));
    if (changed.length) await write(s => changed.forEach(i => s.put(i)));
  });
  view.querySelectorAll('.piece').forEach(el => {
    el.onclick = e => e.preventDefault();
    el.oncontextmenu = el.ondragstart = e => e.preventDefault();
    el.onkeydown = e => {
      const next = e.key === 'ArrowLeft' ? el.previousElementSibling : e.key === 'ArrowRight' ? el.nextElementSibling : null;
      if (!next) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft') next.before(el); else next.after(el);
      el.focus(); save();
    };
    el.onpointerdown = e => { if (e.button === 0 && e.isPrimary) drag(e, el, rows, save); };
  });
}
function drag(e, el, rows, save) {
  const id = e.pointerId, box = el.getBoundingClientRect(), dx = e.clientX - box.left, dy = e.clientY - box.top;
  let x = e.clientX, y = e.clientY, ghost = null, frame;
  const place = () => {
    ghost.style.transform = `translate(${x - dx}px,${y - dy}px) rotate(2deg)`;
    const row = rows.reduce((best, r) => {
      const b = r.getBoundingClientRect(), d = Math.max(b.top - y, y - b.bottom, 0);
      return !best || d < best.d ? { r, d } : best;
    }, null).r;
    const next = [...row.children].find(c => c !== el && x < c.getBoundingClientRect().left + c.offsetWidth / 2) || null;
    if (el.parentNode !== row || el.nextElementSibling !== next) row.insertBefore(el, next);
    return row;
  };
  // Schuif mee als je bij de rand van het scherm of de plank komt
  const tick = () => {
    const row = place(), b = row.getBoundingClientRect();
    if (y < 90) scrollBy(0, -12); else if (y > innerHeight - 90) scrollBy(0, 12);
    if (x < b.left + 70) row.scrollLeft -= 12; else if (x > b.right - 70) row.scrollLeft += 12;
    frame = requestAnimationFrame(tick);
  };
  const move = ev => {
    if (ev.pointerId !== id) return;
    x = ev.clientX; y = ev.clientY;
    if (!ghost && Math.hypot(x - e.clientX, y - e.clientY) > 6) {
      ghost = el.cloneNode(true);
      ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true');
      document.body.append(ghost);
      el.classList.add('lifted');
      tick();
    }
  };
  const end = ev => {
    if (ev.pointerId !== id) return;
    ['pointermove', 'pointerup', 'pointercancel'].forEach(t => view.removeEventListener(t, t === 'pointermove' ? move : end));
    cancelAnimationFrame(frame);
    if (ghost) { ghost.remove(); el.classList.remove('lifted'); save(); }
  };
  view.addEventListener('pointermove', move);
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  // Op view, want het stuk zelf verhuist tijdens het slepen
  view.setPointerCapture(id);
}

/* Map: bladen met negen vakjes, op volgorde van verschijnen */
let leaf = 0;
const order = i => i.sort || (i.year || '9999') + '~' + i.name;
const inMap = () => items.filter(i => i.place === 'map').sort((a, b) => order(a).localeCompare(order(b), 'nl', { numeric: true }));
const wide = matchMedia('(min-width: 821px)');
function map(turn) {
  const list = inMap();
  actions('<a class="btn main" href="#/kaarten">Kaarten kiezen</a>');
  if (!list.length) {
    view.innerHTML = `<div class="head"><h1>Mijn map</h1></div>` + empty('De map is nog leeg', 'Kies je kaarten uit de lijst met alle Lapras-kaarten. De plaatjes komen er vanzelf bij.', '<a class="btn" href="#/kaarten">Kaarten kiezen</a>');
    return;
  }
  const per = wide.matches ? 2 : 1, pages = Math.ceil(list.length / 9), last = Math.ceil(pages / per) - 1;
  leaf = Math.min(Math.max(leaf, 0), last);
  const page = n => `<div class="page">${Array.from({ length: 9 }, (_, k) => {
    const i = list[n * 9 + k];
    return i ? `<a class="pocket" href="#/bekijk/${i.id}">${i.photo && !isSlab(i) ? `<img src="${photoUrl(i)}" alt="${esc(i.name + ', ' + (i.set || ''))}">` : `<span>${picture(i)}<b>${esc(i.set || i.name)}</b></span>`}</a>` : '<div class="pocket"></div>';
  }).join('')}</div>`;
  view.innerHTML = `<div class="head"><h1>Mijn map</h1><p>${list.length} ${list.length === 1 ? 'kaart' : 'kaarten'}</p></div>
    <div class="binder ${turn ? (turn > 0 ? 'next' : 'prev') : ''}">${page(leaf * per)}${per === 2 ? page(leaf * per + 1) : ''}</div>
    <div class="turn"><button class="btn" id="pv" ${leaf ? '' : 'disabled'}>Vorige</button><span>Pagina ${leaf * per + 1}${per === 2 && leaf * 2 + 2 <= pages ? ' en ' + (leaf * 2 + 2) : ''} van ${pages}</span><button class="btn" id="nx" ${leaf < last ? '' : 'disabled'}>Volgende</button></div>`;
  const move = d => { if (leaf + d >= 0 && leaf + d <= last) { leaf += d; map(d); } };
  $('#pv').onclick = () => move(-1); $('#nx').onclick = () => move(1);
  let x0 = null;
  const b = $('.binder');
  b.ontouchstart = e => { x0 = e.touches[0].clientX; };
  b.ontouchend = e => { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 60) move(d < 0 ? 1 : -1); };
}
wide.addEventListener('change', () => { if (location.hash === '#/map') map(); });

/* ---------- Kaarten online kiezen (TCGdex) ---------- */
const API = 'https://api.tcgdex.net/v2/';
const LANGS = { en: 'Engels', ja: 'Japans', de: 'Duits', fr: 'Frans', it: 'Italiaans', es: 'Spaans' };
// Kaarten waarvan TCGdex geen plaatje heeft
const SPARE = { 'sm7.5-21': 'sm75/21', 'swsh12.5gg-GG05': 'swsh12pt5gg/GG05', 'swsh4.5sv-SV110': 'swsh45sv/SV110', 'swsh4.5sv-SV111': 'swsh45sv/SV111', '2019sm-5': 'mcd19/5', '2022swsh-6': 'mcd22/6', 'mfb-31': '524056', 'CLB-008': '527994', 'CAL22-048': '283291', '7EL-031': '586503' };
const shopImage = (n, big) => `https://tcgplayer-cdn.tcgplayer.com/product/${n}_${big ? 'in_1000x1000' : '200w'}.jpg`;
const JA_SETS = { PMCG3: 'Mystery of the Fossils', VS1: 'Pokémon VS', E5: 'Mysterious Mountains', PCG5: 'Mirage Forest', SM1S: 'Collection Sun', SM6a: 'Dragon Storm', SM7a: 'Thunderclap Spark', SM9: 'Tag Bolt', SM11: 'Miracle Twin', S6H: 'Silver Lance', S9: 'Star Birth', S12a: 'VSTAR Universe', SV2a: 'Pokémon Card 151', SV3a: 'Raging Surf', SV7: 'Stellar Miracle', SV9a: 'Heat Wave Arena', MC: 'Start Deck 100 Battle Collection', M6a: '30th Celebration', 'M-P': 'Mega Promo' };
// Japanse kaarten die niet in de lijst van TCGdex staan. Gegevens: pokemon-card.com en Bulbapedia.
// id: [naam, set, nummer, datum, zeldzaamheid, illustrator]
const JA_EXTRA = {
  'VEND2-0': ['Lapras', 'Expansion Sheet 2 (Vending)', '', '1998', 'Common', ''],
  'QSG-0': ['Lapras', 'Quick Starter Gift Set', '', '1998-12-04', '', ''],
  'SIJ-0': ['Lapras', 'Southern Islands', '', '1999-07-17', '', ''],
  'MUD-001': ['Lapras ex', 'Mudkip Constructed Starter Deck', '001/019', '2003-01-31', '', ''],
  'DP4-0': ['Lapras', 'Dawn Dash', '', '2007-10-26', 'Rare', 'Atsuko Nishida'],
  'DPtP-001': ['Lapras', 'Palkia Half Deck', '001/013', '2008-10-10', '', 'Mitsuhiro Arita'],
  'L1a-021': ['Lapras', 'HeartGold Collection', '021/070', '2009-10-09', 'Rare', 'Suwama Chiaki'],
  'L-P-058': ['Lapras', 'L-P Promo', '058/L-P', '2010', 'Promo', 'Masakazu Fukuda'],
  'BW3b-015': ['Lapras', 'Hail Blizzard', '015/052', '2011-09-16', 'Uncommon', 'Kouki Saitou'],
  'BKR-005': ['Lapras', 'Reshiram-EX Battle Strength Deck', '005/018', '2011-10-21', '', 'Mizue'],
  'BW9-013': ['Lapras', 'Megalo Cannon', '013/076', '2013-03-15', 'Common', 'Kouki Saitou'],
  'XY1b-018': ['Lapras', 'Collection Y', '018/060', '2013-12-13', 'Rare', 'Hitoshi Ariga'],
  'XYF-006': ['Lapras', 'Golduck BREAK + Palkia-EX Combo Deck', '006/016', '2015-10-09', '', 'kirisAki'],
  'SMH-023': ['Lapras GX', 'GX Start Deck Water Lapras', '023/131', '2018', '', '5ban Graphics'],
  'SMI-006': ['Lapras', 'Vaporeon-GX Starter Set', '006/038', '2018-11-23', '', 'Saya Tsuruta'],
  'SMK-007': ['Lapras', 'Misty Trainer Battle Deck', '007/031', '2019-01-25', '', 'Ken Sugimori'],
  'SML-016': ['Lapras', 'Family Pokémon Card Game', '016/051', '2019-03-15', '', 'kodama'],
  'SA-005': ['Lapras', 'V Starter Set Water', '005/023', '2019-11-29', '', 'Kazuma Koda'],
  'S1W-014': ['Lapras V', 'Sword', '014/060', '2019-12-06', 'Double Rare (RR)', 'Hasuno'],
  'S1W-015': ['Lapras VMAX', 'Sword', '015/060', '2019-12-06', 'Triple Rare (RRR)', '5ban Graphics'],
  'S1W-062': ['Lapras V', 'Sword', '062/060', '2019-12-06', 'Super Rare (SR)', '5ban Graphics'],
  'S1W-069': ['Lapras VMAX', 'Sword', '069/060', '2019-12-06', 'Hyper Rare (HR)', ''],
  'S4a-031': ['Lapras V', 'Shiny Star V', '031/190', '2020-11-20', 'Double Rare (RR)', 'Hasuno'],
  'S4a-032': ['Lapras VMAX', 'Shiny Star V', '032/190', '2020-11-20', 'Triple Rare (RRR)', '5ban Graphics'],
  'S4a-311': ['Lapras V', 'Shiny Star V', '311/190', '2020-11-20', 'Shiny Super Rare (SSR)', '5ban Graphics'],
  'S4a-312': ['Lapras VMAX', 'Shiny Star V', '312/190', '2020-11-20', 'Shiny Super Rare (SSR)', '5ban Graphics'],
  'SGI-001': ['Lapras', 'Inteleon VMAX High-Class Deck', '001/022', '2021', '', 'Naoki Saito'],
  'SI-086': ['Lapras', 'Start Deck 100', '086/414', '2021-12-17', '', 'Naoki Saito'],
  'S10b-023': ['Lapras', 'Pokémon GO', '023/071', '2022-06-17', 'Rare', 'N-DESIGN Inc.'],
  'SVD-022': ['Lapras', 'ex Start Deck Water Greninja', '022/139', '2023-07-07', '', 'matazo'],
  'CLL-008': ['Lapras', 'Pokémon Card Game Classic', '008/032', '2023', '', ''],
  'SVI-012': ['Lapras', 'Pokémon Card Game Battle Academy', '012/066', '2024-03-08', '', 'rika']
};
JA_EXTRA['SV2a-131PB'] = ['Lapras (Poké Ball)', 'Pokémon Card 151', '131/165', '2023-06-16', 'Uncommon', 'LINNE'];
JA_EXTRA['SV2a-131MB'] = ['Lapras (Master Ball)', 'Pokémon Card 151', '131/165', '2023-06-16', 'Uncommon', 'LINNE'];
// Engelse kaarten die ontbreken, met als laatste de set waar ze in de lijst achteraan komen
const EN_EXTRA = {
  'CAL22-048': ['Lapras (Holiday Calendar)', 'Sword & Shield', '048/202', '2022-09-01', 'Promo', 'Kazuma Koda', 'swsh10.5'],
  'CLB-008': ['Lapras', 'Pokémon TCG Classic', '008/034', '2023-11-17', 'Classic Collection (Holo)', 'Suwama Chiaki', 'sv03.5'],
  '7EL-031': ['Lapras (7-Eleven)', 'Stellar Crown', '031/142', '2024-09-11', 'Promo', 'rika', 'sv07']
};
const EXTRA_CARDS = { ja: JA_EXTRA, en: EN_EXTRA };
const extraCard = (l, id) => EXTRA_CARDS[l] && EXTRA_CARDS[l][id];
// Japanse plaatjes die wel bestaan maar niet in de lijst staan: met / = TCGdex, alleen cijfers = TCGplayer, anders Scrydex
const JA_ART = {
  'S4a-031': 'S/S4a/031', 'S4a-032': 'S/S4a/032', 'S4a-311': 'S/S4a/311', 'S4a-312': 'S/S4a/312',
  'S1W-014': 'S/S1W/014', 'S1W-015': 'S/S1W/015', 'S1W-062': 'S/S1W/062', 'S1W-069': 'swsh1w_ja-69', 'S10b-023': 'S/S10b/023', 'S6H-018': 'S/S6H/018',
  'SM11-012': 'SM/SM11/012', 'SM1S-016': 'SM/SM1S/016', 'SM1S-061': 'SM/SM1S/061', 'SM1S-067': 'sm1s_ja-67', 'SM6a-017': 'SM/SM6a/017', 'SM7a-017': 'SM/SM7a/017', 'SM9-029': 'SM/SM9/029',
  'PMCG3-022': 'base3_ja-22', 'VS1-041': 'vs1_ja-41', 'VS1-057': 'vs1_ja-57', 'E5-029': 'ecard5_ja-29', 'PCG5-022': 'pcg5_ja-22', 'BW3b-015': 'bw3h_ja-15', 'BW9-013': 'bw9_ja-13', 'XY1b-018': 'xy1y_ja-18',
  'SV2a-131PB': '566673', 'L1a-021': 'l1hg_ja-21', 'VEND2-0': '617491', 'SIJ-0': '607953', 'MUD-001': '613997', 'DP4-0': '606848', 'DPtP-001': '609054', 'L-P-058': '608597', 'BKR-005': '604690', 'XYF-006': '605374', 'SMH-023': '599238', 'SMI-006': '596676', 'SMK-007': '596575', 'SML-016': '596497', 'SA-005': '596081', 'SGI-001': '593932', 'SI-086': '595621', 'SVD-022': '588907', 'CLL-008': '591882', 'SVI-012': '593374',
  'MC-159': 'mc_ja-159', 'MC-160': 'mc_ja-160', 'M6a-011': 'm6a_ja-11', 'M6a-106': 'm6a_ja-106', 'M-P-002': 'mp_ja-2'
};
function jaArt(id, big) {
  const a = JA_ART[id];
  if (/^\d+$/.test(a || '')) return shopImage(a, big);
  return !a ? '' : a.includes('/') ? `https://assets.tcgdex.net/ja/${a}/${big ? 'high' : 'low'}.webp` : `https://images.scrydex.com/pokemon/${a}/${big ? 'large' : 'small'}`;
}
const JA_DATES = { PMCG3: '1997-06-21', VS1: '2001-07-19', E5: '2002-10-04', PCG5: '2005-06-30', SM1S: '2016-12-09', SM6a: '2018-04-06', SM7a: '2018-08-03', SM9: '2018-12-07', SM11: '2019-05-31', S6H: '2021-04-23', S9: '2022-01-14', S12a: '2022-12-02', SV2a: '2023-06-16', SV3a: '2023-09-22', SV7: '2024-07-19', SV9a: '2025-03-14', 'M-P': '2025-07-28', MC: '2025-12-19', M6a: '2026-09-16' };
// Zeldzaamheid die TCGdex bij Japanse kaarten niet geeft
const JA_RARITY = { 'SV7-019': 'Double Rare (RR)', 'SV7-117': 'Super Rare (SR)', 'SM1S-016': 'Double Rare (RR)', 'SM1S-061': 'Super Rare (SR)', 'SM1S-067': 'Hyper Rare (HR)', 'SV9a-072': 'Art Rare (AR)', 'S12a-177': 'Art Rare (AR)', 'M6a-106': 'Art Rare (AR)' };
const setName = (l, s) => (l === 'ja' && JA_SETS[s.id]) || s.name;
const lists = {}, setInfo = {}, picked = new Set();
let lang = 'en', find = '';
const getJson = async u => { const r = await fetch(API + u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const setOf = id => id.slice(0, id.lastIndexOf('-'));
const imageUrl = (c, l, big) => c.image ? `${c.image}/${big ? 'high' : 'low'}.webp`
  : l === 'ja' ? jaArt(c.id, big) : /^\d+$/.test(SPARE[c.id] || '') ? shopImage(SPARE[c.id], big) : SPARE[c.id] ? `https://images.pokemontcg.io/${SPARE[c.id]}${big ? '_hires' : ''}.png` : '';
function cardName(n) {
  if (!/[\u3040-\u30ff]/.test(n)) return n;
  const kind = (n.match(/GX|ex|VMAX|V$/) || [''])[0];
  return `${/カスミ|ミスティ/.test(n) ? "Misty's " : /プライス/.test(n) ? "Pryce's " : ''}Lapras${kind ? ' ' + kind : ''}`;
}
async function loadList(l) {
  if (lists[l]) return lists[l];
  const [dex, named, sets] = await Promise.all([getJson(l + '/cards?dexId=131'), getJson(l + '/cards?name=' + encodeURIComponent({ ja: 'ラプラス', fr: 'Lokhlass' }[l] || 'lapras')), getJson(l + '/sets')]);
  const pos = {}, all = {};
  sets.forEach((s, n) => { pos[s.id] = { n, name: setName(l, s) }; });
  dex.concat(named).forEach(c => { all[c.id] = c; });
  // Pokémon Pocket (sets A1, B2a, P-A) is alleen digitaal
  Object.keys(EXTRA_CARDS[l] || {}).forEach(id => {
    const [name, set, num, date, , , after] = EXTRA_CARDS[l][id];
    if (!all[id]) all[id] = { id, name, localId: num.split('/')[0], set: { name: set, date, n: after && pos[after] ? pos[after].n + .5 : 999 } };
  });
  return lists[l] = Object.values(all).filter(c => !/^([AB]\d|P-[AB]$)/.test(setOf(c.id)))
    .map(c => ({ ...c, name: cardName(c.name), set: c.set || pos[setOf(c.id)] || { n: 999, name: setOf(c.id) } }))
    .map(c => l === 'ja' ? { ...c, date: c.set.date || JA_DATES[setOf(c.id)] || '9999' } : c)
    .sort((a, b) => (l === 'ja' ? a.date.localeCompare(b.date) || a.set.name.localeCompare(b.set.name) : a.set.n - b.set.n) || String(a.localId).localeCompare(String(b.localId), 'en', { numeric: true }));
}
const owned = key => items.filter(i => i.cardId === key);
async function kaarten() {
  actions('<a class="btn" href="#/nieuw">Zelf toevoegen</a>');
  view.innerHTML = `<div class="head"><h1>Kies je kaarten</h1><p id="have"></p></div>
    <div class="filters two"><input id="q" type="search" placeholder="Zoek op naam, set of nummer" aria-label="Zoeken" value="${esc(find)}">
    <select id="lang" aria-label="Taal van de kaart">${Object.keys(LANGS).map(l => `<option value="${l}" ${l === lang ? 'selected' : ''}>${LANGS[l]}</option>`).join('')}</select></div>
    <div id="list"><p>Kaarten ophalen…</p></div>
    <div id="tray" hidden><strong id="n"></strong><button class="btn main" data-to="map">In de map</button><button class="btn main" data-to="graded">Graded, in de vitrine</button><button class="btn" data-to="wens">Verlanglijst</button><button class="btn" data-to="">Wissen</button></div>`;
  const here = () => location.hash === '#/kaarten' && $('#tray');
  const mark = () => { $('#tray').hidden = !picked.size; $('#n').textContent = `${picked.size} ${picked.size === 1 ? 'kaart' : 'kaarten'} gekozen`; };
  const draw = async () => {
    const l = lang;
    let all;
    try { all = await loadList(l); }
    catch (e) {
      console.error(e);
      if (here() && l === lang) { $('#list').innerHTML = empty('De kaarten kunnen niet worden opgehaald', 'Controleer of de tablet internet heeft en probeer het opnieuw.', '<button class="btn" id="again">Opnieuw proberen</button>'); $('#again').onclick = draw; }
      return;
    }
    if (!here() || l !== lang) return;
    const words = find.trim().toLowerCase().split(/\s+/);
    const cards = all.filter(c => { const t = `${c.name} ${c.set.name} ${setOf(c.id)} ${c.localId} ${c.date || ''}`.toLowerCase(); return words.every(w => t.includes(w)); });
    $('#have').textContent = `Je hebt ${all.filter(c => owned(l + ':' + c.id).some(i => i.place !== 'wens')).length} van de ${all.length} ${LANGS[l]}e kaarten in deze lijst`;
    $('#list').innerHTML = cards.length ? `<div class="grid pick">${cards.map(c => {
      const key = l + ':' + c.id, own = owned(key), src = imageUrl(c, l);
      return `<button class="card" data-key="${esc(key)}" aria-pressed="${picked.has(key)}"><span class="pic">${src ? `<img loading="lazy" src="${esc(src)}" alt="">` : '<span class="none">Geen plaatje online</span>'}</span>
        <span class="txt"><strong>${esc(c.name)}</strong><small>${esc(`${c.set.name} ${c.localId}`.trim())}${c.date && c.date !== '9999' ? ', ' + c.date.slice(0, 4) : ''}</small>${own.length ? `<em>${own.length > 1 ? own.length + ' keer in je lijst' : PLACES[own[0].place]}</em>` : ''}</span></button>`;
    }).join('')}</div><p class="source">Gegevens en plaatjes komen vooral van TCGdex. Staat je kaart er niet bij, gebruik dan "Zelf toevoegen".</p>` : empty('Niets gevonden', 'Probeer een andere set of een ander nummer.');
    $('#list').querySelectorAll('.pick .card').forEach(b => b.onclick = () => {
      const k = b.dataset.key, on = !picked.has(k);
      if (on) picked.add(k); else picked.delete(k);
      b.setAttribute('aria-pressed', on); mark();
    });
  };
  $('#q').oninput = e => { find = e.target.value; draw(); };
  $('#lang').onchange = e => { lang = e.target.value; $('#list').innerHTML = '<p>Kaarten ophalen…</p>'; draw(); };
  const buttons = [...$('#tray').querySelectorAll('button')];
  buttons.forEach(b => b.onclick = guard(async () => {
    const to = b.dataset.to;
    if (!to) { picked.clear(); mark(); return draw(); }
    buttons.forEach(x => { x.disabled = true; });
    const label = $('#n');
    try {
      const res = await addCards([...picked], to, (a, z) => { label.textContent = `${a} van ${z} opgehaald`; });
      toast(res.failed ? `${res.done} toegevoegd. ${res.failed} niet opgehaald en nog geselecteerd.` : `${res.done} ${res.done === 1 ? 'kaart' : 'kaarten'} toegevoegd`);
      if (!here()) return;
      if (!res.failed) go(to === 'map' ? '#/map' : to === 'graded' ? '#/cijfers' : '#/wens');
    } finally { if (here()) { buttons.forEach(x => { x.disabled = false; }); mark(); draw(); } }
  }));
  mark();
  await draw();
}
async function addCards(keys, to, progress) {
  let done = 0, failed = 0;
  for (const key of keys) {
    try {
      const item = await fetchCard(key);
      item.place = to === 'graded' ? 'vitrine' : to;
      if (to === 'graded') { item.grader = 'PSA'; item.shelf = 'Graded kaarten'; }
      // Van de verlanglijst gevonden: verplaats in plaats van dubbel toevoegen
      const wish = to !== 'wens' && owned(key).find(i => i.place === 'wens');
      if (wish) { item.id = wish.id; item.story = wish.story || ''; items = items.filter(i => i !== wish); }
      await write(s => s.put(item));
      picked.delete(key); done++;
    } catch (e) { if (e && e.name === 'QuotaExceededError') { await refresh(); throw e; } console.error(key, e); failed++; }
    progress(done, keys.length);
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  await refresh();
  return { done, failed };
}
async function fetchCard(key) {
  const l = key.slice(0, 2), id = key.slice(3);
  const blank = { id: newId(), type: 'Kaart', shelf: '', lang: LANGS[l], variant: '', state: '', grader: '', grade: '', cert: '', price: '', story: '', cardId: key };
  if (extraCard(l, id)) {
    const [name, set, num, date, rarity, artist] = extraCard(l, id);
    return addPhoto({ ...blank, name, set: `${set} ${num}`.trim(), year: date.slice(0, 4), rarity, artist, sort: `${date}~${num.split('/')[0]}` }, imageUrl({ id }, l, true));
  }
  const c = await getJson(`${l}/cards/${encodeURIComponent(id)}`);
  const sk = l + '/sets/' + encodeURIComponent(c.set.id);
  const set = setInfo[sk] = setInfo[sk] || await getJson(sk);
  const v = c.variants || {}, kinds = [v.normal && 'Normaal', v.holo && 'Holo', v.reverse && 'Reverse holo'].filter(Boolean);
  const item = {
    ...blank, name: cardName(c.name), set: `${setName(l, set)} ${c.localId}${set.cardCount && set.cardCount.official ? '/' + set.cardCount.official : ''}`,
    year: (set.releaseDate || '').slice(0, 4), variant: kinds.length === 1 && !(l === 'ja' && v.normal) ? kinds[0] : '',
    rarity: l === 'ja' && JA_RARITY[id] ? JA_RARITY[id] : c.rarity && c.rarity !== 'None' ? c.rarity : '', artist: c.illustrator || '', sort: `${set.releaseDate || '9999'}~${c.localId}`
  };
  return addPhoto(item, imageUrl(c, l, true));
}
// Kaarten die eerder zonder plaatje zijn toegevoegd, krijgen het alsnog.
async function fillPhotos() {
  let n = 0;
  for (const { id, cardId } of items.filter(i => i.cardId && !i.photo && !i.bare)) {
    const l = cardId.slice(0, 2), cid = cardId.slice(3);
    try {
      const src = imageUrl({ id: cid }, l, true) || (extraCard(l, cid) ? '' : imageUrl(await getJson(`${l}/cards/${encodeURIComponent(cid)}`), l, true));
      if (!src) continue;
      const { photo } = await addPhoto({}, src), now = byId(id);
      if (!photo || !now || now.photo) continue;
      await write(s => s.put(Object.assign(now, { photo })));
      n++;
    } catch (e) { console.error(cardId, e); }
  }
  if (n && show.hidden && !arranging && /^#\/(vitrine|map|collectie|wens|bekijk|item)/.test(location.hash)) render();
}
async function addPhoto(item, src) {
  if (src) {
    const r = await fetch(src);
    if (r.ok) { const b = await r.blob(); item.photo = b.size > 300000 ? await shrink(b) : b; }
    else if (r.status !== 404) throw new Error('plaatje ' + r.status);
  }
  return item;
}

/* Cijfers van graded kaarten in een keer invullen */
const options = (list, cur) => list.map(t => `<option ${t === cur ? 'selected' : ''}>${t}</option>`).join('');
const ungraded = () => items.filter(i => i.grader && !i.grade && i.place !== 'wens');
function cijfers() {
  const l = ungraded();
  actions('<a class="btn" href="#/vitrine">Later invullen</a>');
  if (!l.length) { view.innerHTML = empty('Alle cijfers zijn ingevuld', 'Je graded kaarten staan in de vitrine.', '<a class="btn" href="#/vitrine">Naar de vitrine</a>'); return; }
  view.innerHTML = `<div class="head"><h1>Cijfers invullen</h1><p>Neem ze over van het label op de houder.</p></div>
    <form class="grades">${l.map(i => `<fieldset data-id="${i.id}"><legend>${esc(i.name)}, ${esc(i.set)}</legend>${picture({ ...i, grader: '' })}
      <label>Bedrijf<select name="grader">${options(GRADERS, i.grader)}</select></label><label>Cijfer<select name="grade"><option value="">Kies</option>${options(GRADES, '')}</select></label>
      <label>Certificaatnummer<input name="cert" inputmode="numeric" value="${esc(i.cert)}"></label></fieldset>`).join('')}<button class="btn main">Opslaan</button></form>`;
  $('form').onsubmit = guard(async e => {
    e.preventDefault();
    const upd = [...e.target.querySelectorAll('fieldset')].map(f => {
      const o = { ...byId(f.dataset.id) };
      f.querySelectorAll('select,input').forEach(x => { o[x.name] = x.value.trim(); });
      return o;
    });
    await write(s => upd.forEach(i => s.put(i))); await refresh();
    toast('Opgeslagen'); go('#/vitrine');
  });
}

/* Waardes van graded kaarten bijwerken */
const graded = () => items.filter(i => i.type === 'Kaart' && i.grader && i.place !== 'wens');
function searchFor(i) {
  const num = (String(i.set || '').match(/\S*\d\S*\/\S+$/) || [''])[0];
  const lang = i.lang === 'Japans' ? 'Japanese' : '';
  const base = [i.name, num || i.set, lang].filter(Boolean).join(' ');
  return {
    ebay: 'https://www.ebay.nl/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw=' + encodeURIComponent([i.grader === 'Anders' ? '' : i.grader, i.grade, base].filter(Boolean).join(' ')),
    chart: 'https://www.pricecharting.com/search-products?type=prices&q=' + encodeURIComponent([i.name, num ? num.split('/')[0].replace(/^0+/, '') : i.set, lang].filter(Boolean).join(' '))
  };
}
function waardes() {
  const l = graded();
  actions('<a class="btn" href="#/collectie">Terug</a>');
  if (!l.length) { view.innerHTML = empty('Je hebt nog geen graded kaarten', 'Voeg ze toe via "Kaarten kiezen".', '<a class="btn" href="#/kaarten">Kaarten kiezen</a>'); return; }
  view.innerHTML = `<div class="head"><h1>Waardes bijwerken</h1><p>Bekijk recente verkopen en vul in wat je kaart nu waard is.</p></div>
    <form class="grades worths">${l.map(i => { const s = searchFor(i); return `<fieldset data-id="${i.id}"><legend>${esc(i.name)}, ${esc([i.set, gradeText(i)].filter(Boolean).join(', '))}</legend>${picture({ ...i, grader: '' })}
      <div class="look"><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(s.ebay)}">Verkocht op eBay</a><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(s.chart)}">PriceCharting</a></div>
      <label>Waarde in euro<input name="value" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(i.value)}"><small>${i.valued ? 'Ingevuld op ' + showDate(i.valued) : 'Nog niet ingevuld'}</small></label></fieldset>`; }).join('')}<button class="btn main">Opslaan</button></form>`;
  // Direct bewaren per kaart: tijdens het opzoeken kan Android de app op de achtergrond sluiten
  const store = guard(async f => {
    const i = byId(f.dataset.id), el = f.querySelector('input'), v = el.value.trim();
    if (!i || !el.checkValidity() || v === String(i.value == null ? '' : i.value)) return;
    await write(s => s.put(Object.assign(i, { value: v, valued: v ? today() : '' })));
    f.querySelector('small').textContent = v ? 'Ingevuld op ' + showDate(i.valued) : 'Nog niet ingevuld';
  });
  const sets = [...view.querySelectorAll('fieldset')];
  sets.forEach(f => { f.querySelector('input').onchange = () => store(f); });
  $('form').onsubmit = async e => { e.preventDefault(); for (const f of sets) await store(f); toast('Opgeslagen'); go('#/collectie'); };
}

const filter = { q: '', type: '', place: '' };
function collectie(wens) {
  const base = items.filter(i => (i.place === 'wens') === wens);
  actions(`<a class="btn" href="#/nieuw${wens ? '/wens' : ''}">Zelf toevoegen</a><a class="btn main" href="#/kaarten">Kaarten kiezen</a>`);
  const todo = wens ? 0 : ungraded().length;
  const total = base.reduce((s, i) => s + (hasValue(i) ? Number(i.value) : 0), 0);
  const spent = base.reduce((s, i) => s + (Number(i.price) || 0), 0);
  view.innerHTML = `<div class="head"><h1>${wens ? 'Verlanglijst' : 'Collectie'}</h1><p>${base.length} ${base.length === 1 ? 'stuk' : 'stukken'}${spent ? `, ${wens ? 'richtprijs' : 'aankoop'} samen ${euro(spent)}` : ''}</p></div>` +
    (wens ? '' : `<div class="filters"><input id="q" type="search" placeholder="Zoek op naam, set of verhaal" aria-label="Zoeken" value="${esc(filter.q)}">
      <select id="ft" aria-label="Type"><option value="">Alle types</option>${TYPES.map(t => `<option ${filter.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <select id="fp" aria-label="Plek"><option value="">Alle plekken</option>${['vitrine', 'map', 'opgeborgen'].map(p => `<option value="${p}" ${filter.place === p ? 'selected' : ''}>${PLACES[p]}</option>`).join('')}</select></div>`) +
    (todo ? `<p class="todo">${todo} graded ${todo === 1 ? 'kaart heeft' : 'kaarten hebben'} nog geen cijfer. <a href="#/cijfers">Cijfers invullen</a></p>` : '') + (!wens && graded().length ? `<p class="todo">${total ? `Waarde van je collectie: <b>${money(total)}</b>. ` : ''}<a href="#/waardes">Waardes van graded kaarten bijwerken</a></p>` : '') + `<div id="list"></div>`;
  const draw = () => {
    const q = filter.q.trim().toLowerCase();
    const l = wens ? base : base.filter(i => (!filter.type || i.type === filter.type) && (!filter.place || i.place === filter.place) &&
      (!q || [i.name, i.set, i.story, i.year, i.lang, i.shelf, gradeText(i), i.artist].join(' ').toLowerCase().includes(q)));
    $('#list').innerHTML = l.length ? `<div class="grid">${l.map(i => `<a class="card" href="#/item/${i.id}">${picture(i)}<div class="txt"><strong>${esc(i.name)}</strong><small>${esc(sub(i))}</small><small>${wens ? (i.price !== '' && i.price != null ? 'Richtprijs ' + euro(i.price) : '') : PLACES[i.place] + (i.place === 'vitrine' && i.shelf ? ', ' + esc(i.shelf) : '')}</small>${!wens && hasValue(i) ? `<small><b>${money(i.value)}</b></small>` : ''}</div></a>`).join('')}</div>`
      : base.length ? empty('Niets gevonden', 'Pas je zoekwoord of filters aan.')
      : wens ? empty('Je verlanglijst is leeg', 'Zet hier de Laprassen op die je nog zoekt.')
      : empty('Je collectie is nog leeg', 'Begin met "Kaarten kiezen" en vink aan wat je hebt.');
  };
  if (!wens) {
    $('#q').oninput = e => { filter.q = e.target.value; draw(); };
    $('#ft').onchange = e => { filter.type = e.target.value; draw(); };
    $('#fp').onchange = e => { filter.place = e.target.value; draw(); };
  }
  draw();
}

// Bezoekers (visitor) zien geen prijs en geen knoppen om te wijzigen.
function detail(i, visitor) {
  actions(`<a class="btn" href="#/${visitor ? (i.place === 'map' ? 'map' : 'vitrine') : i.place === 'wens' ? 'wens' : 'collectie'}">Terug</a>`);
  const rows = [['Type', i.type], ['Set of merk', i.set], ['Jaar', i.year], ['Taal', i.lang], ['Uitvoering', i.variant], ['Zeldzaamheid', i.rarity], ['Illustrator', i.artist], ['Graded', gradeText(i)], ['Staat', i.state]];
  if (hasValue(i) && i.place !== 'wens' && (!visitor || worth(i))) rows.push(['Waarde', money(i.value) + (i.valued ? ` (${showDate(i.valued)})` : '')]);
  if (!visitor) rows.push(['Certificaat', i.cert], ['Plek', PLACES[i.place] + (i.place === 'vitrine' && i.shelf ? ', ' + i.shelf : '')],
    [i.place === 'wens' ? 'Richtprijs' : 'Aankoopprijs', i.price !== '' && i.price != null ? euro(i.price) : '']);
  view.innerHTML = `<article class="detail">${bigPicture(i)}<div><h1>${esc(i.name)}</h1>${i.story ? `<p class="story">${esc(i.story)}</p>` : ''}
    <dl>${rows.filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>
    ${visitor ? '' : `<div class="btns"><a class="btn main" href="#/bewerk/${i.id}">Bewerken</a>${i.place === 'wens' ? '<button class="btn" id="got">Gevonden, naar collectie</button>' : ''}<button class="btn danger" id="del">Verwijderen</button></div>`}</div></article>`;
  tilt();
  if (visitor) return;
  if ($('#got')) $('#got').onclick = guard(async () => {
    await write(s => s.put({ ...i, place: i.type === 'Kaart' ? 'map' : 'opgeborgen' })); await refresh();
    toast('Gefeliciteerd! Toegevoegd aan je collectie'); go('#/item/' + i.id);
  });
  sure($('#del'), 'Tik nog eens om definitief te verwijderen', async () => {
    await write(s => s.delete(i.id)); await refresh();
    toast('Verwijderd'); go(i.place === 'wens' ? '#/wens' : '#/collectie');
  });
}

function form(i, startPlace) {
  const isNew = !i;
  i = i || { type: 'Kaart', place: startPlace || 'vitrine' };
  const back = isNew ? (startPlace ? '#/wens' : '#/collectie') : '#/item/' + i.id;
  actions(`<a class="btn" href="${back}">Annuleren</a>`);
  const inp = (k, label, attrs = '') => `<label>${label}<input name="${k}" value="${esc(i[k])}" ${attrs}></label>`;
  const shelves = [...new Set(items.map(x => x.shelf).filter(Boolean))];
  view.innerHTML = `<div class="head"><h1>${isNew ? 'Lapras toevoegen' : 'Lapras bewerken'}</h1></div>
  <form autocomplete="off"><div class="photo"><div id="prev"></div>
    <label class="btn">Foto maken<input type="file" accept="image/*" capture="environment"></label>
    <label class="btn">Kies uit galerij<input type="file" accept="image/*"></label>
    <button type="button" class="btn danger" id="nophoto">Foto weghalen</button></div>
  <div class="fields">
    <label class="wide">Naam<input name="name" required maxlength="120" value="${esc(i.name)}"></label>
    <label>Type<select name="type">${TYPES.map(t => `<option ${t === i.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Plek<select name="place">${Object.keys(PLACES).map(p => `<option value="${p}" ${p === i.place ? 'selected' : ''}>${PLACES[p]}</option>`).join('')}</select></label>
    <label id="shelf">Plank in de vitrine<input name="shelf" list="shelves" placeholder="Bijvoorbeeld Plank 1" value="${esc(i.shelf)}"></label>
    <datalist id="shelves">${shelves.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    ${inp('set', 'Set of merk')}${inp('year', 'Jaar', 'inputmode="numeric" maxlength="9"')}${inp('lang', 'Taal')}
    <label class="c">Uitvoering<input name="variant" list="variants" placeholder="Bijvoorbeeld Holo" value="${esc(i.variant)}"></label><datalist id="variants"><option value="Normaal"><option value="Holo"><option value="Reverse holo"><option value="1st Edition"></datalist>
    <label class="c">Graded door<select name="grader"><option value="">Niet graded</option>${options(GRADERS, i.grader)}</select></label>
    <label class="c g">Cijfer<select name="grade"><option value="">Kies</option>${options(GRADES, i.grade)}</select></label>
    <label class="c g">Certificaatnummer<input name="cert" inputmode="numeric" value="${esc(i.cert)}"></label>
    ${inp('state', 'Staat', 'placeholder="Bijvoorbeeld Near Mint"')}${inp('price', 'Aankoopprijs in euro', 'type="number" min="0" step="0.01" inputmode="decimal"')}${inp('value', 'Waarde nu in euro', 'type="number" min="0" step="0.01" inputmode="decimal"')}
    <label class="wide">Verhaal<textarea name="story" placeholder="Waar komt deze Lapras vandaan? Bezoekers lezen dit bij de vitrine.">${esc(i.story)}</textarea></label>
    <div class="wide"><button class="btn main">Opslaan</button></div></div></form>`;
  const f = $('form'), draft = { ...i, id: i.id || newId() };
  let busy = false;
  const local = () => {
    urls.delete(draft.id);
    $('#prev').innerHTML = picture({ ...draft, type: f.elements.type.value, name: f.elements.name.value, grader: f.elements.grader.value, grade: f.elements.grade.value });
    $('#nophoto').hidden = !draft.photo;
  };
  const place = () => {
    $('#shelf').hidden = f.elements.place.value !== 'vitrine';
    const card = f.elements.type.value === 'Kaart';
    f.querySelectorAll('.c').forEach(el => { el.hidden = !card || (el.classList.contains('g') && !f.elements.grader.value); });
  };
  local(); place();
  ['type', 'place', 'grader', 'grade'].forEach(k => { f.elements[k].onchange = () => { local(); place(); }; });
  $('#nophoto').onclick = () => { delete draft.photo; delete draft.own; draft.bare = true; local(); };
  f.querySelectorAll('[type=file]').forEach(el => el.onchange = async () => {
    if (!el.files[0]) return;
    busy = true;
    try { draft.photo = await shrink(el.files[0]); draft.own = true; delete draft.bare; local(); }
    catch (e) { toast('Deze foto kan niet worden geopend. Probeer een JPG of PNG.'); }
    busy = false; el.value = '';
  });
  f.onsubmit = guard(async e => {
    e.preventDefault();
    if (busy) return toast('De foto wordt nog verwerkt, een moment');
    FIELDS.forEach(k => { draft[k] = f.elements[k].value.trim(); });
    if (!draft.name) { f.elements.name.value = ''; return f.reportValidity(); }
    if (draft.value !== String(i.value == null ? '' : i.value)) draft.valued = draft.value ? today() : '';
    if (draft.type !== 'Kaart') ['variant', 'grader', 'grade', 'cert'].forEach(k => { draft[k] = ''; });
    if (!draft.grader) draft.grade = draft.cert = '';
    if (draft.shelf !== (i.shelf || '') || draft.place !== i.place) delete draft.pos;
    delete draft.example;
    await write(s => s.put(draft)); await refresh();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    toast('Opgeslagen'); go('#/item/' + draft.id);
  });
}
function shrink(file) {
  return new Promise((ok, fail) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(u); fail(new Error('foto')); };
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => b ? ok(b) : fail(new Error('foto')), 'image/jpeg', 0.86);
    };
    img.src = u;
  });
}

function instellingen() {
  actions('');
  const opt = (v, cur, t) => `<option value="${v}" ${String(v) === cur ? 'selected' : ''}>${t}</option>`;
  const ex = items.filter(i => i.example).length;
  view.innerHTML = `<div class="head"><h1>Instellingen</h1></div>
  <section class="setting"><h2>Diavoorstelling</h2><p>Start vanzelf als niemand de vitrine aanraakt.</p>
    <label>Starten na<select id="idle">${opt(30, pref('idle'), '30 seconden')}${opt(60, pref('idle'), '1 minuut')}${opt(300, pref('idle'), '5 minuten')}${opt(0, pref('idle'), 'Nooit vanzelf')}</select></label><br>
    <label>Volgende Lapras na<select id="pace">${opt(8, pref('pace'), '8 seconden')}${opt(12, pref('pace'), '12 seconden')}${opt(20, pref('pace'), '20 seconden')}</select></label></section>
  <section class="setting"><h2>Waarde</h2><p>Bezoekers zien de waarde bij je stukken in de vitrine, de map en de diavoorstelling. Je aankoopprijs zien ze nooit.</p>
    <label>Waarde tonen<select id="worth">${opt(1, pref('worth'), 'Ja, aan iedereen')}${opt(0, pref('worth'), 'Nee, alleen in de collectie')}</select></label></section>
  <section class="setting"><h2>Back-up</h2><p>Je collectie staat alleen op dit apparaat. Bewaar regelmatig een back-up op een andere plek. Foto's zitten erin.</p>
    <div class="btns"><button class="btn main" id="exp">Back-up maken</button><button class="btn" id="imp">Back-up terugzetten</button><input type="file" id="file" accept=".json,application/json" hidden></div></section>
  ${ex ? `<section class="setting"><h2>Voorbeelden</h2><p>Er staan ${ex} voorbeelden in de app. Je eigen stukken blijven staan. Voorbeelden die je hebt bewerkt ook.</p><button class="btn danger" id="noex">Voorbeelden verwijderen</button></section>` : ''}`;
  $('#idle').onchange = e => localStorage.setItem('idle', e.target.value);
  $('#pace').onchange = e => localStorage.setItem('pace', e.target.value);
  $('#worth').onchange = e => localStorage.setItem('worth', e.target.value);
  $('#exp').onclick = guard(backup);
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async e => { const f = e.target.files[0]; if (f) { await restore(f); render(); } };
  if (ex) sure($('#noex'), 'Tik nog eens om te verwijderen', async () => {
    await write(s => items.filter(i => i.example).forEach(i => s.delete(i.id)));
    await refresh(); toast('Voorbeelden verwijderd'); render();
  });
}
const pref = k => localStorage.getItem(k) || { idle: '60', pace: '12', worth: '1' }[k];

/* ---------- Back-up ---------- */
const toData = b => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fail(r.error); r.readAsDataURL(b); });
async function backup() {
  const parts = ['{"app":"lapras","version":1,"items":['];
  for (let n = 0; n < items.length; n++) {
    const i = items[n];
    parts.push((n ? ',' : '') + JSON.stringify({ ...i, photo: i.photo ? await toData(i.photo) : undefined }));
  }
  parts.push(']}');
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob(parts, { type: 'application/json' }));
  a.href = u; a.download = `lapras-back-up-${new Date().toLocaleDateString('sv')}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  toast('Back-up gemaakt. Je vindt hem bij je downloads.');
}
async function restore(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'lapras' || !Array.isArray(d.items)) throw new Error('formaat');
    const list = [];
    for (const r of d.items) {
      if (!r || !r.name) continue;
      const i = { id: /^[\w-]+$/.test(r.id) ? r.id : newId() };
      FIELDS.concat(EXTRA).forEach(k => { i[k] = r[k] == null ? '' : String(r[k]); });
      if (!TYPES.includes(i.type)) i.type = 'Overig';
      if (!Object.keys(PLACES).includes(i.place)) i.place = 'opgeborgen';
      if (i.price !== '' && !isFinite(Number(i.price))) i.price = '';
      if (!hasValue(i)) i.value = '';
      if (!/^\d{4}-\d\d-\d\d$/.test(i.valued)) i.valued = '';
      if (r.example) i.example = true;
      if (r.bare) i.bare = true;
      if (r.own || (r.photo && !r.cardId)) i.own = true;
      if (/^data:image\/(jpeg|png|webp);base64,/.test(r.photo)) i.photo = await (await fetch(r.photo)).blob();
      list.push(i);
    }
    await write(s => list.forEach(i => s.put(i)));
    await refresh();
    toast(`${list.length} stukken teruggezet`);
  } catch (e) { console.error(e); toast('Dit bestand is geen geldige back-up van deze app.'); }
}

/* ---------- Diavoorstelling ---------- */
let slideTimer, idleTimer, lock;
const show = $('#show');
function startShow() {
  const l = shown();
  if (!l.length) return;
  let n = 0;
  show.hidden = false;
  document.body.classList.add('showing');
  show.focus();
  const next = () => {
    const i = l[n++ % l.length];
    show.innerHTML = `<div class="slide">${bigPicture(i)}<div><h1>${esc(i.name)}</h1><p class="sub">${esc(sub(i))}</p>${worth(i) ? `<p class="worth">${worth(i)}</p>` : ''}<p class="story">${esc(i.story || (i.artist ? 'Illustratie van ' + i.artist : ''))}</p></div></div>${wave('far')}${wave('near')}`;
    slideTimer = setTimeout(next, Number(pref('pace')) * 1000);
  };
  clearTimeout(slideTimer); next();
}
function stopShow() {
  clearTimeout(slideTimer); show.hidden = true; show.innerHTML = '';
  document.body.classList.remove('showing');
  if (location.hash !== '#/vitrine') go('#/vitrine');
  armIdle();
}
show.onclick = stopShow;
show.onkeydown = stopShow;
const isDisplay = () => /^#\/(vitrine|map|bekijk)/.test(location.hash);
function armIdle() {
  clearTimeout(idleTimer);
  const s = Number(pref('idle'));
  if (s && isDisplay() && show.hidden && !arranging) idleTimer = setTimeout(startShow, s * 1000);
}
['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, armIdle, { passive: true, capture: true }));

// Houd het scherm aan zolang de vitrine zichtbaar is.
async function keepAwake() {
  try {
    if (isDisplay() && !document.hidden) { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); }
    else if (lock) { await lock.release(); lock = null; }
  } catch (e) { /* niet ondersteund of geweigerd */ }
}
document.addEventListener('visibilitychange', keepAwake);
function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Volledig scherm lukt hier niet'));
}

/* ---------- Navigatie ---------- */
const guard = fn => async e => {
  try { await fn(e); }
  catch (err) { console.error(err); toast(err && err.name === 'QuotaExceededError' ? 'De opslag van dit apparaat is vol' : 'Dat is niet gelukt. Probeer het opnieuw.'); }
};
function sure(b, text, fn) {
  const label = b.textContent; let t;
  b.onclick = guard(async () => {
    if (b.classList.contains('sure')) { clearTimeout(t); return fn(); }
    b.classList.add('sure'); b.textContent = text;
    t = setTimeout(() => { b.classList.remove('sure'); b.textContent = label; }, 5000);
  });
}
// Vervangt de huidige stap, zodat de terugknop niet in een opgeslagen formulier belandt.
function go(h) { if (location.hash === h) render(); else location.replace(h); }
function render() {
  const [, page, arg] = location.hash.split('/');
  const item = byId(arg);
  if (!show.hidden) { clearTimeout(slideTimer); show.hidden = true; document.body.classList.remove('showing'); }
  arranging = false;
  view.classList.remove('arrange');
  const dark = ['vitrine', 'map', 'bekijk'].includes(page);
  document.body.classList.toggle('dark', dark);
  if (page === 'vitrine') vitrine();
  else if (page === 'map') map();
  else if (page === 'kaarten') kaarten();
  else if (page === 'cijfers') cijfers();
  else if (page === 'waardes') waardes();
  else if (page === 'collectie') collectie(false);
  else if (page === 'wens') collectie(true);
  else if (page === 'instellingen') instellingen();
  else if (page === 'nieuw') form(null, arg);
  else if (page === 'bekijk' && item) detail(item, true);
  else if (page === 'item' && item) detail(item, false);
  else if (page === 'bewerk' && item) form(item);
  else return go('#/vitrine');
  const tab = page === 'map' || (page === 'bekijk' && item.place === 'map') ? 'map' : dark ? 'vitrine' : page === 'wens' || arg === 'wens' || (item && item.place === 'wens') ? 'wens' : page === 'instellingen' ? page : 'collectie';
  document.querySelectorAll('#bar nav a').forEach(a => a.hash === '#/' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  scrollTo(0, 0);
  armIdle(); keepAwake();
}
addEventListener('hashchange', render);

/* ---------- Start ---------- */
const EXAMPLES = [
  { name: 'Lapras-knuffel', type: 'Knuffel', place: 'vitrine', shelf: 'Knuffels en figuren', set: '', year: '', lang: '', state: 'Met label', price: '25', story: 'Voorbeeld: vertel hier waar je deze knuffel hebt gevonden.' },
  { name: 'Lapras-figuur', type: 'Figuur', place: 'vitrine', shelf: 'Knuffels en figuren', set: '', year: '', lang: '', state: 'Compleet', price: '15', story: 'Voorbeeld: vertel hier wat dit figuur bijzonder maakt.' }
];
(async () => {
  try {
    await refresh();
    if (localStorage.getItem('started') === '1') { // eerste versie had voorbeeldkaarten
      await write(s => items.filter(i => i.example && i.type === 'Kaart').forEach(i => s.delete(i.id)));
      await write(s => items.filter(i => i.photo && !i.cardId && !i.own).forEach(i => s.put({ ...i, own: true })));
      await refresh();
    }
    if (!items.length && !localStorage.getItem('started')) {
      await write(s => EXAMPLES.forEach((x, n) => s.put({ ...x, id: 'voorbeeld-' + n, example: true })));
      await refresh();
    }
    localStorage.setItem('started', '2');
    render();
    fillPhotos();
  } catch (e) {
    console.error(e);
    view.innerHTML = empty('De opslag kan niet worden geopend', 'Sluit een eventueel privévenster en open de app opnieuw.');
  }
})();
// Op localhost alleen met ?sw, zodat je tijdens het bouwen altijd de nieuwste versie ziet.
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search === '?sw')) navigator.serviceWorker.register('sw.js').catch(console.error);
