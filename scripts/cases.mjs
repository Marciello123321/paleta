// Zawartość skrzynek CS2 (do symulatora otwierania) -> data/cases.json
import { writeFileSync } from 'node:fs';
const CDN = 'https://community.akamai.steamstatic.com/economy/image/';
const r = await fetch('https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/crates.json');
if (!r.ok) { console.error('HTTP', r.status); process.exit(0); }
const crates = await r.json();
const RAR = { 'Consumer Grade': 0, 'Industrial Grade': 1, 'Mil-Spec Grade': 2, 'Restricted': 3, 'Classified': 4, 'Covert': 5 };
const out = [];
for (const c of crates) {
  if (c.type !== 'Case' || !c.contains?.length) continue;
  const img = c.image || '';
  out.push({
    n: c.market_hash_name || c.name, d: c.first_sale_date || '',
    i: img.startsWith(CDN) ? img.slice(CDN.length) : img,
    s: c.contains.map(s => [s.name, RAR[s.rarity?.name] ?? 2]),
    r: (c.contains_rare || []).map(s => s.name)
  });
}
out.sort((a, b) => (b.d || '').localeCompare(a.d || ''));
if (out.length > 10) writeFileSync('data/cases.json', JSON.stringify(out));
console.log('Skrzynki:', out.length);
