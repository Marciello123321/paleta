const $ = s => document.querySelector(s);
// Adres serwera/proxy do Steam. Puste = ten sam adres co strona. Można ustawić np. localStorage.api='https://moj-worker.workers.dev'
const API = (localStorage.api || '').replace(/\/$/, '');
const CATS = [
  ['Wszystko', {}], ['🔪 Noże', { Type: 'CSGO_Type_Knife' }], ['🧤 Rękawiczki', { Type: 'Type_Hands' }],
  ['Karabiny', { Type: 'CSGO_Type_Rifle' }], ['Pistolety', { Type: 'CSGO_Type_Pistol' }], ['SMG', { Type: 'CSGO_Type_SMG' }],
  ['Strzelby', { Type: 'CSGO_Type_Shotgun' }], ['Ciężkie', { Type: 'CSGO_Type_Machinegun' }],
  ['Naklejki', { Type: 'CSGO_Tool_Sticker' }], ['Skrzynki', { Type: 'CSGO_Type_WeaponCase' }], ['Agenci', { Type: 'Type_CustomPlayer' }]
];
const WEARS = [['Factory New', 'FN', 0, '#4ade80'], ['Minimal Wear', 'MW', 1, '#a3e635'], ['Field-Tested', 'FT', 2, '#facc15'], ['Well-Worn', 'WW', 3, '#fb923c'], ['Battle-Scarred', 'BS', 4, '#ef4444']];
const WEAR_PL = { 'Factory New': 'Prosto z fabryki', 'Minimal Wear': 'Lekko znoszone', 'Field-Tested': 'Po terenie', 'Well-Worn': 'Znoszone', 'Battle-Scarred': 'Zniszczone' };
const QUALS = [['Wszystkie', null], ['StatTrak™', 'tag_strange'], ['Souvenir', 'tag_tournament'], ['★ Noże/rękawice', 'tag_unusual']];
const RARS = [['Consumer', 'Common', '#b0c3d9'], ['Industrial', 'Uncommon', '#5e98d9'], ['Mil-Spec', 'Rare', '#4b69ff'], ['Restricted', 'Mythical', '#8847ff'], ['Classified', 'Legendary', '#d32ce6'], ['Covert', 'Ancient', '#eb4b4b'], ['Contraband', 'Immortal', '#e4ae39']];


// --- połączenie ze Steam bez własnego serwera: przez darmowe publiczne pośredniki (CORS) ---
const STEAM = 'https://steamcommunity.com/market/';
const PROXIES = [u => 'https://corsproxy.io/?url=' + encodeURIComponent(u), u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u), u => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u)];
const memo = new Map();
async function steamJson(path, params) {
  if (API || /^(localhost|127\.|192\.168\.)/.test(location.hostname)) { // własny serwer/worker, jeśli jest
    const r = await fetch(API + '/api/' + path + '?' + params); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'błąd ' + r.status); return j;
  }
  const url = STEAM + (path === 'search' ? 'search/render/' : 'priceoverview/') + '?' + params;
  if (memo.has(url) && Date.now() - memo.get(url).t < 300000) return memo.get(url).v;
  const start = +sessionStorage.px || 0; let last = 'brak odpowiedzi';
  for (let n = 0; n < PROXIES.length; n++) {
    const i = (start + n) % PROXIES.length;
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(PROXIES[i](url), { signal: ctl.signal }); clearTimeout(to);
      if (r.status === 429) { last = 'Steam prosi o chwilę przerwy, spróbuj za minutę'; continue; }
      const v = await r.json(); if (!r.ok || v == null) throw new Error('błąd ' + r.status);
      sessionStorage.px = i; memo.set(url, { t: Date.now(), v }); return v;
    } catch (e) { last = e.name === 'AbortError' ? 'przekroczony czas' : e.message; }
  }
  throw new Error(last);
}

const st = { cat: 0, wear: new Set(), qual: 0, rar: new Set(), q: '', sort: 'popular|desc', start: 0, total: 0, items: [], demo: false, loading: false, token: 0 };
const PAGE = 48;

function chips(el, list, on, label) {
  el.innerHTML = list.map((x, i) => `<button class="chip ${on(i) ? 'on' : ''}" data-i="${i}">${label(x)}</button>`).join('');
}
function renderFilters() {
  $('#cats').innerHTML = CATS.map((c, i) => `<button class="${i === st.cat ? 'on' : ''}" data-i="${i}">${c[0]}</button>`).join('');
  chips($('#wearChips'), WEARS, i => st.wear.has(i), w => `<i style="background:${w[3]}"></i>${w[1]} · ${WEAR_PL[w[0]]}`);
  chips($('#qualChips'), QUALS, i => st.qual === i, q => q[0]);
  chips($('#rarChips'), RARS, i => st.rar.has(i), r => `<i style="background:${r[2]}"></i>${r[0]}`);
}
$('#cats').onclick = e => { const b = e.target.closest('button'); if (b) { st.cat = +b.dataset.i; renderFilters(); load(true); } };
$('#wearChips').onclick = e => { const b = e.target.closest('button'); if (b) { const i = +b.dataset.i; st.wear.has(i) ? st.wear.delete(i) : st.wear.add(i); renderFilters(); load(true); } };
$('#qualChips').onclick = e => { const b = e.target.closest('button'); if (b) { st.qual = +b.dataset.i; renderFilters(); load(true); } };
$('#rarChips').onclick = e => { const b = e.target.closest('button'); if (b) { const i = +b.dataset.i; st.rar.has(i) ? st.rar.delete(i) : st.rar.add(i); renderFilters(); load(true); } };
$('#searchForm').onsubmit = e => { e.preventDefault(); st.q = $('#q').value.trim(); load(true); };
$('#sort').onchange = e => { st.sort = e.target.value; load(true); };
$('#minP').oninput = $('#maxP').oninput = () => render();
$('#reset').onclick = () => { Object.assign(st, { cat: 0, wear: new Set(), qual: 0, rar: new Set(), q: '' }); $('#q').value = ''; $('#minP').value = $('#maxP').value = ''; renderFilters(); load(true); };
$('#moreBtn').onclick = () => load(false);
$('#filterBtn').onclick = () => $('#filters').classList.add('open');
$('#closeF').onclick = () => $('#filters').classList.remove('open');
$('#closeModal').onclick = () => $('#modal').hidden = true;
$('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') $('#modal').hidden = true; });

function buildQuery(start) {
  const p = new URLSearchParams({ appid: '730', norender: '1', currency: '6', l: 'polish', cc: 'pl', query: st.q, start, count: PAGE });
  const [col, dir] = st.sort.split('|'); p.set('sort_column', col); p.set('sort_dir', dir);
  const c = CATS[st.cat][1]; if (c.Type) p.append('category_730_Type[]', c.Type);
  // tagi stanu i jakości są "ORowane" w obrębie tej samej kategorii przez Steam
  st.wear.forEach(i => p.append('category_730_Exterior[]', 'tag_WearCategory' + i));
  if (QUALS[st.qual][1]) p.append('category_730_Quality[]', QUALS[st.qual][1]);
  st.rar.forEach(i => p.append('category_730_Rarity[]', 'tag_Rarity_' + RARS[i][1] + '_Weapon'));
  return p;
}

async function load(reset) {
  if (st.loading && !reset) return;
  const token = ++st.token; st.loading = true;
  if (reset) { st.start = 0; st.items = []; $('#grid').innerHTML = '<div class="skel"></div>'.repeat(8); setStatus('Wczytuję z rynku Steam…'); $('#moreBtn').hidden = true; }
  $('#moreBtn').disabled = true;
  try {
    const j = await steamJson('search', buildQuery(st.start));
    if (!j || j.error || !j.results) throw new Error(j.error || 'Brak danych');
    if (token !== st.token) return;
    st.demo = false; st.total = j.total_count || 0;
    st.items.push(...j.results.map(parse)); st.start += j.results.length;
  } catch (e) {
    if (token !== st.token) return;
    if (reset) { st.demo = true; st.items = demoFilter(); st.total = st.items.length; st.err = e.message; }
    else setStatus('Błąd: ' + e.message, 'err');
  }
  st.loading = false; $('#moreBtn').disabled = false; render();
}

function parse(r) {
  const d = r.asset_description || {}, h = r.hash_name || r.name;
  const wm = h.match(/\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/);
  const base = h.replace(/\s*\([^)]*\)\s*$/, '');
  const star = base.startsWith('★'), stt = /StatTrak™/.test(base), sv = /^Souvenir /.test(base);
  const clean = base.replace('★ ', '').replace('StatTrak™ ', '').replace('Souvenir ', '');
  const [weapon, ...rest] = clean.split(' | ');
  return {
    hash: h, weapon: rest.length ? weapon : '', skin: rest.length ? rest.join(' | ') : weapon,
    wear: wm ? wm[1] : null, star, st: stt, sv, price: r.sell_price / 100, priceText: r.sell_price_text, qty: r.sell_listings,
    color: d.name_color ? '#' + d.name_color : '#8a96a8', type: d.type || '',
    img: d.icon_url ? `https://community.fastly.steamstatic.com/economy/image/${d.icon_url}/360fx360f` : ''
  };
}

function render() {
  const min = parseFloat($('#minP').value), max = parseFloat($('#maxP').value);
  let items = st.items.filter(x => !(min >= 0 && x.price < min) && !(max >= 0 && x.price > max));
  if (st.demo) setStatus(`⚠ Tryb demo – nie mogę połączyć się ze Steam (${st.err || 'brak serwera'}). Pokazuję przykładowe dane. Spróbuj ponownie za chwilę (przeładuj stronę).`, 'demo');
  else setStatus(`${st.total.toLocaleString('pl-PL')} przedmiotów na rynku · wczytano ${st.items.length}`);
  $('#grid').innerHTML = items.length ? items.map(card).join('') : '<div class="empty">😕 Nic nie znalazłem. Zmień filtry albo szukaną frazę.</div>';
  $('#moreBtn').hidden = st.demo || st.start >= st.total;
}

const WEAR_POS = { 'Factory New': 3.5, 'Minimal Wear': 11, 'Field-Tested': 26, 'Well-Worn': 41.5, 'Battle-Scarred': 72 };
function card(x, i) {
  const tags = [x.star ? '<span class="tag star">★</span>' : '', x.st ? '<span class="tag st">StatTrak™</span>' : '', x.sv ? '<span class="tag sv">Souvenir</span>' : ''].join('');
  const wear = x.wear ? `<div class="wear"><div class="wearbar"><b style="left:${WEAR_POS[x.wear]}%"></b></div><div class="wearlbl"><span>${x.wear}</span><span>${WEARS.find(w => w[0] === x.wear)[1]}</span></div></div>` : '';
  return `<div class="card" style="--c:${x.color}" data-h="${esc(x.hash)}">
    <div class="img">${x.img ? `<img loading="lazy" src="${x.img}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ph',textContent:'🔫'}))">` : '<div class="ph">🔫</div>'}</div>
    <div class="weapon">${esc(x.weapon)}</div><div class="skin">${esc(x.skin)}</div>
    <div class="tags">${tags}</div>${wear}
    <div class="price"><strong>${esc(x.priceText || x.price.toFixed(2) + ' zł')}</strong><span>${x.qty} ofert</span></div></div>`;
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function setStatus(t, cls) { const s = $('#status'); s.textContent = t; s.className = 'status ' + (cls || ''); }

$('#grid').onclick = async e => {
  const c = e.target.closest('.card'); if (!c) return;
  const x = st.items.find(i => i.hash === c.dataset.h); if (!x) return;
  const url = 'https://steamcommunity.com/market/listings/730/' + encodeURIComponent(x.hash);
  $('#modalBody').innerHTML = `<div style="--c:${x.color}"><div class="big">${x.img ? `<img src="${x.img}" alt="">` : '<div class="ph">🔫</div>'}</div>
    <div class="weapon">${esc(x.weapon)} · ${esc(x.type)}</div><h2>${esc((x.star ? '★ ' : '') + (x.st ? 'StatTrak™ ' : '') + (x.sv ? 'Souvenir ' : '') + x.skin)}</h2>
    ${x.wear ? `<p class="desc">Stan: <b style="color:var(--text)">${x.wear}</b> – ${WEAR_PL[x.wear]}</p>` : ''}
    <div class="stats"><div class="stat"><small>Najniższa cena</small><b>${esc(x.priceText)}</b></div><div class="stat"><small>Mediana</small><b id="med">…</b></div><div class="stat"><small>Sprzedane / 24h</small><b id="vol">…</b></div></div>
    <a class="btn" target="_blank" rel="noopener" href="${url}">Zobacz oferty na Steam</a></div>`;
  $('#modal').hidden = false;
  if (st.demo) { $('#med').textContent = $('#vol').textContent = '–'; return; }
  try {
    const j = await steamJson('priceoverview', new URLSearchParams({ appid: '730', currency: '6', market_hash_name: x.hash }));
    $('#med').textContent = j.median_price || '–'; $('#vol').textContent = j.volume || '–';
  } catch { $('#med').textContent = $('#vol').textContent = '–'; }
};

// --- dane demo (gdy brak połączenia ze Steam) ---
const DEMO = [
  ['AK-47 | Redline (Field-Tested)', 142.5, 1203, 'eb4b4b'], ['AK-47 | Asiimov (Battle-Scarred)', 98.2, 640, 'eb4b4b'], ['AWP | Asiimov (Field-Tested)', 310, 410, 'eb4b4b'],
  ['AWP | Dragon Lore (Factory New)', 5, 3, 'eb4b4b'], ['M4A4 | Howl (Minimal Wear)', 21000, 2, 'e4ae39'], ['★ Karambit | Doppler (Factory New)', 5200, 14, 'ffd700'],
  ['★ Butterfly Knife | Fade (Factory New)', 7800, 9, 'ffd700'], ['★ Sport Gloves | Vice (Field-Tested)', 6400, 5, 'ffd700'], ['★ Specialist Gloves | Crimson Kimono (Minimal Wear)', 4100, 7, 'ffd700'],
  ['StatTrak™ USP-S | Kill Confirmed (Minimal Wear)', 264, 88, 'd32ce6'], ['Desert Eagle | Blaze (Factory New)', 2100, 21, 'eb4b4b'], ['Glock-18 | Fade (Factory New)', 3100, 17, 'd32ce6'],
  ['MP9 | Hydra (Field-Tested)', 18.4, 300, '8847ff'], ['Souvenir AWP | Lightning Strike (Factory New)', 880, 12, 'd32ce6'], ['M4A1-S | Printstream (Field-Tested)', 215, 502, 'eb4b4b'], ['P90 | Asiimov (Field-Tested)', 41, 770, '8847ff']
].map(([n, p, q, c]) => ({ hash_name: n, sell_price: Math.round(p * 100), sell_price_text: p.toFixed(2).replace('.', ',') + ' zł', sell_listings: q, asset_description: { name_color: c, type: 'Przedmiot CS2' } }));
function demoFilter() {
  let a = DEMO.map(parse);
  const c = CATS[st.cat][1].Type;
  if (c === 'CSGO_Type_Knife') a = a.filter(x => x.star && /Knife|Karambit|Bayonet|Dagger/.test(x.skin + x.weapon));
  else if (c === 'Type_Hands') a = a.filter(x => /Gloves/.test(x.weapon));
  else if (c) a = a.filter(x => !x.star);
  if (st.wear.size) a = a.filter(x => [...st.wear].some(i => WEARS[i][0] === x.wear));
  if (st.qual === 1) a = a.filter(x => x.st); if (st.qual === 2) a = a.filter(x => x.sv); if (st.qual === 3) a = a.filter(x => x.star);
  if (st.q) a = a.filter(x => x.hash.toLowerCase().includes(st.q.toLowerCase()));
  const [col, dir] = st.sort.split('|'), k = { price: 'price', name: 'hash', quantity: 'qty' }[col];
  if (k) a.sort((x, y) => (x[k] > y[k] ? 1 : -1) * (dir === 'desc' ? -1 : 1));
  return a;
}

renderFilters(); load(true);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
