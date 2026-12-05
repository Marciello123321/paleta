// Pobiera publiczne ekwipunki CS2 kont z data/steamids.json -> data/inv/<steamid>.json
// (Steam nie pozwala stronom czytać ekwipunku z przeglądarki, więc robi to GitHub Actions.)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const ids = JSON.parse(readFileSync('data/steamids.json', 'utf8'));
mkdirSync('data/inv', { recursive: true });
async function get(url, kind = 'json') {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } }).catch(e => ({ ok: false, status: e.message }));
    console.log(' ', r.status, url.slice(0, 90));
    if (r.ok) return kind === 'json' ? r.json() : r.text();
    if (r.status === 403) return null; // prywatny
    await sleep(15000 * (i + 1));
  }
  return null;
}
for (const id of ids) {
  console.log('Konto', id);
  const items = new Map(); let start = '', total = 0, ok = false;
  for (let page = 0; page < 5; page++) {
    const j = await get(`https://steamcommunity.com/inventory/${id}/730/2?l=english&count=2000${start ? '&start_assetid=' + start : ''}`);
    if (!j || !j.success) break;
    ok = true; total = j.total_inventory_count || 0;
    const desc = new Map((j.descriptions || []).map(d => [d.classid + '_' + d.instanceid, d]));
    for (const a of j.assets || []) {
      const d = desc.get(a.classid + '_' + a.instanceid); if (!d) continue;
      const h = d.market_hash_name, o = items.get(h);
      if (o) o.n += +a.amount || 1;
      else items.set(h, { h, n: +a.amount || 1, icon: d.icon_url, c: d.name_color ? '#' + d.name_color : '', ok: !!d.marketable });
    }
    if (!j.more_items || !j.last_assetid) break;
    start = j.last_assetid; await sleep(3000);
  }
  if (!ok) { console.log('  nie udało się (prywatny albo blokada) – zostawiam stary plik'); continue; }
  const x = await get(`https://steamcommunity.com/profiles/${id}/?xml=1`, 'text') || '';
  const name = (x.match(/<steamID><!\[CDATA\[(.*?)\]\]>/) || [])[1], avatar = (x.match(/<avatarMedium><!\[CDATA\[(.*?)\]\]>/) || [])[1];
  writeFileSync(`data/inv/${id}.json`, JSON.stringify({ at: Date.now(), total, items: [...items.values()], name, avatar }));
  console.log('  zapisano', items.size, 'rodzajów,', total, 'przedmiotów');
}
