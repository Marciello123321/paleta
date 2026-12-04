// Pobiera oferty z rynku Steam (CS2) i zapisuje je do data/items.json. Uruchamia to GitHub Actions co kilka godzin.
// Gdy Steam nie odpowie, bierze ceny ze Skinport, a zdjęcia i rzadkość z bazy ByMykel/CSGO-API.
import { writeFileSync, mkdirSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const CATS = { knife: ['CSGO_Type_Knife', 1200], gloves: ['Type_Hands', 600], rifle: ['CSGO_Type_Rifle', 1200], pistol: ['CSGO_Type_Pistol', 900], smg: ['CSGO_Type_SMG', 600], shotgun: ['CSGO_Type_Shotgun', 300], mg: ['CSGO_Type_Machinegun', 150], sticker: ['CSGO_Tool_Sticker', 800], case: ['CSGO_Type_WeaponCase', 300], agent: ['Type_CustomPlayer', 150] };

async function getJson(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en', 'Accept-Encoding': 'gzip, deflate, br' } });
      if (r.status === 429) { console.log('429, czekam...'); if (tries === 5) { await sleep(30000 + i * 15000); continue; } }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { console.log('błąd', e.message, url.slice(0, 90)); await sleep(5000 * (i + 1)); }
  }
  return null;
}

async function usdToPln() {
  const j = await getJson('https://api.frankfurter.app/latest?from=USD&to=PLN', 2);
  return j?.rates?.PLN || 3.7;
}

const T0 = Date.now(), DEADLINE = 24 * 60 * 1000; // po 24 min bierzemy to, co już mamy
async function fromSteam() {
  const items = new Map(); let fx = null;
  for (const [k, [tag, cap]] of Object.entries(CATS)) {
    let start = 0, total = Infinity, fails = 0;
    while (start < Math.min(total, cap) && Date.now() - T0 < DEADLINE) {
      const p = new URLSearchParams({ appid: '730', norender: '1', count: '100', start: String(start), currency: '6', l: 'english', cc: 'pl', sort_column: 'popular', sort_dir: 'desc', query: '' });
      p.append('category_730_Type[]', tag);
      const j = await getJson('https://steamcommunity.com/market/search/render/?' + p);
      if (!j || !j.results) { if (++fails >= 2) break; continue; }
      total = j.total_count || 0;
      j.results.forEach((r, n) => {
        if (items.has(r.hash_name)) return;
        const d = r.asset_description || {};
        const pln = /zł/.test(r.sell_price_text || ''); // jeśli Steam podał inną walutę, przeliczymy niżej
        items.set(r.hash_name, { h: r.hash_name, p: pln ? r.sell_price / 100 : null, raw: r.sell_price / 100, q: r.sell_listings, i: d.icon_url || '', c: d.name_color ? '#' + d.name_color : '', t: d.type || '', k, r: start + n });
      });
      start += j.results.length; if (!j.results.length) break;
      await sleep(3500);
    }
    console.log(k, 'razem', items.size);
  }
  const list = [...items.values()];
  if (list.some(x => x.p === null)) { fx = await usdToPln(); for (const x of list) if (x.p === null) x.p = Math.round(x.raw * fx * 100) / 100; }
  for (const x of list) delete x.raw;
  return list.filter(x => x.p > 0);
}

async function fromSkinport() {
  console.log('Steam niedostępny – używam Skinport + ByMykel');
  const [sp, sk] = await Promise.all([
    getJson('https://api.skinport.com/v1/items?app_id=730&currency=PLN&tradable=0'),
    getJson('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins_not_grouped.json')
  ]);
  if (!sp || !sk) return [];
  const meta = new Map(sk.map(s => [s.market_hash_name || s.name, s]));
  const out = []; let rank = 0;
  for (const x of sp.sort((a, b) => (b.quantity || 0) - (a.quantity || 0))) {
    const m = meta.get(x.market_hash_name); if (!m || !x.min_price) continue;
    const cat = (m.category?.name || '').toLowerCase(), w = m.weapon?.name || '';
    const k = /knife/.test(cat) ? 'knife' : /glove/.test(cat) ? 'gloves' : /rifle/.test(cat) ? 'rifle' : /pistol/.test(cat) ? 'pistol' : /smg/.test(cat) ? 'smg' : /^(Nova|XM1014|Sawed-Off|MAG-7)$/.test(w) ? 'shotgun' : /heavy/.test(cat) ? 'mg' : 'rifle';
    out.push({ h: x.market_hash_name, p: x.min_price, q: x.quantity || 0, u: m.image, c: m.rarity?.color || '', t: (m.rarity?.name || '') + ' ' + (m.category?.name || ''), k, r: rank++ });
  }
  return out;
}

let items = await fromSteam(), source = 'steam';
if (items.length < 300) { const alt = await fromSkinport(); if (alt.length > items.length) { items = alt; source = 'skinport'; } }
if (items.length < 100) { console.error('Za mało danych – nic nie zapisuję'); process.exit(1); }
mkdirSync('data', { recursive: true });
writeFileSync('data/items.json', JSON.stringify({ updated: new Date().toISOString(), source, items }));
console.log('Zapisano', items.length, 'przedmiotów ze źródła', source);
