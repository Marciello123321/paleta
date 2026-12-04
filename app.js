const $ = s => document.querySelector(s);
const CATS = [['Wszystko', null], ['🔪 Noże', 'knife'], ['🧤 Rękawiczki', 'gloves'], ['Karabiny', 'rifle'], ['Pistolety', 'pistol'], ['SMG', 'smg'], ['Strzelby', 'shotgun'], ['Ciężkie', 'mg'], ['Naklejki', 'sticker'], ['Skrzynki', 'case'], ['Agenci', 'agent'], ['♥ Ulubione', 'fav']];
const WEARS = [['Factory New', 'FN', '#4ade80', 'Prosto z fabryki'], ['Minimal Wear', 'MW', '#a3e635', 'Lekko znoszone'], ['Field-Tested', 'FT', '#facc15', 'Po terenie'], ['Well-Worn', 'WW', '#fb923c', 'Znoszone'], ['Battle-Scarred', 'BS', '#ef4444', 'Zniszczone']];
const WEAR_POS = [3.5, 11, 26, 41.5, 72];
const QUALS = ['Wszystkie', 'StatTrak™', 'Souvenir', '★ Noże i rękawice'];
const RARS = [['Consumer', '#b0c3d9'], ['Industrial', '#5e98d9'], ['Mil-Spec', '#4b69ff'], ['Restricted', '#8847ff'], ['Classified', '#d32ce6'], ['Covert', '#eb4b4b'], ['Contraband', '#e4ae39']];
const PAGE = 60;

const FAV = new Set(JSON.parse(localStorage.fav || '[]'));
const st = { all: [], cat: 0, wear: new Set(), qual: 0, rar: new Set(), q: '', sort: 'pop', shown: PAGE, list: [], updated: null, source: '' };

function parse(r) {
  const h = r.h, wm = h.match(/\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/);
  const base = h.replace(/\s*\([^)]*\)\s*$/, '');
  const clean = base.replace('★ ', '').replace('StatTrak™ ', '').replace('Souvenir ', '');
  const [w, ...rest] = clean.split(' | ');
  const col = (r.c || '').toLowerCase();
  return {
    h, base: base.replace('StatTrak™ ', '').replace('Souvenir ', ''), weapon: rest.length ? w : '', skin: rest.length ? rest.join(' | ') : w,
    wear: wm ? WEARS.findIndex(x => x[0] === wm[1]) : -1, star: base.startsWith('★'), stt: base.includes('StatTrak™'), sv: base.startsWith('Souvenir '),
    p: r.p, m: r.m, q: r.q, k: r.k, rank: r.r, color: r.c || '#8a96a8', rar: RARS.findIndex(x => x[1] === col),
    img: r.u || (r.i ? `https://community.fastly.steamstatic.com/economy/image/${r.i}/360fx360f` : ''), search: h.toLowerCase()
  };
}

const money = p => p == null ? '—' : p.toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' zł';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  return m < 2 ? 'przed chwilą' : m < 60 ? m + ' min temu' : m < 1440 ? Math.round(m / 60) + ' godz. temu' : Math.round(m / 1440) + ' dni temu';
}

function chips(el, list, on, label) { el.innerHTML = list.map((x, i) => `<button class="chip ${on(i) ? 'on' : ''}" data-i="${i}">${label(x)}</button>`).join(''); }
function renderFilters() {
  $('#cats').innerHTML = CATS.map((c, i) => `<button class="${i === st.cat ? 'on' : ''}" data-i="${i}">${c[0]}</button>`).join('');
  chips($('#wearChips'), WEARS, i => st.wear.has(i), w => `<i style="background:${w[2]}"></i>${w[1]} · ${w[3]}`);
  chips($('#qualChips'), QUALS, i => st.qual === i, q => q);
  chips($('#rarChips'), RARS, i => st.rar.has(i), r => `<i style="background:${r[1]}"></i>${r[0]}`);
}
const toggle = (set, i) => set.has(i) ? set.delete(i) : set.add(i);
const bind = (sel, fn) => $(sel).onclick = e => { const b = e.target.closest('button'); if (b) { fn(+b.dataset.i); renderFilters(); apply(); } };
bind('#cats', i => st.cat = i); bind('#wearChips', i => toggle(st.wear, i)); bind('#qualChips', i => st.qual = i); bind('#rarChips', i => toggle(st.rar, i));
$('#searchForm').onsubmit = e => { e.preventDefault(); $('#q').blur(); };
$('#q').oninput = e => { st.q = e.target.value.trim().toLowerCase(); apply(); };
$('#sort').onchange = e => { st.sort = e.target.value; apply(); };
$('#minP').oninput = $('#maxP').oninput = () => apply();
$('#reset').onclick = () => { Object.assign(st, { cat: 0, wear: new Set(), qual: 0, rar: new Set(), q: '' }); $('#q').value = $('#minP').value = $('#maxP').value = ''; renderFilters(); apply(); };
$('#moreBtn').onclick = () => { st.shown += PAGE; draw(); };
$('#filterBtn').onclick = () => $('#filters').classList.add('open');
$('#closeF').onclick = () => $('#filters').classList.remove('open');
$('#closeModal').onclick = () => $('#modal').hidden = true;
$('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#viewer').hidden) closeViewer(); else $('#modal').hidden = true; } if ((e.key === 'f' || e.key === 'F') && !$('#viewer').hidden) inspect(); });

const rk = x => (x.k === 'knife' || x.k === 'gloves') ? 6 : x.rar;
function apply() {
  if (!st.all.length) return;
  const cat = CATS[st.cat][1], min = parseFloat($('#minP').value), max = parseFloat($('#maxP').value), words = st.q.split(/\s+/).filter(Boolean);
  let a = st.all.filter(x =>
    (!cat || (cat === 'fav' ? FAV.has(x.h) : x.k === cat)) && (!st.wear.size || st.wear.has(x.wear)) &&
    (st.qual === 0 || (st.qual === 1 && x.stt) || (st.qual === 2 && x.sv) || (st.qual === 3 && x.star)) &&
    (!st.rar.size || st.rar.has(x.rar)) && !(min >= 0 && !(x.p >= min)) && !(max >= 0 && !(x.p <= max)) && words.every(w => x.search.includes(w)));
  const cmp = { pop: (x, y) => ((y.q >= 3) - (x.q >= 3)) || rk(y) - rk(x) || y.p - x.p, asc: (x, y) => (x.p ?? 1e9) - (y.p ?? 1e9), desc: (x, y) => (y.p ?? -1) - (x.p ?? -1), name: (x, y) => x.h.localeCompare(y.h), qty: (x, y) => y.q - x.q }[st.sort];
  st.list = a.sort(cmp); st.shown = PAGE; document.body.style.setProperty('--amb', AMB[cat] || '#ff8a2b'); draw();
}

function draw() {
  const n = st.list.length;
  $('#status').className = 'status';
  const priced = st.all.filter(x => x.p != null);
  $('#heroStats').innerHTML = `<div><b>${st.all.length.toLocaleString('pl-PL')}</b><span>skinów</span></div><div><b>${priced.length.toLocaleString('pl-PL')}</b><span>z ceną</span></div><div><b>${st.updated ? ago(st.updated) : '—'}</b><span>aktualizacja</span></div>`;
  $('#status').innerHTML = `<b>${n.toLocaleString('pl-PL')}</b> skinów` + (st.updated ? ` · ceny rynkowe: <b>${st.source === 'steam' ? 'Steam' : 'Skinport'}</b>` : st.live ? ' · ceny na żywo (Skinport)' : ' · ceny w przygotowaniu');
  $('#grid').innerHTML = n ? st.list.slice(0, st.shown).map((x, n) => card(x, n)).join('') : '<div class="empty">😕 Nic nie znalazłem.<br>Zmień filtry albo szukaną frazę.</div>';
  $('#moreBtn').hidden = st.shown >= n;
}

const AMB = { knife: '#ffd24a', gloves: '#c084fc', rifle: '#ef4444', pistol: '#3b82f6', smg: '#34d399', shotgun: '#fb923c', mg: '#94a3b8', sticker: '#f472b6', case: '#38bdf8', agent: '#2dd4bf', fav: '#ff4d6d' };
const theme = x => { const f = famOf(x); const fam = f && FAMS.find(z => z[0] === f); return fam ? fam[2] : (x.color || '#8794a8'); };
const tier = x => (x.k === 'knife' || x.k === 'gloves') ? 'legend' : x.rar >= 5 ? 'epic' : x.rar === 4 ? 'rare' : 'base';
const fx = t => t === 'legend' ? '<div class="rays"></div><i class="sp s1"></i><i class="sp s2"></i><i class="sp s3"></i><i class="sp s4"></i>' : t === 'epic' ? '<div class="rays soft"></div><i class="sp s1"></i><i class="sp s3"></i>' : '';
function card(x, n) {
  const tags = (x.star ? '<span class="tag star">★</span>' : '') + (x.stt ? '<span class="tag st">StatTrak™</span>' : '') + (x.sv ? '<span class="tag sv">Souvenir</span>' : '');
  const wear = x.wear >= 0 ? `<div class="wear"><div class="wearbar"><b style="left:${WEAR_POS[x.wear]}%"></b></div><div class="wearlbl"><span>${WEARS[x.wear][3]}</span><span>${WEARS[x.wear][1]}</span></div></div>` : '';
  const rar = x.rar >= 0 ? `<span class="rar" style="color:${x.color}">${RARS[x.rar][0]}</span>` : '';
  const wb = x.wear >= 0 ? `<span class="wb" style="--w:${WEARS[x.wear][2]}">${WEARS[x.wear][1]}</span>` : '';
  const T = tier(x);
  return `<div class="card t-${T}" style="--c:${x.color};--t:${theme(x)};--d:${Math.min(n % PAGE, 20) * 25}ms;--b:${(n * 37) % 100}" data-h="${esc(x.h)}">
    <div class="top2">${rar}${wb}</div><button class="heart ${FAV.has(x.h) ? 'on' : ''}" data-fav="${esc(x.h)}" aria-label="Ulubione">${FAV.has(x.h) ? '♥' : '♡'}</button>
    <div class="img">${fx(T)}${img(x)}</div>
    <div class="weapon">${esc(x.weapon || (CATS.find(c => c[1] === x.k) || [''])[0].replace(/^\S+ /, ''))}</div><div class="skin">${esc(x.skin)}</div>
    <div class="tags">${tags}</div>${wear}
    <div class="price">${x.p == null ? '<strong class="na">sprawdź cenę</strong>' : `<strong>${x.est ? '<i class="est">≈</i>' : ''}${money(x.p).replace(' zł', '')}<small> zł</small></strong>`}<span>${x.q ? x.q.toLocaleString('pl-PL') + ' ofert' : ''}</span></div></div>`;
}
const img = x => x.img ? `<img loading="lazy" src="${x.img}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ph',textContent:'🔫'}))">` : '<div class="ph">🔫</div>';

$('#grid').onclick = e => {
  const f = e.target.closest('.heart');
  if (f) { const h = f.dataset.fav; FAV.has(h) ? FAV.delete(h) : FAV.add(h); localStorage.fav = JSON.stringify([...FAV]); f.classList.toggle('on', FAV.has(h)); f.textContent = FAV.has(h) ? '♥' : '♡'; if (CATS[st.cat][1] === 'fav') apply(); return; }
  const c = e.target.closest('.card'); if (c) showModal(c.dataset.h);
};
$('#modalBody').onclick = e => { const v = e.target.closest('.var'); if (v) showModal(v.dataset.h); };
function showModal(h) {
  const x = st.all.find(i => i.h === h); if (!x) return;
  const same = st.all.filter(i => i.base === x.base && i.stt === x.stt && i.sv === x.sv && i.wear >= 0).sort((a, b) => a.wear - b.wear);
  const url = 'https://steamcommunity.com/market/listings/730/' + encodeURIComponent(x.h);
  const variants = same.length > 1 ? `<h3 class="vh">Wszystkie stany tego skina</h3><div class="vars">${same.map(v => `<button class="var ${v.h === x.h ? 'cur' : ''}" data-h="${esc(v.h)}"><i style="background:${WEARS[v.wear][2]}"></i><span>${WEARS[v.wear][0]}</span><b>${money(v.p)}</b></button>`).join('')}</div>` : '';
  const T = tier(x);
  $('#modalBody').innerHTML = `<div class="t-${T}" style="--c:${theme(x)};--t:${theme(x)}"><div class="big">${fx(T)}${img(x)}</div>
    <div class="weapon">${esc(x.weapon)}</div><h2>${esc((x.star ? '★ ' : '') + (x.stt ? 'StatTrak™ ' : '') + (x.sv ? 'Souvenir ' : '') + x.skin)}</h2>
    ${x.wear >= 0 ? `<p class="desc">Stan: <b style="color:var(--text)">${WEARS[x.wear][0]}</b> – ${WEARS[x.wear][3]}</p>` : ''}
    <div class="stats"><div class="stat"><small>${x.est ? 'Szacowana cena' : 'Cena rynkowa'}</small><b>${x.est ? '≈ ' : ''}${money(x.p)}</b></div><div class="stat"><small>Najtańsza oferta</small><b>${x.est ? '—' : x.m ? money(x.m) : '—'}</b></div><div class="stat"><small>Ofert</small><b>${x.q.toLocaleString('pl-PL')}</b></div></div>
    ${x.k === 'knife' || x.k === 'gloves' ? `<button class="btn anim" id="animBtn">▶ Zobacz animację</button>` : ''}
    ${variants}<a class="btn" target="_blank" rel="noopener" href="${url}">Kup / zobacz na Steam</a></div>`;
  $('#modal').hidden = false;
  const ab = $('#animBtn'); if (ab) ab.onclick = () => openViewer(x);
}

// --- podgląd 3D: zdjęcie "wyciągnięte" w grubość warstwami + animacja inspect jak po wciśnięciu F w grze ---
let raf = 0, V = null;
// czas(s), obrót X, obrót Y, obrót Z, przesunięcie Y, skala – własne ruchy w stylu inspectu z gry, osobno dla rodzaju noża
const ANIMS = {
  toss: [[0, 0, 20, -8, 0, 1], [.5, -20, 50, -14, -8, 1.04], [1.1, -120, 110, -10, -45, 1.1], [1.7, -300, 200, -6, -70, 1.12], [2.3, -470, 300, 0, -50, 1.1], [2.9, -690, 380, -8, -12, 1.05], [3.5, -720, 380, -8, 0, 1]],
  karambit: [[0, 0, 20, -8, 0, 1], [.5, 0, 45, -25, 0, 1.05], [1.2, 10, 120, -200, -10, 1.1], [1.9, -10, 200, -430, -14, 1.1], [2.6, 10, 300, -580, -6, 1.08], [3.3, 0, 380, -728, 0, 1.02]],
  butterfly: [[0, 0, 20, -8, 0, 1], [.4, 0, 20, -75, -6, 1.05], [.85, 0, 200, -10, -10, 1.08], [1.3, -30, 380, -95, -6, 1.1], [1.8, 20, 560, 0, -10, 1.08], [2.35, 0, 740, -70, -4, 1.06], [2.9, 0, 740, -8, 0, 1]],
  show: [[0, 0, 20, -8, 0, 1], [.5, -22, 55, -16, -14, 1.06], [1.3, 18, 190, 12, -6, 1.08], [2.2, -12, 320, -26, -12, 1.05], [3.1, 34, 430, 8, -4, 1.1], [3.9, 6, 500, -14, -8, 1.04], [4.6, 0, 380, -8, 0, 1]]
};
const animFor = x => x.k === 'gloves' ? ['show', 'Prezentacja'] : /Karambit|Kerambit/.test(x.weapon) ? ['karambit', 'Karambit – kręcenie na palcu'] : /Butterfly|Shadow Daggers|Navaja|Stiletto/.test(x.weapon) ? ['butterfly', 'Wymach i flip'] : ['toss', 'Podrzut i złapanie'];
const cr = (p0, p1, p2, p3, t) => .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
function pose(t, K) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const g = n => K[Math.min(K.length - 1, Math.max(0, n))], u = Math.min(1, Math.max(0, (t - K[i][0]) / (K[i + 1][0] - K[i][0])));
  return [1, 2, 3, 4, 5].map(n => cr(g(i - 1)[n], g(i)[n], g(i + 1)[n], g(i + 2)[n], u));
}
// filmy z inspectem z gry (YouTube, odtwarzane w aplikacji) – jeden na rodzaj noża
const VIDS = [['M9 Bayonet', 'txRO7iZvAo4'], ['Bayonet', 'B-ovUVE46UY'], ['Karambit', 'SUuACZlskd0'], ['Butterfly', 'fLWv2BRRwH0'], ['Flip', 'MYZ2LZlo5SY'], ['Falchion', 'oiySebedaTE'],
  ['Gut', 'OoTx1leFh8g'], ['Huntsman', '69nCtIkeEmo'], ['Bowie', '61mnFoklyew'], ['Shadow Daggers', 'xbi05Hyjjfk'], ['Talon', 'ZXI1n2j-5gY'], ['Ursus', 'CdODRjJHrg0'],
  ['Stiletto', 'RPmkVSZsuYU'], ['Navaja', 'sKipE2ijtGw'], ['Skeleton', 'pKsloFkJzPA'], ['Classic', '60hUqvGiWns'], ['Paracord', '8M9hsJr6c7w'], ['Survival', 'BlGtfRGuaHA'],
  ['Nomad', 'PP5bFcmWt_s'], ['Kukri', '5J2JCSyqbbc']];
const WIDE = new Set(['B-ovUVE46UY', 'SUuACZlskd0', 'fLWv2BRRwH0', 'oiySebedaTE', 'pKsloFkJzPA', '5J2JCSyqbbc']);
const vidFor = x => x.k === 'knife' ? (VIDS.find(v => (x.weapon || x.skin).includes(v[0])) || [])[1] : null;
function vmode(m) {
  const v = $('#viewer'); v.dataset.mode = m;
  document.querySelectorAll('.vtabs button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  const id = v.dataset.vid;
  $('#vvideo').innerHTML = m === 'video' && id ? `<iframe class="${WIDE.has(id) ? 'wide' : 'tall'}" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>` : '';
  if (m === '3d') inspect();
}
document.querySelector('.vtabs').onclick = e => { const b = e.target.closest('button'); if (b) vmode(b.dataset.m); };
function openViewer(x) {
  const v = $('#viewer'); v.hidden = false; v.style.setProperty('--c', x.color);
  $('#vname').textContent = (x.star ? '★ ' : '') + (x.weapon ? x.weapon + ' | ' : '') + x.skin;
  $('#vsub').textContent = x.wear >= 0 ? WEARS[x.wear][0] + ' · ' + money(x.p) : money(x.p);
  $('#vyt').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent('CS2 ' + x.base + ' inspect');
  const src = x.img.replace('360fx360f', '720fx720f'), L = 18;
  $('#vobj').innerHTML = Array.from({ length: L }, (_, n) => { const z = (n - (L - 1) / 2) * 0.8, edge = n === 0 || n === L - 1;
    return `<img src="${src}" alt="" draggable="false" style="transform:translateZ(${z}px);filter:brightness(${edge ? 1 : .32})">`; }).join('');
  const [an, label] = animFor(x); $('#vsub').textContent += ' · ' + label;
  const vid = vidFor(x); $('#viewer').dataset.vid = vid || ''; if (vid) $('#vyt').href = 'https://www.youtube.com/watch?v=' + vid; $('#viewer').classList.toggle('hasvid', !!vid);
  V = { keys: ANIMS[an], t: 0, play: true, ox: 0, oy: 0, drag: false, lx: 0, ly: 0, idle: 0 };
  cancelAnimationFrame(raf); let last = performance.now();
  const tick = now => {
    const dt = (now - last) / 1000; last = now; V.idle += dt;
    let p = [0, 20, -8, 0, 1];
    if (V.play) { V.t += dt; p = pose(V.t, V.keys); if (V.t >= V.keys[V.keys.length - 1][0]) { V.play = false; V.idle = 0; } }
    else { const w = V.idle; p = [Math.sin(w * .9) * 5, 20 + Math.sin(w * .6) * 14, -8 + Math.sin(w * .7) * 3, Math.sin(w * 1.1) * 4, 1]; }
    $('#vobj').style.transform = `translateY(${p[3]}px) scale(${p[4]}) rotateX(${p[0] + V.ox}deg) rotateY(${p[1] + V.oy}deg) rotateZ(${p[2]}deg)`;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick); vmode(vid ? 'video' : '3d');
  const st0 = $('#vstage');
  st0.onpointerdown = e => { V.drag = true; V.play = false; V.lx = e.clientX; V.ly = e.clientY; st0.setPointerCapture(e.pointerId); };
  st0.onpointermove = e => { if (V.drag) { V.oy += (e.clientX - V.lx) * .7; V.ox = Math.max(-60, Math.min(60, V.ox - (e.clientY - V.ly) * .4)); V.lx = e.clientX; V.ly = e.clientY; } };
  st0.onpointerup = st0.onpointercancel = () => { V.drag = false; };
}
function inspect() { if (V) { V.t = 0; V.play = true; V.ox = 0; V.oy = 0; } }
$('#vinspect').onclick = inspect;
function closeViewer() { cancelAnimationFrame(raf); V = null; $('#vvideo').innerHTML = ''; $('#viewer').hidden = true; }
$('#vclose').onclick = closeViewer;
// Zanim zbiorą się ceny ze Steam: od razu pokazujemy katalog skinów, a ceny próbujemy dociągnąć na żywo ze Skinport
async function loadCatalog() {
  const r = await fetch('data/catalog.json'); if (!r.ok) throw 0;
  st.all = (await r.json()).map(parse); apply();
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 20000);
    const sp = await (await fetch('https://api.skinport.com/v1/items?app_id=730&currency=PLN', { signal: ctl.signal })).json();
    const m = new Map(st.all.map(x => [x.h, x]));
    for (const s of sp) { const x = m.get(s.market_hash_name); if (x && s.min_price) { x.p = s.min_price; x.q = s.quantity || 0; } }
    st.live = true; st.all.sort((a, b) => ((b.p != null) - (a.p != null)) || (b.q - a.q) || a.rank - b.rank); st.all.forEach((x, i) => x.rank = i); apply();
  } catch (e) { }
}


// ================= COMBO: dopasowane kolorystycznie nóż + rękawiczki (+ karabin) w Twoim budżecie =================
const FAMS = [['green', 'Zielone', '#34d399'], ['yellow', 'Żółte / złote', '#facc15'], ['red', 'Czerwone', '#ef4444'], ['orange', 'Pomarańczowe', '#fb923c'], ['blue', 'Niebieskie', '#3b82f6'], ['purple', 'Fioletowe / różowe', '#c084fc'], ['black', 'Czarne', '#475569'], ['gray', 'Srebrne / szare', '#cbd5e1']];
const FAM_RULES = [ // kolejność ma znaczenie: pierwszy pasujący wygrywa
  ['green', /emerald|gamma|forest|jungle|king snake|racing green|hedge maze|spearmint|constrictor|jade|mangrove|boreal|bamboo|green|viper|lagoon|turtle|toxic|poison|serpent|moss|fern|slime|acid/],
  ['yellow', /gold|tiger tooth|yellow|bronze|sulfur|brass|banana|lightning|omega|desert|sand|marigold|honey/],
  ['red', /crimson|slaughter|ruby|blood|red|ember|fire|scarlet|rose|cardinal|hyper beast|case ?hard.*red|burn|inferno|heat/],
  ['orange', /fade|marble|orange|badlands|rust|copper|autumn|sunset|amber|ivory.*orange|safari|tangerine|burnt|blaze|jaguar/],
  ['blue', /blue|cobalt|sapphire|ocean|water|case hardened|bright water|overtake|needle|cool mint|lapis|azure|abyss|frost|ice|aqua|cyan|sea|storm|sky/],
  ['purple', /doppler|ultraviolet|vice|pandora|superconductor|purple|violet|amethyst|neon|pink|lavender|candy|fuchsia|plasma|orchid|nebula|galaxy|crystal|amphibious/],
  ['black', /black|night|charred|scorched|unhinged|midnight|shadow|obsidian|onyx|carbon|dark|stained|blackout|eclipse|phantom|ghost|void|reaper|noir|coal/],
  ['gray', /silver|steel|damascus|urban|lunar|gray|grey|white|slate|platinum|chrome|pearl|snow|polar|arctic|titanium|forged|bare|ghost|metal|zinc|nickel|iron/]
];
function famOf(x) { if (x._fam === undefined) { const s = (x.skin || '').toLowerCase(); x._fam = (FAM_RULES.find(r => r[1].test(s)) || [null])[0]; } return x._fam; }
const cmb = { fam: 'green', budget: 5000, rifle: false, view: 'skins' };

function buildCombos() {
  const ok = x => x.p > 0 && !x.stt && !x.sv && x.wear >= 0, f = cmb.fam;
  const pool = k => st.all.filter(x => ok(x) && x.k === k && famOf(x) === f);
  const K = pool('knife'), G = pool('gloves'), R = cmb.rifle ? pool('rifle').filter(x => x.weapon !== '') : [];
  const out = [], budget = cmb.budget;
  for (const k of K) for (const g of G) { const tot = k.p + g.p; if (tot <= budget) out.push({ items: [k, g], tot }); }
  out.sort((a, b) => b.tot - a.tot);
  // różnorodność: nóż i rękawice max 2 razy
  const used = new Map(), pick = [];
  for (const c of out) {
    if (pick.length >= 30) break;
    if (c.items.some(i => (used.get(i.h) || 0) >= 2)) continue;
    c.items.forEach(i => used.set(i.h, (used.get(i.h) || 0) + 1));
    if (R.length) { const left = budget - c.tot, r = R.filter(r => r.p <= left).sort((a, b) => b.p - a.p)[0]; if (r) { c.items.push(r); c.tot += r.p; } }
    pick.push(c);
  }
  return { pick, nK: K.length, nG: G.length };
}

function renderCombo() {
  const f = FAMS.find(x => x[0] === cmb.fam);
  $('#comboChips').innerHTML = FAMS.map(x => `<button class="chip ${x[0] === cmb.fam ? 'on' : ''}" data-f="${x[0]}"><i style="background:${x[2]}"></i>${x[1]}</button>`).join('');
  $('#budgetVal').textContent = Math.round(cmb.budget).toLocaleString('pl-PL') + ' zł';
  $('#rifleChk').classList.toggle('on', cmb.rifle);
  if (!st.all.some(x => x.p != null)) { $('#comboList').innerHTML = '<div class="empty">Ceny jeszcze się wczytują – wróć za chwilę.</div>'; return; }
  const { pick, nK, nG } = buildCombos();
  $('#comboInfo').innerHTML = pick.length ? `Znalazłem <b>${pick.length}</b> zestawów w kolorze <b style="color:${f[2]}">${f[1].toLowerCase()}</b> do <b>${money(cmb.budget)}</b>` : '';
  $('#comboList').innerHTML = pick.length ? pick.map(c => `<div class="combo" style="--f:${f[2]}">
    <div class="ctiles">${c.items.map(i => `<div class="ctile" data-h="${esc(i.h)}" style="--c:${i.color}"><div class="cimg">${img(i)}</div><div class="cn">${esc(i.weapon)}</div><div class="cs">${esc(i.skin)}</div><div class="cp">${i.wear >= 0 ? `<span class="wb" style="--w:${WEARS[i.wear][2]}">${WEARS[i.wear][1]}</span>` : ''}<b>${money(i.p)}</b></div></div>`).join('<div class="cplus">+</div>')}</div>
    <div class="ctot"><span>Razem</span><b>${money(c.tot)}</b></div></div>`).join('')
    : `<div class="empty">😕 Nie ma zestawu w tym kolorze za ${money(cmb.budget)}.<br>Zwiększ budżet albo wybierz inny kolor.<br><small>Znalezione w kolorze: ${nK} noży, ${nG} par rękawiczek.</small></div>`;
}
$('#comboChips').onclick = e => { const b = e.target.closest('button'); if (b) { cmb.fam = b.dataset.f; renderCombo(); } };
$('#budget').oninput = e => { cmb.budget = Math.round(200 * Math.pow(250, +e.target.value / 1000) / 50) * 50; $('#budgetNum').value = ''; renderComboSoon(); };
let cto = 0; const renderComboSoon = () => { $('#budgetVal').textContent = Math.round(cmb.budget).toLocaleString('pl-PL') + ' zł'; clearTimeout(cto); cto = setTimeout(renderCombo, 120); };
$('#budgetNum').oninput = e => { const v = +e.target.value; if (v >= 50) { cmb.budget = v; renderComboSoon(); } };
$('#rifleChk').onclick = () => { cmb.rifle = !cmb.rifle; renderCombo(); };
$('#comboList').onclick = e => { const t = e.target.closest('.ctile'); if (t) showModal(t.dataset.h); };
function setView(v) {
  cmb.view = v; document.body.dataset.view = v;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'combo') renderCombo();
}
document.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { setView(b.dataset.v); scrollTo({ top: 0 }); } };


// Poprawka absurdalnych cen: pojedyncze oferty potrafią mieć kosmiczną cenę. Porównujemy z tym samym skinem bez StatTrak/Souvenir
// i z innymi stanami tego samego skina; gdy cena odstaje wielokrotnie, pokazujemy szacunek (≈).
function fixPrices(all) {
  const key = x => x.base + '|' + x.wear, plain = new Map(), byVariant = new Map();
  for (const x of all) if (x.p) {
    if (!x.stt && !x.sv && x.wear >= 0) plain.set(key(x), x);
    if (x.wear >= 0) { const v = (x.stt ? 'S' : x.sv ? 'V' : 'N') + x.base; (byVariant.get(v) || byVariant.set(v, []).get(v)).push(x); }
  }
  for (const x of all) {
    if (!x.p || x.wear < 0) continue;
    const b = plain.get(key(x));
    if ((x.stt || x.sv) && b && x.p > b.p * 4) { x.p = Math.round(b.p * (x.stt ? 1.8 : 2.5) * 100) / 100; x.est = 1; continue; }
    if (x.q < 3) {
      const sib = (byVariant.get((x.stt ? 'S' : x.sv ? 'V' : 'N') + x.base) || []).filter(o => o !== x && o.q >= 3 && !o.est);
      if (sib.length) { const mx = Math.max(...sib.map(o => o.p)); if (x.p > mx * 6) { x.p = Math.round(mx * 1.6 * 100) / 100; x.est = 1; } }
    }
  }
}

async function init() {
  renderFilters();
  $('#grid').innerHTML = '<div class="skel"></div>'.repeat(8);
  try {
    const r = await fetch('data/items.json?' + Math.floor(Date.now() / 600000));
    if (!r.ok) throw 0;
    const j = await r.json();
    if (!j.items || !j.items.length) throw new Error('empty');
    st.all = j.items.map(parse); fixPrices(st.all); st.updated = j.updated; st.source = j.source;
    apply(); if (cmb.view === 'combo') renderCombo();
  } catch (e) {
    try { await loadCatalog(); return; } catch (e2) { }
    $('#grid').innerHTML = `<div class="empty"><div class="spin"></div><h3>Pierwsze pobieranie cen ze Steam trwa…</h3>
      Serwer właśnie zbiera ceny. Zwykle zajmuje to kilkanaście minut.<br>Poczekaj i odśwież stronę.<br><button class="retry" onclick="location.reload()">Odśwież</button></div>`;
    $('#status').textContent = '';
  }
}
init();
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; }); }

// lekkie przechylanie kart za kursorem (komputer)
$('#grid').addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const c = e.target.closest('.card'); if (!c) return; const r = c.getBoundingClientRect();
  c.style.setProperty('--rx', ((e.clientY - r.top) / r.height - .5) * -9 + 'deg'); c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 9 + 'deg');
  c.style.setProperty('--mx', (e.clientX - r.left) / r.width * 100 + '%'); c.style.setProperty('--my', (e.clientY - r.top) / r.height * 100 + '%');
});
$('#grid').addEventListener('pointerleave', () => document.querySelectorAll('.card').forEach(c => { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); }), true);

const setHH = () => document.documentElement.style.setProperty('--hh', $('.top').offsetHeight + 'px'); setHH(); addEventListener('resize', setHH);
