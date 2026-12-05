// Zbiera ceny skinów CS2 do data/items.json. Uruchamia to GitHub Actions co kilka godzin.
//   node scripts/fetch-data.mjs quick   -> szybko: ceny ze Skinport + zdjęcia/rzadkość z bazy ByMykel/CSGO-API (kilka sekund)
//   node scripts/fetch-data.mjs steam   -> dokłada ceny z rynku Steam (wolne, Steam bywa ograniczający) i nadpisuje nimi pierwsze
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
const MODE = process.argv[2] || 'quick';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const DB = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/';
const CDN = 'https://community.akamai.steamstatic.com/economy/image/';
const T0 = Date.now(), DEADLINE = 14 * 60 * 1000;

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en', 'Accept-Encoding': 'gzip, deflate, br' } });
      if (r.status === 429) { console.log('429 (za dużo zapytań), czekam'); await sleep(20000 * (i + 1)); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { console.log('błąd', e.message, url.slice(0, 80)); await sleep(3000 * (i + 1)); }
  }
  return null;
}

const iconOf = url => (url || '').startsWith(CDN) ? { i: url.slice(CDN.length) } : url ? { u: url } : {};
const SHOTGUN = /^(Nova|XM1014|Sawed-Off|MAG-7)$/;

async function quick() {
  const [sp, skins, stickers, crates, agents, ...extra] = await Promise.all([
    getJson('https://api.skinport.com/v1/items?app_id=730&currency=PLN&tradable=0'),
    getJson(DB + 'skins_not_grouped.json'), getJson(DB + 'stickers.json'), getJson(DB + 'crates.json'), getJson(DB + 'agents.json'),
    ...['patches', 'graffiti', 'music_kits', 'keychains', 'keys', 'collectibles', 'tools'].map(f => getJson(DB + f + '.json'))
  ]);
  if (!sp) return [];
  const meta = new Map();
  for (const s of skins || []) {
    const cat = s.category?.name || '', w = s.weapon?.name || '';
    const k = { Knives: 'knife', Gloves: 'gloves', Rifles: 'rifle', Pistols: 'pistol', SMGs: 'smg' }[cat] || (cat === 'Heavy' ? (SHOTGUN.test(w) ? 'shotgun' : 'mg') : null);
    if (k) meta.set(s.market_hash_name || s.name, { k, c: s.rarity?.color || '', t: s.rarity?.name || '', img: s.image });
  }
  for (const s of stickers || []) meta.set(s.market_hash_name && s.market_hash_name !== 'None' ? s.market_hash_name : s.name, { k: 'sticker', c: s.rarity?.color || '', t: s.rarity?.name || '', img: s.image });
  for (const s of crates || []) if (['Case', 'Souvenir'].includes(s.type)) meta.set(s.market_hash_name || s.name, { k: 'case', c: s.rarity?.color || '', t: 'Container', img: s.image });
  for (const s of agents || []) meta.set(s.market_hash_name || s.name, { k: 'agent', c: s.rarity?.color || '', t: s.rarity?.name || '', img: s.image });
  // reszta: naszywki, graffiti, music kity, breloki, klucze, kapsuły, narzędzia itd.
  const other = (s, t) => { const h = s.market_hash_name && s.market_hash_name !== 'None' ? s.market_hash_name : s.name; if (h && !meta.has(h)) meta.set(h, { k: 'other', c: s.rarity?.color || '', t: t || s.rarity?.name || '', img: s.image }); };
  for (const list of extra) for (const s of list || []) other(s);
  for (const s of crates || []) other(s, s.type || 'Container');
  const out = [];
  for (const x of sp.sort((a, b) => (b.quantity || 0) - (a.quantity || 0))) {
    const m = meta.get(x.market_hash_name) || { k: 'other', c: '', t: '' };
    // cena rynkowa (szacunek Skinport, bliski cenom ze Steam); najtańsza oferta bywa absurdalna przy pojedynczych sztukach
    const price = x.suggested_price || x.median_price || x.min_price || null;
    if (!m || !price) continue;
    out.push({ h: x.market_hash_name, p: price, m: x.min_price || null, q: x.quantity || 0, ...(x.version ? { v: x.version } : {}), ...iconOf(m.img), c: m.c, t: m.t, k: m.k, r: out.length });
  }
  console.log('Skinport:', sp.length, '-> z danymi:', out.length);
  return out;
}

async function steam() {
  const CATS = { knife: ['CSGO_Type_Knife', 800], gloves: ['Type_Hands', 400], rifle: ['CSGO_Type_Rifle', 800], pistol: ['CSGO_Type_Pistol', 600], smg: ['CSGO_Type_SMG', 400], shotgun: ['CSGO_Type_Shotgun', 200], mg: ['CSGO_Type_Machinegun', 100], sticker: ['CSGO_Tool_Sticker', 500], case: ['CSGO_Type_WeaponCase', 200], agent: ['Type_CustomPlayer', 100] };
  const got = new Map();
  for (const [k, [tag, cap]] of Object.entries(CATS)) {
    let start = 0, total = Infinity, fails = 0;
    while (start < Math.min(total, cap) && Date.now() - T0 < DEADLINE) {
      const p = new URLSearchParams({ appid: '730', norender: '1', count: '100', start: String(start), currency: '6', l: 'english', cc: 'pl', sort_column: 'popular', sort_dir: 'desc', query: '' });
      p.append('category_730_Type[]', tag);
      const j = await getJson('https://steamcommunity.com/market/search/render/?' + p, 2);
      if (!j || !j.results) { if (++fails >= 2) break; continue; }
      total = j.total_count || 0;
      for (const r of j.results) {
        const d = r.asset_description || {};
        got.set(r.hash_name, { price: r.sell_price / 100, pln: /zł/.test(r.sell_price_text || ''), q: r.sell_listings, i: d.icon_url || '', c: d.name_color ? '#' + d.name_color : '', t: d.type || '', k });
      }
      start += j.results.length; if (!j.results.length) break;
      await sleep(3500);
    }
    console.log(k, 'razem', got.size);
  }
  return got;
}

mkdirSync('data', { recursive: true });
if (MODE === 'quick') {
  const items = await quick();
  if (items.length < 300) { console.error('Za mało danych - nic nie zapisuję'); process.exit(1); }
  writeFileSync('data/items.json', JSON.stringify({ updated: new Date().toISOString(), source: 'skinport', items }));
  console.log('Zapisano', items.length);
} else {
  const base = existsSync('data/items.json') ? JSON.parse(readFileSync('data/items.json', 'utf8')) : { items: [] };
  const got = await steam();
  if (got.size < 150) { console.error('Steam odmówił lub dał za mało danych (' + got.size + ') - zostają ceny Skinport'); process.exit(0); }
  let fx = 3.7;
  if ([...got.values()].some(x => !x.pln)) fx = (await getJson('https://api.frankfurter.app/latest?from=USD&to=PLN', 2))?.rates?.PLN || 3.7;
  const byName = new Map(base.items.map(x => [x.h, x])); let n = 0;
  for (const [h, g] of got) {
    const price = g.pln ? g.price : Math.round(g.price * fx * 100) / 100; if (!price) continue;
    const x = byName.get(h);
    if (x) { x.p = price; x.q = g.q; x.st = 1; n++; }
    else byName.set(h, { h, p: price, q: g.q, i: g.i, c: g.c, t: g.t, k: g.k, r: 99999, st: 1 });
  }
  writeFileSync('data/items.json', JSON.stringify({ updated: new Date().toISOString(), source: 'steam', items: [...byName.values()] }));
  console.log('Zapisano; ceny ze Steam dla', n, 'skinów');
}
