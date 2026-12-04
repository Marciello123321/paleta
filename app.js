'use strict';
// Skiny CS2 – przegląd cen skinów. Dane: data/items.json (aktualizuje GitHub Actions).
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const CATS = [['Wszystko', null, 'all'], ['Noże', 'knife', 'knife'], ['Rękawiczki', 'gloves', 'gloves'], ['Karabiny', 'rifle', 'rifle'], ['Pistolety', 'pistol', 'pistol'], ['SMG', 'smg', 'smg'], ['Strzelby', 'shotgun', 'shotgun'], ['Ciężkie', 'mg', 'mg'], ['Naklejki', 'sticker', 'sticker'], ['Skrzynki', 'case', 'case'], ['Agenci', 'agent', 'agent'], ['Ulubione', 'fav', 'heart']];
const icon = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const CAT_NAME = { knife: 'Nóż', gloves: 'Rękawiczki', rifle: 'Karabin', pistol: 'Pistolet', smg: 'SMG', shotgun: 'Strzelba', mg: 'Karabin maszynowy', sticker: 'Naklejka', case: 'Skrzynka', agent: 'Agent' };
const WEARS = [['Factory New', 'FN', '#22ff88', 'Prosto z fabryki'], ['Minimal Wear', 'MW', '#b6ff2e', 'Lekko znoszone'], ['Field-Tested', 'FT', '#ffd60a', 'Po terenie'], ['Well-Worn', 'WW', '#ff8a1f', 'Znoszone'], ['Battle-Scarred', 'BS', '#ff3d4f', 'Zniszczone']];
const WEAR_POS = [3.5, 11, 26, 41.5, 72];
const QUALS = ['Wszystkie', 'StatTrak™', 'Souvenir', '★ Noże i rękawice'];
const RARS = [['Consumer', '#b0c3d9', '#cfdcec'], ['Industrial', '#5e98d9', '#4aa3ff'], ['Mil-Spec', '#4b69ff', '#4f6dff'], ['Restricted', '#8847ff', '#9d4dff'], ['Classified', '#d32ce6', '#ec3cff'], ['Covert', '#eb4b4b', '#ff3d4f'], ['Contraband', '#e4ae39', '#ffb21f']];
const PAGE = 48;
// żywsze, bardziej nasycone kolory rzadkości
const VIVID = { '#b0c3d9': '#cfdcec', '#5e98d9': '#4aa3ff', '#4b69ff': '#4f6dff', '#8847ff': '#9d4dff', '#d32ce6': '#ec3cff', '#eb4b4b': '#ff3d4f', '#e4ae39': '#ffb21f', '#ade55c': '#9cff4a', '#e4ae33': '#ffb21f' };
const CDN = 'https://community.fastly.steamstatic.com/economy/image/';

const FAV = new Set(JSON.parse(localStorage.fav || '[]'));
const st = { all: [], byH: new Map(), cat: 0, wear: new Set(), qual: 0, rar: new Set(), q: '', sort: 'pop', min: NaN, max: NaN, shown: PAGE, list: [], updated: null, source: '' };

// ---------- pomocnicze ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (n || 0).toLocaleString('pl-PL');
const money = p => p == null ? '—' : p.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
const ofert = n => num(n) + (n === 1 ? ' oferta' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? ' oferty' : ' ofert');
const toggle = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
let toastT;
function toast(t) {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.append(el); }
  el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1600);
}
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  return m < 2 ? 'przed chwilą' : m < 60 ? m + ' min temu' : m < 1440 ? Math.round(m / 60) + ' godz. temu' : Math.round(m / 1440) + ' dni temu';
}
const img = (x, big) => x.img
  ? `<img loading="lazy" decoding="async" src="${big ? x.img.replace('360fx360f', '512fx512f') : x.img}" alt="" onerror="this.outerHTML='<div class=ph>◆</div>'">`
  : '<div class="ph">◆</div>';

// ---------- dane ----------
function parse(r) {
  const h = r.h, wm = h.match(/\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/);
  const full = h.replace(/\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/, '');
  const base = full.replace('StatTrak™ ', '').replace(/^Souvenir /, '');
  const [w, ...rest] = base.replace(/^★ /, '').split(' | ');
  const col = (r.c || '').toLowerCase();
  return {
    h, base, weapon: rest.length ? w : '', skin: rest.length ? rest.join(' | ') : w,
    wear: wm ? WEARS.findIndex(x => x[0] === wm[1]) : -1,
    star: full.startsWith('★'), stt: full.includes('StatTrak™'), sv: /^Souvenir /.test(full),
    p: r.p ?? null, m: r.m ?? null, v: r.v || '', q: r.q || 0, k: r.k, color: VIVID[col] || r.c || '#8b8b96', rar: RARS.findIndex(x => x[1] === col),
    img: r.u || (r.i ? CDN + r.i + '/360fx360f' : ''), search: h.toLowerCase()
  };
}

// Pojedyncze oferty potrafią mieć absurdalną cenę. Porównujemy z tym samym skinem bez StatTrak/Souvenir
// i z innymi stanami; gdy cena odstaje wielokrotnie, pokazujemy szacunek (≈).
function fixPrices(all) {
  const key = x => x.base + '|' + x.wear, plain = new Map(), variants = new Map();
  const vkey = x => (x.stt ? 'S' : x.sv ? 'V' : 'N') + x.base;
  for (const x of all) {
    if (!x.p || x.wear < 0) continue;
    if (!x.stt && !x.sv) plain.set(key(x), x);
    if (!variants.has(vkey(x))) variants.set(vkey(x), []);
    variants.get(vkey(x)).push(x);
  }
  for (const x of all) {
    if (!x.p || x.wear < 0) continue;
    const b = plain.get(key(x));
    if ((x.stt || x.sv) && b && x.p > b.p * 4) { x.p = Math.round(b.p * (x.stt ? 1.8 : 2.5) * 100) / 100; x.est = true; continue; }
    if (x.q < 3) {
      const sib = variants.get(vkey(x)).filter(o => o !== x && o.q >= 3 && !o.est);
      if (sib.length) { const mx = Math.max(...sib.map(o => o.p)); if (x.p > mx * 6) { x.p = Math.round(mx * 1.6 * 100) / 100; x.est = true; } }
    }
  }
}

// Skiny typu Doppler mają kilka faz pod tą samą nazwą – jedna karta z ceną „od”, fazy w oknie skina.
function mergePhases(all) {
  const by = new Map(), out = [];
  for (const x of all) { const g = by.get(x.h); if (g) g.push(x); else { by.set(x.h, [x]); out.push(x); } }
  return out.map(x => {
    const g = by.get(x.h); if (g.length < 2) return x;
    g.sort((a, b) => (a.p ?? 1e12) - (b.p ?? 1e12));
    const best = { ...g[0], from: true, q: g.reduce((s, o) => s + o.q, 0), m: Math.min(...g.map(o => o.m || Infinity)) };
    if (best.m === Infinity) best.m = null;
    best.phases = g.map((o, i) => ({ name: o.v || 'Wariant ' + (i + 1), p: o.p, q: o.q, est: o.est }));
    return best;
  });
}

// ---------- nakładki (okno, filtry, podgląd) z obsługą przycisku Wstecz ----------
const overlays = [];
function openOverlay(name, close) { overlays.push({ name, close }); history.pushState({ o: name }, ''); document.body.classList.add('lock'); }
function closeOverlay() { if (overlays.length) history.back(); }
addEventListener('popstate', () => { const o = overlays.pop(); if (o) o.close(); if (!overlays.length) document.body.classList.remove('lock'); });

// ---------- filtry ----------
function chips(el, list, on, label) { el.innerHTML = list.map((x, i) => `<button class="chip${on(i) ? ' on' : ''}" data-i="${i}">${label(x)}</button>`).join(''); }
function renderFilters() {
  $('#cats').innerHTML = CATS.map((c, i) => `<button class="${i === st.cat ? 'on' : ''}" data-i="${i}">${icon(c[2])}${c[0]}</button>`).join('');
  chips($('#wearChips'), WEARS, i => st.wear.has(i), w => `<i style="background:${w[2]}"></i>${w[1]} · ${w[3]}`);
  chips($('#qualChips'), QUALS, i => st.qual === i, q => q);
  chips($('#rarChips'), RARS, i => st.rar.has(i), r => `<i style="background:${r[2]}"></i>${r[0]}`);
  $('#filterDot').hidden = !(st.wear.size || st.qual || st.rar.size || st.min >= 0 || st.max >= 0 || st.sort !== 'pop');
}
const onChip = (sel, fn) => $(sel).addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { fn(+b.dataset.i); renderFilters(); apply(); } });
onChip('#cats', i => { st.cat = i; scrollTo({ top: 0 }); });
onChip('#wearChips', i => toggle(st.wear, i));
onChip('#qualChips', i => st.qual = i);
onChip('#rarChips', i => toggle(st.rar, i));
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); $('#q').blur(); });
$('#q').addEventListener('input', debounce(e => { st.q = e.target.value.trim().toLowerCase(); apply(); }, 150));
$('#sort').addEventListener('change', e => { st.sort = e.target.value; renderFilters(); apply(); });
const readPrice = () => { st.min = parseFloat($('#minP').value); st.max = parseFloat($('#maxP').value); renderFilters(); apply(); };
$('#minP').addEventListener('input', debounce(readPrice, 250));
$('#maxP').addEventListener('input', debounce(readPrice, 250));
$('#reset').addEventListener('click', () => {
  Object.assign(st, { wear: new Set(), qual: 0, rar: new Set(), min: NaN, max: NaN, sort: 'pop' });
  $('#minP').value = $('#maxP').value = ''; $('#sort').value = 'pop'; renderFilters(); apply();
});
$('#filterBtn').addEventListener('click', () => { $('#filters').classList.add('open'); openOverlay('filters', () => $('#filters').classList.remove('open')); });
$('#closeF').addEventListener('click', closeOverlay);

// ---------- lista ----------
const rk = x => (x.k === 'knife' || x.k === 'gloves') ? 7 : x.rar;
const SORTS = {
  pop: (x, y) => ((y.q >= 3) - (x.q >= 3)) || rk(y) - rk(x) || (y.p ?? 0) - (x.p ?? 0),
  asc: (x, y) => (x.p ?? 1e12) - (y.p ?? 1e12),
  desc: (x, y) => (y.p ?? -1) - (x.p ?? -1),
  qty: (x, y) => y.q - x.q,
  name: (x, y) => x.h.localeCompare(y.h, 'pl')
};
function apply() {
  if (!st.all.length) return;
  const cat = CATS[st.cat][1], words = st.q.split(/\s+/).filter(Boolean);
  st.list = st.all.filter(x =>
    (!cat || (cat === 'fav' ? FAV.has(x.h) : x.k === cat)) &&
    (!st.wear.size || st.wear.has(x.wear)) &&
    (st.qual === 0 || (st.qual === 1 && x.stt) || (st.qual === 2 && x.sv) || (st.qual === 3 && x.star)) &&
    (!st.rar.size || st.rar.has(x.rar)) &&
    (!(st.min >= 0) || x.p >= st.min) && (!(st.max >= 0) || x.p <= st.max) &&
    words.every(w => x.search.includes(w))
  ).sort(SORTS[st.sort] || SORTS.pop);
  st.shown = PAGE;
  draw();
}
function draw() {
  const n = st.list.length;
  $('#status').innerHTML = `<b>${num(n)}</b> ${n === 1 ? 'skin' : 'skinów'}` + (st.updated ? ` · ceny z ${st.source === 'steam' ? 'Steam' : 'Skinport'}, ${ago(st.updated)}` : '');
  $('#grid').innerHTML = n ? st.list.slice(0, st.shown).map(card).join('')
    : `<div class="empty"><h3>Nic nie znalazłem</h3>${CATS[st.cat][1] === 'fav' ? 'Dotknij serduszka na skinie, żeby dodać go do ulubionych.' : 'Zmień filtry albo szukaną frazę.'}</div>`;
}
function more() {
  if (st.shown >= st.list.length) return;
  const from = st.shown; st.shown += PAGE;
  $('#grid').insertAdjacentHTML('beforeend', st.list.slice(from, st.shown).map(card).join(''));
}
new IntersectionObserver(e => { if (e[0].isIntersecting) more(); }, { rootMargin: '800px' }).observe($('#sentinel'));

function card(x, i) {
  const fav = FAV.has(x.h);
  const tags = (x.stt ? '<span class="tag st">StatTrak™</span>' : '') + (x.sv ? '<span class="tag sv">Souvenir</span>' : '');
  const wear = x.wear >= 0 ? `<div class="wear"><div class="wearbar"><b style="left:${WEAR_POS[x.wear]}%"></b></div><div class="wearlbl" style="color:${WEARS[x.wear][2]}">${WEARS[x.wear][3]}</div></div>` : '';
  return `<article class="card" style="--c:${x.color};--d:${(i % PAGE) < 16 ? (i % PAGE) * 20 : 0}ms" data-h="${esc(x.h)}">
    <div class="chead"><span class="rar"><i></i>${x.star ? (x.k === 'gloves' ? 'Rękawice ★' : 'Nóż ★') : x.rar >= 0 ? RARS[x.rar][0] : (CAT_NAME[x.k] || '')}</span>${x.wear >= 0 ? `<span class="wb" style="--w:${WEARS[x.wear][2]}">${WEARS[x.wear][1]}</span>` : ''}</div>
    <button class="heart${fav ? ' on' : ''}" data-fav aria-label="Ulubione">${icon('heart')}</button>
    <div class="pic">${img(x)}</div>
    <div class="weapon">${esc(x.weapon || CAT_NAME[x.k] || '')}</div>
    <div class="skin">${esc(x.skin)}</div>
    ${tags ? `<div class="tags">${tags}</div>` : ''}${wear}
    <div class="price"><strong>${x.from ? '<i class="est">od</i>' : ''}${x.est ? '<i class="est" title="Szacunek – mało ofert">≈</i>' : ''}${x.p == null ? '—' : money(x.p).replace(' zł', '')}<small> zł</small></strong><span>${x.q ? ofert(x.q) : 'brak ofert'}</span></div>
  </article>`;
}
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.card'); if (!c) return;
  const h = c.dataset.h, heart = e.target.closest('[data-fav]');
  if (heart) {
    toggle(FAV, h); localStorage.fav = JSON.stringify([...FAV]);
    heart.classList.toggle('on', FAV.has(h)); heart.classList.remove('pop'); void heart.offsetWidth; heart.classList.add('pop');
    toast(FAV.has(h) ? 'Dodano do ulubionych' : 'Usunięto z ulubionych');
    if (CATS[st.cat][1] === 'fav') apply();
    return;
  }
  showModal(h);
});

// ---------- okno skina ----------
function showModal(h) {
  const x = st.byH.get(h); if (!x) return;
  const same = st.all.filter(i => i.base === x.base && i.stt === x.stt && i.sv === x.sv && i.wear >= 0).sort((a, b) => a.wear - b.wear);
  const title = (x.star ? '★ ' : '') + (x.stt ? 'StatTrak™ ' : '') + (x.sv ? 'Souvenir ' : '') + x.skin;
  $('#modalBody').innerHTML = `
    <div class="big" style="--c:${x.color}">${img(x, true)}</div>
    <div class="weapon">${esc(x.weapon || CAT_NAME[x.k] || '')}${x.rar >= 0 ? ` · <span style="color:${x.color}">${RARS[x.rar][0]}</span>` : ''}</div>
    <h2>${esc(title)}</h2>
    ${x.wear >= 0 ? `<p class="desc">Stan: <b>${WEARS[x.wear][0]}</b> – ${WEARS[x.wear][3]}</p>` : ''}
    <div class="stats">
      <div class="stat"><small>${x.from ? 'Najtańsza faza' : x.est ? 'Szacowana cena' : 'Cena rynkowa'}</small><b>${x.est ? '≈ ' : ''}${money(x.p)}</b></div>
      <div class="stat"><small>Najtańsza oferta</small><b>${!x.est && x.m ? money(x.m) : '—'}</b></div>
      <div class="stat"><small>Ofert</small><b>${num(x.q)}</b></div>
    </div>
    ${x.phases ? `<div class="vh">Fazy / warianty (${x.phases.length})</div><div class="vars">${x.phases.map(f => `<div class="var"><i style="background:${x.color}"></i><span>${esc(f.name)} · ${ofert(f.q)}</span><b>${f.est ? '≈ ' : ''}${money(f.p)}</b></div>`).join('')}</div>` : ''}
    ${same.length > 1 ? `<div class="vh">Wszystkie stany</div><div class="vars">${same.map(v => `<button class="var${v.h === x.h ? ' cur' : ''}" data-h="${esc(v.h)}"><i style="background:${WEARS[v.wear][2]}"></i><span>${WEARS[v.wear][0]}</span><b>${v.from ? 'od ' : ''}${v.est ? '≈ ' : ''}${money(v.p)}</b></button>`).join('')}</div>` : ''}
    ${x.k === 'knife' || x.k === 'gloves' ? `<button class="btn acc" id="animBtn">${icon('play')}Zobacz inspect</button>` : ''}
    <a class="btn ghost" target="_blank" rel="noopener" href="https://steamcommunity.com/market/listings/730/${encodeURIComponent(x.h)}">${icon('steam')}Zobacz na rynku Steam</a>`;
  $('.sheet').scrollTop = 0;
  if ($('#modal').hidden) { $('#modal').hidden = false; openOverlay('modal', () => { $('#modal').hidden = true; }); }
  const ab = $('#animBtn'); if (ab) ab.onclick = () => openViewer(x);
}
$('#modalBody').addEventListener('click', e => { const v = e.target.closest('.var'); if (v && !v.classList.contains('cur')) showModal(v.dataset.h); });
$('#closeModal').addEventListener('click', closeOverlay);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeOverlay(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeOverlay();
  if ((e.key === 'f' || e.key === 'F') && !$('#viewer').hidden && e.target.tagName !== 'INPUT') inspect();
});

// ---------- podgląd noża: film z gry albo animacja 3D ----------
const VIDS = [['M9 Bayonet', 'txRO7iZvAo4'], ['Bayonet', 'B-ovUVE46UY'], ['Karambit', 'SUuACZlskd0'], ['Butterfly', 'fLWv2BRRwH0'], ['Flip', 'MYZ2LZlo5SY'], ['Falchion', 'oiySebedaTE'],
  ['Gut', 'OoTx1leFh8g'], ['Huntsman', '69nCtIkeEmo'], ['Bowie', '61mnFoklyew'], ['Shadow Daggers', 'xbi05Hyjjfk'], ['Talon', 'ZXI1n2j-5gY'], ['Ursus', 'CdODRjJHrg0'],
  ['Stiletto', 'RPmkVSZsuYU'], ['Navaja', 'sKipE2ijtGw'], ['Skeleton', 'pKsloFkJzPA'], ['Classic', '60hUqvGiWns'], ['Paracord', '8M9hsJr6c7w'], ['Survival', 'BlGtfRGuaHA'],
  ['Nomad', 'PP5bFcmWt_s'], ['Kukri', '5J2JCSyqbbc']];
const WIDE = new Set(['B-ovUVE46UY', 'SUuACZlskd0', 'fLWv2BRRwH0', 'oiySebedaTE', 'pKsloFkJzPA', '5J2JCSyqbbc']);
const vidFor = x => x.k === 'knife' ? (VIDS.find(v => (x.weapon || x.skin).includes(v[0])) || [])[1] : null;
// klatki: czas(s), obrót X, Y, Z, przesunięcie Y, skala
const ANIMS = {
  toss: [[0, 0, 20, -8, 0, 1], [.5, -20, 50, -14, -8, 1.04], [1.1, -120, 110, -10, -45, 1.1], [1.7, -300, 200, -6, -70, 1.12], [2.3, -470, 300, 0, -50, 1.1], [2.9, -690, 380, -8, -12, 1.05], [3.5, -720, 380, -8, 0, 1]],
  karambit: [[0, 0, 20, -8, 0, 1], [.5, 0, 45, -25, 0, 1.05], [1.2, 10, 120, -200, -10, 1.1], [1.9, -10, 200, -430, -14, 1.1], [2.6, 10, 300, -580, -6, 1.08], [3.3, 0, 380, -728, 0, 1.02]],
  butterfly: [[0, 0, 20, -8, 0, 1], [.4, 0, 20, -75, -6, 1.05], [.85, 0, 200, -10, -10, 1.08], [1.3, -30, 380, -95, -6, 1.1], [1.8, 20, 560, 0, -10, 1.08], [2.35, 0, 740, -70, -4, 1.06], [2.9, 0, 740, -8, 0, 1]],
  show: [[0, 0, 20, -8, 0, 1], [.5, -22, 55, -16, -14, 1.06], [1.3, 18, 190, 12, -6, 1.08], [2.2, -12, 320, -26, -12, 1.05], [3.1, 34, 430, 8, -4, 1.1], [3.9, 6, 500, -14, -8, 1.04], [4.6, 0, 380, -8, 0, 1]]
};
const animFor = x => x.k === 'gloves' ? 'show' : /Karambit/.test(x.weapon) ? 'karambit' : /Butterfly|Shadow Daggers|Navaja|Stiletto/.test(x.weapon) ? 'butterfly' : 'toss';
const cr = (p0, p1, p2, p3, t) => .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
function pose(t, K) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const g = n => K[Math.min(K.length - 1, Math.max(0, n))], u = Math.min(1, Math.max(0, (t - K[i][0]) / (K[i + 1][0] - K[i][0])));
  return [1, 2, 3, 4, 5].map(n => cr(g(i - 1)[n], g(i)[n], g(i + 1)[n], g(i + 2)[n], u));
}
let raf = 0, V = null;
function vmode(m) {
  const v = $('#viewer'), id = v.dataset.vid;
  v.dataset.mode = m;
  $$('#vtabs button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#vvideo').innerHTML = m === 'video' && id ? `<iframe class="${WIDE.has(id) ? 'wide' : 'tall'}" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="Inspect z gry"></iframe>` : '';
  if (m === '3d') inspect();
}
$('#vtabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) vmode(b.dataset.m); });
function openViewer(x) {
  const v = $('#viewer'), vid = vidFor(x);
  $('#vname').textContent = (x.star ? '★ ' : '') + (x.weapon ? x.weapon + ' | ' : '') + x.skin;
  $('#vsub').textContent = (x.wear >= 0 ? WEARS[x.wear][0] + ' · ' : '') + (x.est ? '≈ ' : '') + money(x.p);
  $('#vyt').href = vid ? 'https://www.youtube.com/watch?v=' + vid : 'https://www.youtube.com/results?search_query=' + encodeURIComponent('CS2 ' + x.base + ' inspect');
  v.dataset.vid = vid || ''; v.classList.toggle('hasvid', !!vid);
  const src = x.img.replace('360fx360f', '512fx512f'), L = 16;
  $('#vobj').innerHTML = Array.from({ length: L }, (_, n) => `<img src="${src}" alt="" draggable="false" style="transform:translateZ(${((n - (L - 1) / 2) * .8).toFixed(1)}px);filter:brightness(${n === 0 || n === L - 1 ? 1 : .3})">`).join('');
  V = { keys: ANIMS[animFor(x)], t: 0, play: true, ox: 0, oy: 0, drag: false, lx: 0, ly: 0, idle: 0 };
  v.hidden = false; openOverlay('viewer', stopViewer);
  let last = performance.now();
  cancelAnimationFrame(raf);
  const tick = now => {
    if (!V) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; V.idle += dt;
    let p;
    if (V.play) { V.t += dt; p = pose(V.t, V.keys); if (V.t >= V.keys[V.keys.length - 1][0]) { V.play = false; V.idle = 0; } }
    else { const w = V.idle; p = [Math.sin(w * .9) * 5, 20 + Math.sin(w * .6) * 14, -8 + Math.sin(w * .7) * 3, Math.sin(w * 1.1) * 4, 1]; }
    $('#vobj').style.transform = `translateY(${p[3]}px) scale(${p[4]}) rotateX(${p[0] + V.ox}deg) rotateY(${p[1] + V.oy}deg) rotateZ(${p[2]}deg)`;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  vmode(vid ? 'video' : '3d');
}
function inspect() { if (V) Object.assign(V, { t: 0, play: true, ox: 0, oy: 0 }); }
function stopViewer() { cancelAnimationFrame(raf); V = null; $('#vvideo').innerHTML = ''; $('#viewer').hidden = true; }
const stage = $('#vstage');
stage.addEventListener('pointerdown', e => { if (!V) return; Object.assign(V, { drag: true, play: false, lx: e.clientX, ly: e.clientY }); stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => { if (!V || !V.drag) return; V.oy += (e.clientX - V.lx) * .7; V.ox = Math.max(-60, Math.min(60, V.ox - (e.clientY - V.ly) * .4)); V.lx = e.clientX; V.ly = e.clientY; });
const endDrag = () => { if (V) V.drag = false; };
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
$('#vinspect').addEventListener('click', inspect);
$('#vclose').addEventListener('click', closeOverlay);

// ---------- combo ----------
const FAMS = [['green', 'Zielone', '#34d399'], ['yellow', 'Złote', '#facc15'], ['red', 'Czerwone', '#ef4444'], ['orange', 'Pomarańczowe', '#fb923c'], ['blue', 'Niebieskie', '#3b82f6'], ['purple', 'Fioletowe', '#c084fc'], ['black', 'Czarne', '#52525b'], ['gray', 'Srebrne', '#d4d4d8']];
const FAM_RULES = [ // pierwszy pasujący wygrywa
  ['green', /emerald|gamma|forest|jungle|king snake|racing green|hedge maze|spearmint|constrictor|jade|mangrove|boreal|bamboo|green|viper|lagoon|toxic|poison|serpent|moss|slime|acid/],
  ['yellow', /gold|tiger tooth|yellow|bronze|sulfur|brass|lightning|omega|desert|sand|marigold|honey/],
  ['red', /crimson|slaughter|ruby|blood|red|ember|fire|scarlet|rose|cardinal|hyper beast|burn|inferno|heat/],
  ['orange', /fade|marble|orange|badlands|rust|copper|autumn|sunset|amber|safari|tangerine|blaze|jaguar/],
  ['blue', /blue|cobalt|sapphire|ocean|water|case hardened|overtake|needle|cool mint|lapis|azure|abyss|frost|ice|aqua|cyan|sea|storm|sky/],
  ['purple', /doppler|ultraviolet|vice|pandora|superconductor|purple|violet|amethyst|neon|pink|lavender|candy|fuchsia|plasma|orchid|nebula|galaxy|crystal|amphibious/],
  ['black', /black|night|charred|scorched|unhinged|midnight|shadow|obsidian|onyx|carbon|dark|stained|blackout|eclipse|phantom|void|reaper|noir|coal/],
  ['gray', /silver|steel|damascus|urban|lunar|gray|grey|white|slate|platinum|chrome|pearl|snow|polar|arctic|titanium|forged|bare|ghost|metal|zinc|nickel|iron/]
];
const famOf = x => x._fam !== undefined ? x._fam : (x._fam = (FAM_RULES.find(r => r[1].test(x.skin.toLowerCase())) || [null])[0]);
const cmb = { fam: 'green', budget: 5000, rifle: false };
function buildCombos() {
  const ok = x => x.p > 0 && !x.est && !x.stt && !x.sv && x.wear >= 0 && famOf(x) === cmb.fam;
  const K = st.all.filter(x => x.k === 'knife' && ok(x)), G = st.all.filter(x => x.k === 'gloves' && ok(x));
  const R = cmb.rifle ? st.all.filter(x => x.k === 'rifle' && ok(x)).sort((a, b) => b.p - a.p) : [];
  const pairs = [];
  for (const k of K) for (const g of G) { const tot = k.p + g.p; if (tot <= cmb.budget) pairs.push({ items: [k, g], tot }); }
  pairs.sort((a, b) => b.tot - a.tot);
  const used = new Map(), pick = [];
  for (const c of pairs) {
    if (pick.length >= 30) break;
    if (c.items.some(i => (used.get(i.h) || 0) >= 2)) continue;
    c.items.forEach(i => used.set(i.h, (used.get(i.h) || 0) + 1));
    const r = R.find(r => r.p <= cmb.budget - c.tot); if (r) { c.items.push(r); c.tot += r.p; }
    pick.push(c);
  }
  return { pick, nK: K.length, nG: G.length };
}
function renderCombo() {
  const f = FAMS.find(x => x[0] === cmb.fam);
  $('#comboChips').innerHTML = FAMS.map(x => `<button class="chip${x[0] === cmb.fam ? ' on' : ''}" data-f="${x[0]}"><i style="background:${x[2]}"></i>${x[1]}</button>`).join('');
  $('#budgetVal').textContent = money(cmb.budget).replace(',00', '');
  $('#rifleChk').classList.toggle('on', cmb.rifle);
  if (!st.all.length) { $('#comboList').innerHTML = '<div class="empty">Wczytuję ceny…</div>'; return; }
  const { pick, nK, nG } = buildCombos();
  $('#comboInfo').textContent = pick.length ? `${pick.length} zestawów · ${f[1].toLowerCase()} · do ${money(cmb.budget).replace(',00', '')}` : '';
  $('#comboList').innerHTML = pick.length ? pick.map((c, i) => `<div class="combo" style="animation-delay:${Math.min(i, 10) * 30}ms">
    <div class="ctiles">${c.items.map(i => `<div class="ctile" data-h="${esc(i.h)}"><div class="cimg">${img(i)}</div><div class="cn">${esc(i.weapon)}</div><div class="cs">${esc(i.skin)}</div><div class="cp"><span class="wb" style="--w:${WEARS[i.wear][2]}">${WEARS[i.wear][1]}</span>${money(i.p)}</div></div>`).join('<div class="cplus">+</div>')}</div>
    <div class="ctot"><span>Razem</span><b>${money(c.tot)}</b></div></div>`).join('')
    : `<div class="empty"><h3>Brak zestawu</h3>Za ${money(cmb.budget)} nie ma pary w tym kolorze (${nK} noży, ${nG} par rękawiczek). Zwiększ budżet albo zmień kolor.</div>`;
}
const renderComboSoon = debounce(renderCombo, 120);
$('#comboChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cmb.fam = b.dataset.f; renderCombo(); } });
$('#budget').addEventListener('input', e => { cmb.budget = Math.round(200 * Math.pow(250, +e.target.value / 1000) / 50) * 50; $('#budgetNum').value = ''; $('#budgetVal').textContent = money(cmb.budget).replace(',00', ''); renderComboSoon(); });
$('#budgetNum').addEventListener('input', e => { const v = +e.target.value; if (v >= 50) { cmb.budget = v; renderComboSoon(); } });
$('#rifleChk').addEventListener('click', () => { cmb.rifle = !cmb.rifle; renderCombo(); });
$('#comboList').addEventListener('click', e => { const t = e.target.closest('.ctile'); if (t) showModal(t.dataset.h); });

// ---------- zakładki ----------
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  document.body.dataset.view = b.dataset.v;
  $$('#tabs button').forEach(t => t.classList.toggle('on', t === b));
  if (b.dataset.v === 'combo') renderCombo();
  setHH(); scrollTo({ top: 0 });
});
const setHH = () => document.documentElement.style.setProperty('--hh', $('#top').offsetHeight + 'px');
addEventListener('resize', setHH);

// ---------- start ----------
async function init() {
  renderFilters(); setHH();
  $('#grid').innerHTML = '<div class="skel"></div>'.repeat(8);
  try {
    const r = await fetch('data/items.json?' + Math.floor(Date.now() / 600000));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!j.items?.length) throw new Error('brak danych');
    const all = j.items.map(parse); fixPrices(all);
    st.all = mergePhases(all);
    st.byH = new Map(st.all.map(x => [x.h, x]));
    st.updated = j.updated; st.source = j.source;
    apply();
    if (document.body.dataset.view === 'combo') renderCombo();
  } catch (e) {
    $('#status').textContent = '';
    $('#grid').innerHTML = `<div class="empty"><h3>Nie udało się wczytać cen</h3>Sprawdź internet i spróbuj ponownie.<br><br><button class="btn" style="max-width:200px;margin:auto" onclick="location.reload()">Odśwież</button></div>`;
  }
}
init();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
}
