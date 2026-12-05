'use strict';
// Skiny CS2 – przegląd cen skinów. Dane: data/items.json (aktualizuje GitHub Actions).
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const CATS = [['Wszystko', null, 'all'], ['Noże', 'knife', 'knife'], ['Rękawiczki', 'gloves', 'gloves'], ['Karabiny', 'rifle', 'rifle'], ['Pistolety', 'pistol', 'pistol'], ['SMG', 'smg', 'smg'], ['Strzelby', 'shotgun', 'shotgun'], ['Ciężkie', 'mg', 'mg'], ['Naklejki', 'sticker', 'sticker'], ['Skrzynki', 'case', 'case'], ['Agenci', 'agent', 'agent'], ['Inne', 'other', 'sticker'], ['Ulubione', 'fav', 'heart']];
const icon = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const CAT_NAME = { knife: 'Nóż', gloves: 'Rękawiczki', rifle: 'Karabin', pistol: 'Pistolet', smg: 'SMG', shotgun: 'Strzelba', mg: 'Karabin maszynowy', sticker: 'Naklejka', case: 'Skrzynka', agent: 'Agent', other: 'Inne' };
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

// dopasowanie od początku wyrazu ("ak" nie trafia w "StatTrak"), plus popularne skróty
const ALIAS = { deagle: 'desert eagle', usp: 'usp-s', m4: 'm4a', kara: 'karambit', motylek: 'butterfly', bayo: 'bayonet', st: 'stattrak', dl: 'dragon lore' };
const wordRx = words => words.map(w => new RegExp('(^|[^a-z0-9])' + (ALIAS[w] || w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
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
  const cat = CATS[st.cat][1], words = wordRx(st.q.split(/\s+/).filter(Boolean));
  st.list = st.all.filter(x =>
    (!cat ? (x.k !== 'other' || words.length) : (cat === 'fav' ? FAV.has(x.h) : x.k === cat)) &&
    (!st.wear.size || st.wear.has(x.wear)) &&
    (st.qual === 0 || (st.qual === 1 && x.stt) || (st.qual === 2 && x.sv) || (st.qual === 3 && x.star)) &&
    (!st.rar.size || st.rar.has(x.rar)) &&
    (!(st.min >= 0) || x.p >= st.min) && (!(st.max >= 0) || x.p <= st.max) &&
    words.every(w => w.test(x.search))
  ).sort(SORTS[st.sort] || SORTS.pop);
  st.shown = PAGE;
  draw();
}
function skinOfDay() {
  const pool = st.all.filter(x => (x.k === 'knife' || x.k === 'gloves') && x.q >= 3 && x.p > 300 && !x.est && !x.stt);
  if (!pool.length) return null;
  const d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
  return pool[(seed * 2654435761 >>> 0) % pool.length];
}
function draw() {
  const n = st.list.length, plain = !st.cat && !st.q && !st.wear.size && !st.qual && !st.rar.size && !(st.min >= 0) && !(st.max >= 0);
  const sd = plain && skinOfDay();
  $('#sotd').innerHTML = sd ? `<div class="sotd" data-h="${esc(sd.h)}" style="--c:${sd.color}">
    <div class="sotd-t"><span class="sotd-l">${icon('star')} Skin dnia</span><b>${esc(sd.weapon)} <span>|</span> ${esc(sd.skin)}</b><small>${WEARS[sd.wear]?.[0] || ''} · ${money(sd.p)}</small></div>
    <div class="sotd-i">${img(sd)}</div></div>` : '';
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
// serduszka wyskakują z miejsca kliknięcia
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
function heartBurst(x, y, big) {
  const b = document.createElement('div'); b.className = 'burst' + (big ? ' big' : ''); b.style.left = x + 'px'; b.style.top = y + 'px';
  const cols = ['#ff4d6d', '#ff8a2b', '#ffb21f', '#ec3cff', '#ff3d4f'];
  b.innerHTML = `<span class="bh">${icon('heart')}</span>` + Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + Math.random() * .4, d = (big ? 90 : 55) + Math.random() * 40;
    return `<i style="--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d - 20).toFixed(0)}px;--s:${(.5 + Math.random() * .7).toFixed(2)};--r:${(Math.random() * 80 - 40).toFixed(0)}deg;color:${cols[i % cols.length]};animation-delay:${(Math.random() * 80).toFixed(0)}ms">${icon('heart')}</i>`;
  }).join('') + '<b class="ring"></b>';
  document.body.append(b); setTimeout(() => b.remove(), 1100);
}
function setFav(h, on, x, y, big) {
  if (on === FAV.has(h)) { if (on) heartBurst(x, y, big); return; }
  on ? FAV.add(h) : FAV.delete(h); localStorage.fav = JSON.stringify([...FAV]);
  $$(`.heart[data-h="${CSS.escape(h)}"], .card[data-h="${CSS.escape(h)}"] .heart`).forEach(el => { el.classList.toggle('on', on); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); });
  if (on) { heartBurst(x, y, big); buzz([12, 40, 18]); } else buzz(8);
  toast(on ? '❤ Dodano do ulubionych' : 'Usunięto z ulubionych');
  if (CATS[st.cat][1] === 'fav') apply();
}
let lastTap = { h: '', t: 0 }, tapT;
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.card'); if (!c) return;
  const h = c.dataset.h, heart = e.target.closest('[data-fav]');
  if (heart) { const r = heart.getBoundingClientRect(); setFav(h, !FAV.has(h), r.left + r.width / 2, r.top + r.height / 2); return; }
  // podwójne stuknięcie w zdjęcie = serduszko (jak na Instagramie)
  if (e.target.closest('.pic')) {
    const now = Date.now();
    if (lastTap.h === h && now - lastTap.t < 300) {
      clearTimeout(tapT); lastTap = { h: '', t: 0 };
      const r = c.querySelector('.pic').getBoundingClientRect(); setFav(h, true, r.left + r.width / 2, r.top + r.height / 2, true); return;
    }
    lastTap = { h, t: now }; clearTimeout(tapT); tapT = setTimeout(() => showModal(h), 260); return;
  }
  showModal(h);
});

$('#sotd').addEventListener('click', e => { const d = e.target.closest('.sotd'); if (d) showModal(d.dataset.h); });

// ---------- okno skina ----------
function showModal(h) {
  const x = st.byH.get(h); if (!x) return;
  const same = st.all.filter(i => i.base === x.base && i.stt === x.stt && i.sv === x.sv && i.wear >= 0).sort((a, b) => a.wear - b.wear);
  const title = (x.star ? '★ ' : '') + (x.stt ? 'StatTrak™ ' : '') + (x.sv ? 'Souvenir ' : '') + x.skin;
  $('#modalBody').innerHTML = `
    <div class="big" style="--c:${x.color}">${img(x, true)}</div>
    <div class="weapon">${esc(x.weapon || CAT_NAME[x.k] || '')}${x.rar >= 0 ? ` · <span style="color:${x.color}">${RARS[x.rar][0]}</span>` : ''}</div>
    <div class="mtitle"><h2>${esc(title)}</h2><button class="heart big${FAV.has(x.h) ? ' on' : ''}" data-h="${esc(x.h)}" id="mfav" aria-label="Ulubione">${icon('heart')}</button></div>
    ${x.wear >= 0 ? `<p class="desc">Stan: <b>${WEARS[x.wear][0]}</b> – ${WEARS[x.wear][3]}</p>` : ''}
    <div class="stats">
      <div class="stat"><small>${x.from ? 'Najtańsza faza' : x.est ? 'Szacowana cena' : 'Cena rynkowa'}</small><b>${x.est ? '≈ ' : ''}${money(x.p)}</b></div>
      <div class="stat"><small>Najtańsza oferta</small><b>${!x.est && x.m ? money(x.m) : '—'}</b></div>
      <div class="stat"><small>Ofert</small><b>${num(x.q)}</b></div>
    </div>
    ${x.phases ? `<div class="vh">Fazy / warianty (${x.phases.length})</div><div class="vars">${x.phases.map(f => `<div class="var"><i style="background:${x.color}"></i><span>${esc(f.name)} · ${ofert(f.q)}</span><b>${f.est ? '≈ ' : ''}${money(f.p)}</b></div>`).join('')}</div>` : ''}
    ${same.length > 1 ? `<div class="vh">Wszystkie stany</div><div class="vars">${same.map(v => `<button class="var${v.h === x.h ? ' cur' : ''}" data-h="${esc(v.h)}"><i style="background:${WEARS[v.wear][2]}"></i><span>${WEARS[v.wear][0]}</span><b>${v.from ? 'od ' : ''}${v.est ? '≈ ' : ''}${money(v.p)}</b></button>`).join('')}</div>` : ''}
    <div class="myeq" data-h="${esc(x.h)}">${MY[x.h] ? `<span>${icon('case')}W Moim EQ</span><div class="stepper"><button data-mm="-1">−</button><span>${MY[x.h]}</span><button data-mm="1">+</button></div>` : `<button class="btn ghost" data-mm="1">${icon('case')}Mam to w EQ</button>`}</div>
    ${x.k === 'knife' || x.k === 'gloves' ? `<button class="btn acc" id="animBtn">${icon('play')}Zobacz inspect</button>` : ''}
    <a class="btn ghost" target="_blank" rel="noopener" href="https://steamcommunity.com/market/listings/730/${encodeURIComponent(x.h)}">${icon('steam')}Zobacz na rynku Steam</a>`;
  $('.sheet').scrollTop = 0;
  if ($('#modal').hidden) { $('#modal').hidden = false; openOverlay('modal', () => { $('#modal').hidden = true; }); }
  const ab = $('#animBtn'); if (ab) ab.onclick = () => openViewer(x);
}
$('#modalBody').addEventListener('click', e => {
  const mm = e.target.closest('[data-mm]');
  if (mm) { const h = mm.closest('.myeq').dataset.h, r = mm.getBoundingClientRect(); const was = MY[h]; myAdd(h, +mm.dataset.mm); if (!was) { heartBurst(r.left + r.width / 2, r.top + r.height / 2); toast('Dodano do Moje EQ'); } const sc = $('.sheet').scrollTop; showModal(h); $('.sheet').scrollTop = sc; if (document.body.dataset.view === 'eq') renderManual(); return; }
  const f = e.target.closest('#mfav'); if (f) { const r = f.getBoundingClientRect(); setFav(f.dataset.h, !FAV.has(f.dataset.h), r.left + r.width / 2, r.top + r.height / 2, true); return; } const v = e.target.closest('.var'); if (v && !v.classList.contains('cur')) showModal(v.dataset.h); });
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

// ---------- moje eq (ekwipunek Steam) ----------
// Steam nie pozwala stronom czytać ekwipunku bezpośrednio, więc idziemy przez publiczne pośredniki.
const PROXIES = [
  u => 'https://api.cors.lol/?url=' + encodeURIComponent(u),
  u => 'https://corsproxy.io/?url=' + encodeURIComponent(u),
  u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
  u => 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(u)
];
async function viaProxy(url, kind = 'json') {
  let last;
  for (const mk of PROXIES) {
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
      const r = await fetch(mk(url), { signal: c.signal }); clearTimeout(t);
      const txt = await r.text();
      if (kind === 'json') { const j = JSON.parse(txt); if (j && (j.assets || j.success === 1 || j.total_inventory_count === 0)) return j; last = j; continue; }
      if (txt.includes('<steamID64>') || txt.includes('<profile>')) return txt;
    } catch (e) { last = e; }
  }
  throw last || new Error('brak odpowiedzi');
}
const eq = { id: localStorage.steamid || '', data: JSON.parse(localStorage.eqcache || 'null'), loading: false, err: '' };
function steamLogin() {
  const back = location.origin + location.pathname;
  const p = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0', 'openid.mode': 'checkid_setup',
    'openid.return_to': back + '?steam=1', 'openid.realm': back,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select', 'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select'
  });
  location.href = 'https://steamcommunity.com/openid/login?' + p;
}
async function resolveId(txt) {
  txt = txt.trim();
  let m = txt.match(/(7656119\d{10})/); if (m) return m[1];
  m = txt.match(/steamcommunity\.com\/id\/([^/?#\s]+)/i) || txt.match(/^([\w-]{2,32})$/);
  if (!m) throw new Error('Nie rozpoznaję tego linku');
  const x = await viaProxy(`https://steamcommunity.com/id/${m[1]}/?xml=1`, 'xml');
  const id = (x.match(/<steamID64>(\d+)<\/steamID64>/) || [])[1];
  if (!id) throw new Error('Nie znalazłem takiego profilu');
  return id;
}
async function loadEq() {
  if (!eq.id || eq.loading) return;
  eq.loading = true; eq.err = ''; renderEq();
  // 1) plik przygotowany przez GitHub Actions (pewny, bez pośredników)
  try {
    const r = await fetch(`data/inv/${eq.id}.json?` + Date.now());
    if (r.ok) {
      const j = await r.json();
      if (j && j.items) {
        eq.data = j; eq.fromFile = true; eq.loading = false;
        try { localStorage.eqcache = JSON.stringify(j); } catch (e) {}
        renderEq(); return;
      }
    }
  } catch (e) {}
  eq.fromFile = false;
  // 2) zapasowo: publiczne pośredniki
  try {
    const items = new Map(); let start = '', total = 0;
    for (let page = 0; page < 5; page++) {
      const j = await viaProxy(`https://steamcommunity.com/inventory/${eq.id}/730/2?l=english&count=2000${start ? '&start_assetid=' + start : ''}`);
      total = j.total_inventory_count || 0;
      const desc = new Map((j.descriptions || []).map(d => [d.classid + '_' + d.instanceid, d]));
      for (const a of j.assets || []) {
        const d = desc.get(a.classid + '_' + a.instanceid); if (!d) continue;
        const h = d.market_hash_name, o = items.get(h);
        if (o) o.n += +a.amount || 1;
        else items.set(h, { h, n: +a.amount || 1, icon: d.icon_url, c: d.name_color ? '#' + d.name_color : '', ok: !!d.marketable, name: d.name });
      }
      if (!j.more_items || !j.last_assetid) break;
      start = j.last_assetid;
    }
    let prof = {};
    try {
      const x = await viaProxy(`https://steamcommunity.com/profiles/${eq.id}/?xml=1`, 'xml');
      prof = { name: (x.match(/<steamID><!\[CDATA\[(.*?)\]\]>/) || [])[1], avatar: (x.match(/<avatarMedium><!\[CDATA\[(.*?)\]\]>/) || [])[1] };
    } catch (e) {}
    eq.data = { at: Date.now(), total, items: [...items.values()], ...prof };
    try { localStorage.eqcache = JSON.stringify(eq.data); } catch (e) {}
  } catch (e) {
    eq.err = 'Steam nie odpowiedział przez pośredników. Twoje konto jest dopisane do automatu na GitHubie – ekwipunek pojawi się tu po jego najbliższym przebiegu (najpóźniej za kilka godzin). Na razie możesz dodać skiny ręcznie poniżej.';
  }
  eq.loading = false; renderEq();
}
// ręczne EQ – działa przy prywatnym profilu Steam
const MY = JSON.parse(localStorage.myeq || '{}');
const saveMy = () => { localStorage.myeq = JSON.stringify(MY); };
function myAdd(h, d) {
  MY[h] = Math.max(0, (MY[h] || 0) + d); if (!MY[h]) delete MY[h]; saveMy(); buzz(8);
}
function renderManual(focus) {
  const el = $('#eqMan'); if (!el) return;
  const rows = Object.entries(MY).map(([h, n]) => ({ x: st.byH.get(h), h, n })).filter(r => r.x).sort((a, b) => b.x.p * b.n - a.x.p * a.n);
  const total = rows.reduce((a, r) => a + r.x.p * r.n, 0), cnt = rows.reduce((a, r) => a + r.n, 0);
  el.innerHTML = `<div class="manhead"><div><h3>${icon('case')}Moje EQ – dodane ręcznie</h3><span class="muted small">${cnt ? num(cnt) + ' szt.' : 'Działa też przy prywatnym profilu Steam'}</span></div><b id="manTot">${money(total)}</b></div>
    <div class="mansearch"><svg class="ic"><use href="#i-all"/></svg><input id="manQ" type="search" placeholder="Wyszukaj swój skin i dodaj, np. AK-47 Redline FT" autocomplete="off" enterkeyhint="search"></div>
    <div class="manres" id="manRes"></div>
    <div class="eqlist">${rows.map((r, i) => `<div class="eqrow man" style="--c:${r.x.color};animation-delay:${Math.min(i, 15) * 25}ms" data-h="${esc(r.h)}">
      ${img(r.x)}<div class="n"><small>${esc((r.x.star ? '★ ' : '') + (r.x.weapon || CAT_NAME[r.x.k] || ''))}${r.x.stt ? ' · ST™' : ''}</small><b>${esc(r.x.skin)}</b><span class="muted small">${WEARS[r.x.wear]?.[0] || ''}</span></div>
      <div class="v"><b>${(r.x.from ? 'od ' : '') + money(r.x.p * r.n)}</b><div class="stepper"><button data-my="-1" aria-label="Mniej">−</button><span>${r.n}</span><button data-my="1" aria-label="Więcej">+</button></div></div></div>`).join('')}</div>
    ${cnt ? '' : '<p class="muted small" style="text-align:center;margin:14px 0 0">Możesz też dodawać skiny przyciskiem „Mam to w EQ” w oknie każdego skina.</p>'}`;
  if (focus) $('#manQ').focus();
}
function manSearch(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), box = $('#manRes');
  if (!words.length) { box.innerHTML = ''; return; }
  const WS = { fn: 0, mw: 1, ft: 2, ww: 3, bs: 4 };
  const wear = words.map(w => WS[w]).find(v => v != null), rest = words.filter(w => WS[w] == null);
  const rx = wordRx(rest), res = st.all.filter(x => rx.every(w => w.test(x.search)) && (wear == null || x.wear === wear)).sort(SORTS.pop).slice(0, 8);
  box.innerHTML = res.map(x => `<button class="mr" data-add="${esc(x.h)}" style="--c:${x.color}">${img(x)}<span><small>${esc((x.star ? '★ ' : '') + (x.weapon || ''))}${x.stt ? ' · ST™' : ''}</small><b>${esc(x.skin)}</b><i>${WEARS[x.wear]?.[1] || ''} · ${money(x.p)}</i></span><em>+</em></button>`).join('') || '<p class="muted small" style="padding:8px">Nic nie znalazłem</p>';
}
$('#eqpage').addEventListener('input', debounce(e => { if (e.target.id === 'manQ') manSearch(e.target.value); }, 150));
$('#eqpage').addEventListener('click', e => {
  const a = e.target.closest('[data-add]');
  if (a) { const r = a.getBoundingClientRect(); myAdd(a.dataset.add, 1); heartBurst(r.right - 24, r.top + r.height / 2); toast('Dodano do Moje EQ'); const q = $('#manQ').value; renderManual(); $('#manQ').value = q; manSearch(q); return; }
  const m = e.target.closest('[data-my]');
  if (m) { e.stopPropagation(); const row = m.closest('.eqrow'); myAdd(row.dataset.h, +m.dataset.my); renderManual(); return; }
  if (e.target.closest('#goMan')) { $('#manQ')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => $('#manQ')?.focus(), 400); }
}, true);
function renderEq() {
  $('#eqpage').innerHTML = '<div id="eqSteam"></div><div id="eqMan"></div>'; renderManual();
  const el = $('#eqSteam');
  if (!eq.id) {
    el.innerHTML = `<div class="eqlogin">
      <div class="eqbig">${icon('case')}</div>
      <h2>Ile jest warte moje EQ?</h2>
      <p class="muted">Połącz konto Steam, a policzę wartość wszystkich Twoich skinów CS2.</p>
      <button class="btn steambtn" id="steamLogin">${icon('agent')}Zaloguj przez Steam</button>
      <div class="or">albo</div>
      <form id="eqForm"><input id="eqIn" placeholder="Link do profilu Steam lub SteamID" autocomplete="off"><button class="btn">OK</button></form>
      <p class="muted small" id="eqMsg" style="margin:10px 0 0"></p>
      <button class="btn ghost" id="goMan" style="margin-top:10px">${icon('case')}Mam prywatny profil – dodam skiny ręcznie</button>
      <div class="help"><b>Logowanie Steam działa tylko z publicznym ekwipunkiem.</b> Steam nie pokazuje prywatnego ekwipunku żadnej innej stronie, nawet po zalogowaniu (logowanie daje tylko numer konta). Masz prywatny profil? Dodaj skiny ręcznie poniżej.<br><br><br>Steam → Twój profil → Edytuj profil → Ustawienia prywatności → <b>Ekwipunek: Publiczny</b>.<br><br>Logowanie odbywa się na oficjalnej stronie Steam – aplikacja nie widzi Twojego hasła, dostaje tylko numer konta.</div>
    </div>`;
    $('#steamLogin').onclick = steamLogin;
    $('#eqForm').onsubmit = async e => {
      e.preventDefault(); const msg = $('#eqMsg'); msg.textContent = 'Szukam profilu…';
      try { setSteam(await resolveId($('#eqIn').value)); } catch (er) { msg.textContent = er.message || 'Nie udało się'; }
    };
    return;
  }
  const d = eq.data;
  const rows = (d?.items || []).map(it => {
    const x = st.byH.get(it.h);
    return { ...it, x, p: x?.p ?? null, sum: x?.p ? x.p * it.n : 0 };
  }).sort((a, b) => b.sum - a.sum || (b.ok - a.ok));
  const total = rows.reduce((s, r) => s + r.sum, 0), priced = rows.filter(r => r.sum).reduce((s, r) => s + r.n, 0), count = rows.reduce((s, r) => s + r.n, 0);
  el.innerHTML = `<div class="eqhead">
      <img src="${esc(d?.avatar || 'icon.svg')}" alt="">
      <div class="who"><b>${esc(d?.name || 'Konto Steam')}</b><span>${count ? `${num(count)} przedm. · ${num(priced)} z ceną` : 'SteamID ' + esc(eq.id)}${d?.at ? ' · ' + ago(new Date(d.at)) : ''}</span></div>
      <div class="eqsum"><small>Wartość EQ</small><b id="eqTot">${d && st.all.length ? money(total) : '—'}</b></div>
    </div>
    <div class="eqbar"><button class="btn" id="eqRefresh">${eq.loading ? 'Pobieram…' : 'Odśwież'}</button><button class="btn ghost" id="eqOut">Wyloguj</button></div>
    ${eq.err ? `<div class="help" style="margin-bottom:12px"><b>${eq.err}</b><br><br>Ustaw: Steam → Profil → Edytuj profil → Ustawienia prywatności → <b>Ekwipunek: Publiczny</b>.</div>` : ''}
    ${eq.loading && !rows.length ? '<div class="spin"></div><p class="muted" style="text-align:center">Pobieram ekwipunek ze Steam…</p>' : ''}
    ${!eq.loading && d && !rows.length && !eq.err ? '<div class="empty"><h3>Pusty ekwipunek CS2</h3>Nie ma tu żadnych przedmiotów.</div>' : ''}
    ${rows.length ? eqBreakdown(rows) : ''}
    <div class="eqlist">${rows.map((r, i) => {
      const x = r.x, img = r.icon ? CDN + r.icon + '/120fx90f' : x?.img || '', q = parse({ h: r.h });
      const tags = (q.stt ? '<span class="tag st">StatTrak™</span>' : '') + (q.sv ? '<span class="tag sv">Souvenir</span>' : '') + (q.wear >= 0 ? `<span class="wb" style="--w:${WEARS[q.wear][2]}">${WEARS[q.wear][1]}</span>` : '');
      return `<div class="eqrow${r.sum ? '' : ' np'}" style="--c:${x?.color || r.c || '#2c2c35'};animation-delay:${Math.min(i, 15) * 25}ms" data-h="${esc(r.h)}">
        ${img ? `<img src="${img}" alt="" loading="lazy">` : ''}
        <div class="n"><small>${esc((q.star ? '★ ' : '') + (q.weapon || (x ? CAT_NAME[x.k] || '' : '')))}</small><b>${esc(q.skin)}</b>${tags ? `<div class="eqtags">${tags}${q.wear >= 0 ? `<span class="wl">${WEARS[q.wear][0]}</span>` : ''}</div>` : ''}</div>
        <div class="v"><b>${r.sum ? (x?.from ? 'od ' : '') + money(r.sum) : '—'}</b><small>${r.n > 1 ? r.n + ' × ' + (r.p ? money(r.p) : '') : r.sum ? '' : r.ok ? 'brak ceny' : 'nie do sprzedania'}</small></div>
      </div>`;
    }).join('')}</div>`;
  if (d && st.all.length && total && eq.shown !== total) { eq.shown = total; countUp($('#eqTot'), total, 1200); }
  $('#eqRefresh').onclick = loadEq;
  $('#eqOut').onclick = () => { eq.id = ''; eq.data = null; eq.err = ''; delete localStorage.steamid; delete localStorage.eqcache; renderEq(); };
}
// podsumowanie EQ: StatTrak, stany, rodzaje
function eqBreakdown(rows) {
  const g = new Map(), add = (key, label, color, r) => { const o = g.get(key) || g.set(key, { label, color, n: 0, v: 0 }).get(key); o.n += r.n; o.v += r.sum; };
  for (const r of rows) {
    const q = parse({ h: r.h }), k = r.x?.k;
    if (q.stt) add('st', 'StatTrak™', '#ff7a1a', r);
    if (q.sv) add('sv', 'Souvenir', '#ffd60a', r);
    if (q.wear >= 0) add('w' + q.wear, WEARS[q.wear][0], WEARS[q.wear][2], r);
    if (k === 'knife') add('knife', 'Noże', '#ffb21f', r);
    if (k === 'gloves') add('gloves', 'Rękawice', '#ffb21f', r);
    if (k === 'agent') add('agent', 'Agenci', '#9d4dff', r);
    if (k === 'case' || /Case$|Capsule$|Terminal$/.test(r.h)) add('case', 'Skrzynki / kapsuły', '#8a8a95', r);
    if (k === 'sticker' || /^(Sticker|Patch)/.test(r.h)) add('st2', 'Naklejki / naszywki', '#4aa3ff', r);
    if (!r.ok) add('nm', 'Nie do sprzedania', '#55555f', r);
  }
  const order = ['st', 'sv', 'w0', 'w1', 'w2', 'w3', 'w4', 'knife', 'gloves', 'agent', 'case', 'st2', 'nm'];
  return `<div class="eqbd">${order.filter(k => g.has(k)).map(k => { const o = g.get(k); return `<div style="--c:${o.color}"><small><i></i>${o.label}</small><b>${num(o.n)} szt.</b><span>${o.v ? money(o.v) : '—'}</span></div>`; }).join('')}</div>`;
}
function setSteam(id) {
  if (id !== eq.id) { eq.data = null; delete localStorage.eqcache; }
  eq.id = id; localStorage.steamid = id; renderEq(); loadEq();
}
$('#eqpage').addEventListener('click', e => { const r = e.target.closest('.eqrow'); if (r && st.byH.has(r.dataset.h)) showModal(r.dataset.h); });
// ---------- symulator skrzynek ----------
const KEY = 10.5; // klucz ~2.49 USD
const ODDS = [[.26, 'rare'], [.64, 5], [3.2, 4], [15.98, 3], [79.92, 2]];
const TIERC = t => t === 'rare' ? '#ffb21f' : RARS[t][2];
const TIERN = t => t === 'rare' ? '★ Nóż / rękawice' : RARS[t][0];
const WEIGHT = [7, 8, 23, 7, 55];
const cs = { list: null, cur: null, spinning: false, stats: JSON.parse(localStorage.csstats || '{"n":0,"spent":0,"won":0}') };
let byBase = null;
function baseIndex() {
  if (byBase) return byBase;
  byBase = new Map();
  for (const x of st.all) { if (x.sv) continue; const b = x.base.replace(/^★ /, ''); (byBase.get(b) || byBase.set(b, []).get(b)).push(x); }
  return byBase;
}
function variant(name) {
  const v = baseIndex().get(name.replace(/^★ /, '')) || [];
  if (!v.length) return null;
  const st10 = v.some(x => x.stt) && Math.random() < .1;
  let pool = v.filter(x => x.stt === st10 && x.p); if (!pool.length) pool = v.filter(x => x.p); if (!pool.length) return null;
  const tw = pool.reduce((a, x) => a + (x.wear >= 0 ? WEIGHT[x.wear] : 10), 0);
  let r = Math.random() * tw;
  for (const x of pool) { r -= x.wear >= 0 ? WEIGHT[x.wear] : 10; if (r <= 0) return x; }
  return pool[0];
}
function roll(c) {
  let u = Math.random() * 100, tier = 2;
  for (const [p, t] of ODDS) { if (u < p) { tier = t; break; } u -= p; }
  const order = ['rare', 5, 4, 3, 2];
  for (let i = order.indexOf(tier); i < order.length; i++) {
    const t = order[i], names = t === 'rare' ? c.r : c.s.filter(s => s[1] === t).map(s => s[0]);
    for (let k = 0; k < 6 && names.length; k++) { const x = variant(names[Math.floor(Math.random() * names.length)]); if (x) return { x, t }; }
  }
  return null;
}
const caseImg = c => c.i ? (c.i.startsWith('http') ? c.i : CDN + c.i + '/256fx256f') : '';
async function loadCases() {
  if (cs.list) return;
  try { const r = await fetch('data/cases.json?' + Math.floor(Date.now() / 3600000)); cs.list = await r.json(); } catch (e) { cs.list = []; }
}
async function renderCases() {
  const el = $('#casespage');
  if (!cs.list) { el.innerHTML = '<div class="spin"></div>'; await loadCases(); }
  if (!st.all.length) { el.innerHTML = '<div class="spin"></div><p class="muted" style="text-align:center">Wczytuję ceny…</p>'; return; }
  if (cs.mode === 'hl') return renderHL();
  if (cs.mode === 'inv') return renderInv();
  const S = cs.stats, bal = S.won - S.spent;
  const stats = `<div class="csstats"><div><small>Otwarte</small><b>${num(S.n)}</b></div><div><small>Wydane</small><b>${money(S.spent)}</b></div><div><small>Wygrane</small><b>${money(S.won)}</b></div><div><small>Bilans</small><b class="${bal >= 0 ? 'up' : 'down'}">${bal >= 0 ? '+' : ''}${money(bal)}</b></div></div>`;
  if (!cs.cur) {
    el.innerHTML = gameSeg() + `<div class="cshead"><h2>Otwieranie skrzynek</h2><p class="muted">Symulator z prawdziwą zawartością i szansami z gry. Sprawdź, czy by się opłaciło – bez wydawania pieniędzy.</p></div>${walletChip()}${stats}
      <div class="cslist">${cs.list.map((c, i) => { const p = st.byH.get(c.n)?.p; return `<button class="csitem" data-i="${i}" style="animation-delay:${Math.min(i, 20) * 25}ms"><img src="${caseImg(c)}" alt="" loading="lazy"><b>${esc(c.n.replace(/ Case$/, ''))}</b><span>${p != null ? money(p) : '—'}</span></button>`; }).join('')}</div>
      ${S.n ? '<button class="link" id="csReset" style="margin:18px auto;display:block">Wyzeruj statystyki</button>' : ''}`;
    return;
  }
  const c = cs.cur, price = (st.byH.get(c.n)?.p || 0) + KEY;
  const tiers = ['rare', 5, 4, 3, 2];
  const contents = tiers.flatMap(t => (t === 'rare' ? (c.r.length ? [['★ Rzadki przedmiot', 'rare']] : []) : c.s.filter(s => s[1] === t)).map(([n]) => {
    const x = t === 'rare' ? null : variant(n), parts = n.split(' | ');
    return `<div class="cstile" style="--c:${TIERC(t)}"><div class="cimg">${x ? img(x) : `<div class="ph gold">★</div>`}</div><small>${esc(parts.length > 1 ? parts[0] : '')}</small><b>${esc(parts.length > 1 ? parts[1] : n)}</b></div>`;
  })).join('');
  el.innerHTML = `<button class="back" id="csBack">← Wszystkie skrzynki</button>
    <div class="csopen"><img class="cbox" id="cbox" src="${caseImg(c)}" alt=""><h2>${esc(c.n)}</h2>
    <p class="muted small">Skrzynka ${money(price - KEY)} + klucz ≈ ${money(KEY)}</p>
    ${walletChip()}
    <div class="roul" id="roul"><div class="strip" id="strip"></div><div class="mark"></div></div>
    <div id="csres"></div>
    <div class="qty" id="csQty">${[1, 5, 10, 20, 40, 100, 500, 1000].map(n => `<button data-n="${n}" class="${cs.qty === n ? 'on' : ''}">${n}×</button>`).join('')}</div>
    <button class="btn acc" id="csOpen">${icon('case')}${openLabel(price)}</button></div>
    ${stats}
    <div class="odds">${ODDS.map(([p, t]) => `<span style="--c:${TIERC(t)}"><i></i>${TIERN(t)} <b>${String(p).replace('.', ',')}%</b></span>`).join('')}</div>
    <div class="vh">Zawartość</div><div class="csgrid">${contents}</div>`;
  const strip = $('#strip');
  strip.innerHTML = Array.from({ length: 9 }, () => { const r = roll(c); return r ? rtile(r) : ''; }).join('');
}
const rtile = r => `<div class="rt" style="--c:${TIERC(r.t)}">${img(r.x)}<small>${esc(r.x.skin)}</small></div>`;
cs.qty = 1;
const openLabel = price => cs.qty > 1 ? `Otwórz ${num(cs.qty)} skrzynek za ${money(price * cs.qty)}` : `Otwórz za ${money(price)}`;
// ---------- portfel, schowek, osiągnięcia ----------
cs.wallet = localStorage.cswallet != null ? +localStorage.cswallet : 1000;
cs.inv = JSON.parse(localStorage.csinv || '{}');
cs.ach = new Set(JSON.parse(localStorage.csach || '[]'));
const saveCs = () => { localStorage.cswallet = cs.wallet; localStorage.csinv = JSON.stringify(cs.inv); localStorage.csstats = JSON.stringify(cs.stats); localStorage.csach = JSON.stringify([...cs.ach]); };
const walletChip = () => `<div class="wallet"><span>${icon('wallet')}Portfel</span><b id="walletV">${money(cs.wallet)}</b><button id="topup" aria-label="Doładuj">+ 1000 zł</button></div>`;
function updWallet() { const w = $('#walletV'); if (w) { w.textContent = money(cs.wallet); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump'); } }
function canPay(total) {
  if (cs.wallet >= total) return true;
  toast('Za mało w portfelu – doładuj +1000 zł'); buzz([30, 40, 30]);
  const w = $('.wallet'); if (w) { w.classList.remove('nope'); void w.offsetWidth; w.classList.add('nope'); }
  return false;
}
const ACH = [
  ['first', '🎁', 'Pierwsza skrzynka', 'Otwórz 1 skrzynkę', S => S.n >= 1],
  ['c100', '📦', 'Kolekcjoner', 'Otwórz 100 skrzynek', S => S.n >= 100],
  ['c1000', '🏭', 'Fabryka skrzynek', 'Otwórz 1000 skrzynek', S => S.n >= 1000],
  ['c10k', '🤯', 'Uzależniony', 'Otwórz 10 000 skrzynek', S => S.n >= 10000],
  ['covert', '🔴', 'Czerwony drop', 'Wylosuj Covert', (S, c) => c.covert],
  ['knife', '🔪', 'Złoty drop', 'Wylosuj nóż lub rękawice', (S, c) => c.rare],
  ['st', '⚙️', 'StatTrak™', 'Wylosuj coś ze StatTrakiem', (S, c) => c.stt],
  ['fn', '✨', 'Prosto z fabryki', 'Wylosuj Covert w Factory New', (S, c) => c.covertFN],
  ['plus', '📈', 'Na plusie', 'Wyjdź na plus przy 10+ skrzynkach naraz', (S, c) => c.plus],
  ['k1', '💰', 'Tysiącznik', 'Jeden drop wart ponad 1000 zł', (S, c) => c.big],
  ['rich', '🤑', 'Bogacz', 'Miej 10 000 zł w portfelu', () => cs.wallet >= 10000],
  ['broke', '💸', 'Bankrut', 'Wydaj na skrzynki ponad 5000 zł', S => S.spent >= 5000]
];
function record(res, price) {
  const S = cs.stats, won = res.reduce((a, r) => a + r.x.p, 0), spent = price * res.length;
  S.n += res.length; S.spent += spent; S.won += won; cs.wallet -= spent;
  const ctx = { plus: res.length >= 10 && won > spent };
  for (const r of res) {
    cs.inv[r.x.h] = (cs.inv[r.x.h] || 0) + 1;
    if (!S.best || r.x.p > S.best.p) S.best = { h: r.x.h, p: r.x.p };
    if (r.t === 'rare') ctx.rare = 1; if (r.t === 5) ctx.covert = 1; if (r.t === 5 && r.x.wear === 0) ctx.covertFN = 1;
    if (r.x.stt) ctx.stt = 1; if (r.x.p >= 1000) ctx.big = 1;
  }
  checkAch(ctx); saveCs(); updWallet();
  return { won, spent };
}
function checkAch(ctx = {}) {
  const got = ACH.filter(a => !cs.ach.has(a[0]) && a[4](cs.stats, ctx));
  got.forEach((a, i) => { cs.ach.add(a[0]); if (i < 3) setTimeout(() => { achPop(a); confetti(40); buzz([20, 40, 20]); }, 600 + i * 1700); });
  if (got.length > 3) setTimeout(() => toast(`🏆 +${got.length - 3} kolejne osiągnięcia – zobacz w Schowku`), 600 + 3 * 1700);
  if (got.length) saveCs();
}
function achPop(a) {
  const el = document.createElement('div'); el.className = 'achpop';
  el.innerHTML = `<span>${a[1]}</span><div><small>Osiągnięcie odblokowane</small><b>${a[2]}</b></div>`;
  document.body.append(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3200);
}
function renderInv() {
  const rows = Object.entries(cs.inv).map(([h, n]) => ({ x: st.byH.get(h), n })).filter(r => r.x).sort((a, b) => b.x.p * b.n - a.x.p * a.n);
  const val = rows.reduce((a, r) => a + r.x.p * r.n, 0), cnt = rows.reduce((a, r) => a + r.n, 0);
  $('#casespage').innerHTML = gameSeg() + `<div class="invtop">
      <div class="invcard w"><small>${icon('wallet')}Portfel</small><b id="walletV">${money(cs.wallet)}</b><button class="btn ghost" id="topup">+ Doładuj 1000 zł</button></div>
      <div class="invcard"><small>${icon('case')}Schowek · ${num(cnt)} szt.</small><b>${money(val)}</b><button class="btn" id="sellAll" ${cnt ? '' : 'disabled'}>Sprzedaj wszystko</button></div>
    </div>
    ${cnt ? `<div class="invbar"><button class="chip" id="sellCheap">Sprzedaj tanie (&lt; 5 zł)</button><span class="muted small">Sprzedajesz po cenie rynkowej</span></div>` : ''}
    <div class="invlist">${rows.slice(0, 300).map((r, i) => `<div class="invrow" style="--c:${r.x.color};animation-delay:${Math.min(i, 15) * 20}ms" data-h="${esc(r.x.h)}">
      ${img(r.x)}<div class="n"><small>${esc((r.x.star ? '★ ' : '') + (r.x.weapon || ''))}${r.x.stt ? ' · ST™' : ''}</small><b>${esc(r.x.skin)}</b><span>${WEARS[r.x.wear]?.[1] || ''}${r.n > 1 ? ' · ' + r.n + ' szt.' : ''}</span></div>
      <button class="sell" data-sell="${esc(r.x.h)}">${money(r.x.p * r.n)}<small>sprzedaj</small></button></div>`).join('') || '<div class="empty"><h3>Schowek jest pusty</h3>Otwórz skrzynki – wszystko, co wylosujesz, ląduje tutaj.</div>'}</div>
    ${rows.length > 300 ? `<p class="muted small" style="text-align:center">+ ${rows.length - 300} tańszych przedmiotów</p>` : ''}
    <div class="vh">Osiągnięcia · ${cs.ach.size}/${ACH.length}</div>
    <div class="achgrid">${ACH.map(a => `<div class="ach${cs.ach.has(a[0]) ? ' on' : ''}"><span>${a[1]}</span><b>${a[2]}</b><small>${a[3]}</small></div>`).join('')}</div>`;
}
function sell(hs) {
  let got = 0;
  for (const h of hs) { const x = st.byH.get(h), n = cs.inv[h] || 0; if (x && n) { got += x.p * n; delete cs.inv[h]; } }
  if (!got) return;
  cs.wallet += got; checkAch(); saveCs(); renderInv(); updWallet(); toast('Sprzedano za ' + money(got)); buzz(15);
}
// masowe otwieranie (100–1000): szybkie przeliczanie z licznikiem na żywo
function openMass() {
  if (cs.spinning) return;
  const c = cs.cur, n = cs.qty, price = (st.byH.get(c.n)?.p || 0) + KEY;
  if (!canPay(price * n)) return;
  cs.spinning = true; $('#csOpen').disabled = true; $('#roul').style.display = 'none';
  $('#cbox').classList.add('rumble');
  const res = [], cnt = { rare: 0, 5: 0, 4: 0, 3: 0, 2: 0 };
  $('#csres').innerHTML = `<div class="mass"><div class="mhead"><b id="mN">0</b><span>/ ${num(n)}</span></div>
    <div class="mbar"><i id="mBar"></i></div>
    <div class="mlive">${['rare', 5, 4, 3, 2].map(t => `<span style="--c:${TIERC(t)}"><i></i><b id="mc${t}">0</b></span>`).join('')}</div>
    <div class="mrow"><span>Wylosowano za</span><b id="mWon">0,00 zł</b></div><div class="feed" id="feed"></div></div><div id="msum"></div>`;
  const dur = 2200 + Math.log10(n) * 900, t0 = performance.now();
  const frame = now => {
    const k = Math.min(1, (now - t0) / dur), target = Math.round(n * (1 - Math.pow(1 - k, 2)));
    let feed = '';
    while (res.length < target) {
      const r = roll(c); if (!r) break; res.push(r); cnt[r.t]++;
      if (TORD(r.t) >= 4) feed = `<div class="fi" style="--c:${TIERC(r.t)}" data-h="${esc(r.x.h)}">${img(r.x)}<b>${money(r.x.p)}</b></div>` + feed;
      if (r.t === 'rare') { buzz([40, 30, 40]); confetti(60); }
    }
    $('#mN').textContent = num(res.length); $('#mBar').style.width = (res.length / n * 100) + '%';
    for (const t in cnt) $('#mc' + t).textContent = num(cnt[t]);
    $('#mWon').textContent = money(res.reduce((a, r) => a + r.x.p, 0));
    if (feed) { const f = $('#feed'); f.insertAdjacentHTML('afterbegin', feed); while (f.children.length > 24) f.lastChild.remove(); }
    if (res.length < n && k < 1) return requestAnimationFrame(frame);
    finishMass(res, price);
  };
  requestAnimationFrame(frame);
}
function finishMass(res, price) {
  cs.spinning = false; $('#csOpen').disabled = false; $('#cbox').classList.remove('rumble');
  const { won, spent } = record(res, price), diff = won - spent;
  const top = [...res].sort((a, b) => b.x.p - a.x.p).slice(0, 12);
  const cnt = t => res.filter(r => r.t === t).length;
  $('#msum').innerHTML = `<div class="msum"><div class="mrow"><span>Wydane</span><b>${money(spent)}</b></div><div class="mrow"><span>Wylosowane skiny warte</span><b>${money(won)}</b></div>
    <div class="mrow mtot"><span>Wynik</span><b class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${money(diff)}</b></div>
    <div class="mrow"><span>Zwrot</span><b>${Math.round(won / spent * 100)}%</b></div>
    <div class="mtiers">${['rare', 5, 4, 3, 2].filter(t => cnt(t)).map(t => `<span style="--c:${TIERC(t)}"><i></i>${TIERN(t)} <b>${num(cnt(t))}</b></span>`).join('')}</div>
    <div class="vh" style="margin-top:12px">Top ${top.length} dropów</div>
    <div class="multi">${top.map((r, i) => `<div class="mt${i === 0 ? ' best' : ''}" data-h="${esc(r.x.h)}" style="--c:${TIERC(r.t)};--d:${i * 90}ms"><div class="mtin"><div class="mback">${icon('case')}</div><div class="mfront">${img(r.x)}<small>${esc(r.x.skin)}</small><b>${money(r.x.p)}</b></div></div></div>`).join('')}</div>
    <p class="muted small" style="margin:10px 0 0">Wszystko trafiło do Schowka – możesz to sprzedać.</p></div>`;
  const s2 = document.querySelector('.csstats'); if (s2) s2.outerHTML = statsHTML();
  buzz(diff >= 0 ? [30, 60, 30, 60, 80] : 25);
  if (diff >= 0) confetti(100);
}
function statsHTML() {
  const S = cs.stats, bal = S.won - S.spent;
  return `<div class="csstats"><div><small>Otwarte</small><b>${num(S.n)}</b></div><div><small>Wydane</small><b>${money(S.spent)}</b></div><div><small>Wygrane</small><b>${money(S.won)}</b></div><div><small>Bilans</small><b class="${bal >= 0 ? 'up' : 'down'}">${bal >= 0 ? '+' : ''}${money(bal)}</b></div></div>`;
}
const TORD = t => t === 'rare' ? 9 : t;
// otwieranie wielu skrzynek naraz: kafelki odkrywają się jeden po drugim
function openMany() {
  if (cs.spinning) return;
  const c = cs.cur, n = cs.qty, price = (st.byH.get(c.n)?.p || 0) + KEY;
  if (n > 40) return openMass();
  if (!canPay(price * n)) return;
  const res = Array.from({ length: n }, () => roll(c)).filter(Boolean);
  if (!res.length) return;
  cs.spinning = true; $('#csOpen').disabled = true;
  $('#roul').style.display = 'none';
  $('#cbox').classList.remove('shake'); void $('#cbox').offsetWidth; $('#cbox').classList.add('shake');
  const step = Math.max(45, Math.min(160, 2600 / n));
  $('#csres').innerHTML = `<div class="multi">${res.map((r, i) => `<div class="mt" data-h="${esc(r.x.h)}" style="--c:${TIERC(r.t)};--d:${i * step}ms"><div class="mtin"><div class="mback">${icon('case')}</div><div class="mfront">${img(r.x)}<small>${esc(r.x.skin)}</small><b>${money(r.x.p)}</b></div></div></div>`).join('')}</div><div id="msum"></div>`;
  res.forEach((r, i) => setTimeout(() => { buzz(TORD(r.t) >= 4 ? [20, 30, 20] : 5); if (TORD(r.t) >= 4) confetti(r.t === 'rare' ? 120 : 30); }, i * step + 350));
  setTimeout(() => {
    cs.spinning = false; $('#csOpen').disabled = false;
    const { won, spent } = record(res, price);
    const best = res.reduce((a, r) => r.x.p > a.x.p ? r : a);
    const cnt = t => res.filter(r => r.t === t).length, diff = won - spent;
    $('#msum').innerHTML = `<div class="msum"><div class="mrow"><span>Wydane</span><b>${money(spent)}</b></div><div class="mrow"><span>Wygrane</span><b>${money(won)}</b></div>
      <div class="mrow mtot"><span>Wynik</span><b class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${money(diff)}</b></div>
      <div class="mtiers">${['rare', 5, 4, 3, 2].filter(t => cnt(t)).map(t => `<span style="--c:${TIERC(t)}"><i></i>${TIERN(t)} <b>${cnt(t)}</b></span>`).join('')}</div>
      <div class="mbest" data-h="${esc(best.x.h)}" style="--c:${TIERC(best.t)}">${img(best.x)}<div><small>Najlepszy drop</small><b>${esc((best.x.weapon ? best.x.weapon + ' | ' : '') + best.x.skin)}</b><span>${WEARS[best.x.wear]?.[0] || ''} · ${money(best.x.p)}</span></div></div></div>`;
    $('.multi').querySelectorAll('.mt').forEach((el, i) => { if (res[i] === best) el.classList.add('best'); });
    const s2 = document.querySelector('.csstats'); if (s2) s2.outerHTML = statsHTML();
    buzz(diff >= 0 ? [30, 60, 30, 60, 80] : 25);
  }, (res.length - 1) * step + 900);
}
function openCase() {
  if (cs.qty > 1) return openMany();
  $('#roul').style.display = '';
  if (cs.spinning) return;
  const c = cs.cur, price = (st.byH.get(c.n)?.p || 0) + KEY, W = 124, WIN = 44;
  const items = Array.from({ length: 52 }, () => roll(c)).filter(Boolean);
  const win = items[WIN]; if (!win) return;
  if (!canPay(price)) return;
  cs.spinning = true; $('#csOpen').disabled = true; $('#csres').innerHTML = '';
  const strip = $('#strip'), box = $('#roul');
  strip.style.transition = 'none'; strip.style.transform = 'translateX(0)';
  strip.innerHTML = items.map(rtile).join('');
  $('#cbox').classList.remove('shake'); void strip.offsetWidth; $('#cbox').classList.add('shake');
  const target = WIN * W + W / 2 - box.clientWidth / 2 + (Math.random() - .5) * (W - 24);
  requestAnimationFrame(() => { strip.style.transition = 'transform 6s cubic-bezier(.1,.75,.15,1)'; strip.style.transform = `translateX(${-target}px)`; });
  // tykanie przy każdym mijanym przedmiocie
  let lastI = -1; const t0 = performance.now();
  const tick = () => {
    if (!cs.spinning) return;
    const m = new DOMMatrix(getComputedStyle(strip).transform), i = Math.floor((-m.m41 + box.clientWidth / 2) / W);
    if (i !== lastI) { lastI = i; buzz(4); }
    if (performance.now() - t0 < 6100) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(() => {
    cs.spinning = false; $('#csOpen').disabled = false;
    const x = win.x, S = cs.stats; record([win], price);
    strip.children[WIN]?.classList.add('win');
    const diff = x.p - price;
    $('#csres').innerHTML = `<div class="csres" style="--c:${TIERC(win.t)}" data-h="${esc(x.h)}"><div class="cimg">${img(x, true)}</div><div><small style="color:${TIERC(win.t)}">${TIERN(win.t)}${x.stt ? ' · StatTrak™' : ''}</small><b>${esc((x.star ? '★ ' : '') + (x.weapon ? x.weapon + ' | ' : '') + x.skin)}</b><span>${x.wear >= 0 ? WEARS[x.wear][0] + ' · ' : ''}${money(x.p)}</span><em class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${money(diff)}</em></div></div>`;
    if (win.t === 'rare' || win.t >= 4) { confetti(win.t === 'rare' ? 140 : 70); buzz([30, 60, 30, 60, 80]); } else buzz(20);
    const s2 = document.querySelector('.csstats'); if (s2) s2.outerHTML = (() => { const bal = S.won - S.spent; return `<div class="csstats"><div><small>Otwarte</small><b>${num(S.n)}</b></div><div><small>Wydane</small><b>${money(S.spent)}</b></div><div><small>Wygrane</small><b>${money(S.won)}</b></div><div><small>Bilans</small><b class="${bal >= 0 ? 'up' : 'down'}">${bal >= 0 ? '+' : ''}${money(bal)}</b></div></div>`; })();
  }, 6150);
}
function confetti(n) {
  const cols = ['#ff8a2b', '#ffb21f', '#ec3cff', '#4f6dff', '#22ff88', '#ff3d4f', '#fff'];
  const f = document.createElement('div'); f.className = 'confetti';
  f.innerHTML = Array.from({ length: n }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};--dx:${(Math.random() - .5) * 200}px;--r:${Math.random() * 1080 - 540}deg;animation-duration:${(1.8 + Math.random() * 1.6).toFixed(2)}s;animation-delay:${(Math.random() * .4).toFixed(2)}s;width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px"></i>`).join('');
  document.body.append(f); setTimeout(() => f.remove(), 4200);
}
$('#casespage').addEventListener('click', e => {
  const it = e.target.closest('.csitem'); if (it) { cs.cur = cs.list[+it.dataset.i]; renderCases(); scrollTo({ top: 0 }); return; }
  if (e.target.closest('#csBack')) { if (cs.spinning) return; cs.cur = null; renderCases(); return; }
  if (e.target.closest('#csOpen')) { openCase(); return; }
  const q = e.target.closest('#csQty button');
  if (q) { if (cs.spinning) return; cs.qty = +q.dataset.n; $$('#csQty button').forEach(b => b.classList.toggle('on', b === q)); $('#csOpen').innerHTML = icon('case') + openLabel((st.byH.get(cs.cur.n)?.p || 0) + KEY); return; }
  const mt = e.target.closest('.mt,.mbest'); if (mt && !cs.spinning) { showModal(mt.dataset.h); return; }
  if (e.target.closest('#topup')) { cs.wallet += 1000; saveCs(); updWallet(); checkAch(); toast('+1000 zł w portfelu'); buzz(15); return; }
  const sb = e.target.closest('[data-sell]'); if (sb) { const row = sb.closest('.invrow'); row.classList.add('sold'); setTimeout(() => sell([sb.dataset.sell]), 280); return; }
  if (e.target.closest('#sellAll')) { sell(Object.keys(cs.inv)); confetti(50); return; }
  if (e.target.closest('#sellCheap')) { sell(Object.keys(cs.inv).filter(h => (st.byH.get(h)?.p || 0) < 5)); return; }
  const ir = e.target.closest('.invrow,.fi'); if (ir) { showModal(ir.dataset.h); return; }
  if (e.target.closest('#csReset')) { cs.stats = { n: 0, spent: 0, won: 0 }; saveCs(); renderCases(); return; }
  const r = e.target.closest('.csres'); if (r) showModal(r.dataset.h);
});

// ---------- gra: droższy czy tańszy? ----------
const gameSeg = () => `<div class="seg" id="gseg">${[['cases', 'case', 'Skrzynki'], ['inv', 'wallet', 'Schowek'], ['hl', 'star', 'Zgadnij']].map(([g, ic, l]) => `<button data-g="${g}" class="${cs.mode === g ? 'on' : ''}">${icon(ic)}${l}</button>`).join('')}</div>`;
cs.mode = 'cases';
const hl = { a: null, b: null, streak: 0, best: +(localStorage.hlbest || 0), busy: false, over: false };
let hlPool = null;
function hlPick(not) {
  if (!hlPool) hlPool = st.all.filter(x => x.q >= 5 && !x.est && x.p >= 1 && x.img && x.wear >= 0 && x.k !== 'sticker');
  for (let i = 0; i < 50; i++) {
    const y = hlPool[Math.floor(Math.random() * hlPool.length)];
    if (!not) return y;
    const r = y.p / not.p;
    if (y.base !== not.base && r > .55 && r < 1.8 && Math.abs(y.p - not.p) > .5) return y; // podobne ceny = trudniej
  }
  return hlPool[Math.floor(Math.random() * hlPool.length)];
}
const hlCard = (x, show, cls = '') => `<div class="hlc ${cls}" style="--c:${x.color}"><div class="hlimg">${img(x, true)}</div>
  <small>${esc((x.star ? '★ ' : '') + (x.weapon || CAT_NAME[x.k] || ''))}${x.stt ? ' · StatTrak™' : ''}</small><b>${esc(x.skin)}</b><span class="hlw">${WEARS[x.wear]?.[0] || ''}</span>
  <div class="hlp">${show ? `<strong>${money(x.p)}</strong>` : '<strong class="q">? zł</strong>'}</div></div>`;
function renderHL(anim) {
  if (!hl.a) { hl.a = hlPick(); hl.b = hlPick(hl.a); }
  $('#casespage').innerHTML = gameSeg() + `<div class="cshead"><h2>Droższy czy tańszy?</h2><p class="muted">Zgadnij, czy drugi skin jest droższy od pierwszego. Ile trafisz z rzędu?</p></div>
    <div class="hlscore"><div><small>Seria</small><b id="hlS">${hl.streak}</b></div><div><small>Rekord</small><b>${hl.best}</b></div></div>
    <div class="hlwrap${anim ? ' slide' : ''}" id="hlwrap">${hlCard(hl.a, true)}<div class="vs">VS</div>${hlCard(hl.b, false, 'b')}</div>
    <div class="hlbtns" id="hlbtns">${hl.over ? `<button class="btn acc" id="hlAgain">Zagraj jeszcze raz</button>` : `<button class="btn up" data-g="1">▲ Droższy</button><button class="btn down" data-g="0">▼ Tańszy</button>`}</div>`;
}
function countUp(el, to, ms = 700) {
  const t0 = performance.now();
  const f = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = money(to * e); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function hlGuess(up) {
  if (hl.busy || hl.over) return; hl.busy = true;
  const ok = up ? hl.b.p >= hl.a.p : hl.b.p <= hl.a.p;
  const bc = $('.hlc.b'), pe = bc.querySelector('.hlp strong');
  pe.classList.remove('q'); countUp(pe, hl.b.p);
  $$('#hlbtns .btn').forEach(b => b.disabled = true);
  setTimeout(() => {
    bc.classList.add(ok ? 'ok' : 'bad'); buzz(ok ? 15 : [40, 50, 40]);
    if (ok) {
      hl.streak++; if (hl.streak > hl.best) { hl.best = hl.streak; localStorage.hlbest = hl.best; }
      $('#hlS').textContent = hl.streak; $('#hlS').classList.add('bump');
      if (hl.streak % 5 === 0) confetti(60);
      setTimeout(() => { hl.a = hl.b; hl.b = hlPick(hl.a); hl.busy = false; renderHL(true); }, 1000);
    } else {
      hl.over = true; hl.busy = false;
      setTimeout(() => { renderHL(); toast(hl.streak >= hl.best && hl.streak ? '🏆 Nowy rekord: ' + hl.streak : 'Koniec! Seria: ' + hl.streak); }, 1100);
    }
  }, 750);
}
$('#casespage').addEventListener('click', e => {
  const g = e.target.closest('#gseg button'); if (g) { if (cs.spinning) return; cs.mode = g.dataset.g; renderCases(); return; }
  const b = e.target.closest('#hlbtns [data-g]'); if (b) { hlGuess(b.dataset.g === '1'); return; }
  if (e.target.closest('#hlAgain')) { Object.assign(hl, { a: null, b: null, streak: 0, over: false }); renderHL(); }
}, true);

function showView(v) {
  document.body.dataset.view = v;
  $$('#tabs button').forEach(t => t.classList.toggle('on', t.dataset.v === v));
  if (v === 'combo') renderCombo();
  if (v === 'cases') renderCases();
  if (v === 'eq') { renderEq(); if (eq.id && (!eq.data || Date.now() - eq.data.at > 30 * 60000)) loadEq(); }
  // płynne wejście nowej zakładki
  document.body.classList.remove('vin'); void document.body.offsetWidth; document.body.classList.add('vin');
  setHH(); scrollTo({ top: 0 });
}
// powrót z logowania Steam
(() => {
  const q = new URLSearchParams(location.search), cid = q.get('openid.claimed_id');
  if (!q.has('steam')) return;
  history.replaceState(null, '', location.pathname);
  const m = (cid || '').match(/(7656119\d{10})/);
  if (m) { localStorage.steamid = m[1]; eq.id = m[1]; }
  document.body.dataset.view = 'eq';
})();

// ---------- zakładki ----------
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) showView(b.dataset.v);
});
const setHH = () => document.documentElement.style.setProperty('--hh', $('#top').offsetHeight + 'px');
addEventListener('resize', setHH);

// ---------- start ----------
function hideSplash() {
  const sp = $('#splash'); if (!sp || sp.classList.contains('out')) return;
  setTimeout(() => sp.classList.add('out'), Math.max(0, 1000 - performance.now()));
}
setTimeout(hideSplash, 4000);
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
    st.updated = j.updated; st.source = j.source; hideSplash();
    apply();
    if (document.body.dataset.view === 'combo') renderCombo();
    if (document.body.dataset.view === 'eq') renderEq();
    if (document.body.dataset.view === 'cases') renderCases();
  } catch (e) {
    $('#status').textContent = '';
    $('#grid').innerHTML = `<div class="empty"><h3>Nie udało się wczytać cen</h3>Sprawdź internet i spróbuj ponownie.<br><br><button class="btn" style="max-width:200px;margin:auto" onclick="location.reload()">Odśwież</button></div>`;
  }
}
init();
if (document.body.dataset.view === 'eq') showView('eq');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
}
