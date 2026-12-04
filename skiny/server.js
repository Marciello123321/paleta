// Serwer bez zależności: pliki strony + proxy do rynku Steam (Steam blokuje zapytania prosto z przeglądarki - CORS).
// Uruchom:  node server.js   i otwórz http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json' };
const cache = new Map(); const TTL = 5 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

async function steam(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pl-PL,pl;q=0.9' } });
  if (r.status === 429) throw Object.assign(new Error('Steam prosi o chwilę przerwy (za dużo zapytań). Spróbuj za minutę.'), { code: 429 });
  if (!r.ok) throw new Error('Steam odpowiedział błędem ' + r.status);
  const v = await r.json();
  cache.set(url, { t: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return v;
}

function searchUrl(q) {
  const p = new URLSearchParams({ appid: '730', norender: '1', currency: '6', l: 'polish', cc: 'pl' });
  p.set('query', (q.get('query') || '').slice(0, 100));
  p.set('start', String(Math.max(0, +q.get('start') || 0)));
  p.set('count', String(Math.min(100, +q.get('count') || 48)));
  const col = q.get('sort_column'); p.set('sort_column', ['price', 'name', 'quantity', 'popular'].includes(col) ? col : 'popular');
  p.set('sort_dir', q.get('sort_dir') === 'desc' ? 'desc' : 'asc');
  p.set('search_descriptions', '0');
  // dozwolone filtry (tagi) - tylko bezpieczne znaki
  for (const [k, v] of q) if (/^category_730_(Type|Weapon|Exterior|Quality|Rarity|ItemSet|StickerCapsule|TournamentTeam)\[\]$/.test(k) && /^[\w]+$/.test(v)) p.append(k, v);
  return 'https://steamcommunity.com/market/search/render/?' + p;
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(obj)); };
  try {
    if (u.pathname === '/api/search') return json(200, await steam(searchUrl(u.searchParams)));
    if (u.pathname === '/api/price') {
      const name = (u.searchParams.get('market_hash_name') || '').slice(0, 200);
      return json(200, await steam('https://steamcommunity.com/market/priceoverview/?appid=730&currency=6&market_hash_name=' + encodeURIComponent(name)));
    }
    let f = u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname);
    const full = path.join(__dirname, path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
    if (!full.startsWith(__dirname) || ['server.js'].includes(path.basename(full))) { res.writeHead(404); return res.end(); }
    fs.readFile(full, (e, d) => {
      if (e) { res.writeHead(404); return res.end('Nie ma takiej strony'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' }); res.end(d);
    });
  } catch (e) { json(e.code === 429 ? 429 : 502, { error: e.message || 'Błąd połączenia ze Steam' }); }
}).listen(PORT, () => console.log('Skiny działają na http://localhost:' + PORT));
