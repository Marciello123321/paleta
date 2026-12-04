// Darmowy proxy do Steam dla telefonu: wklej w Cloudflare Workers (workers.cloudflare.com) i wdróż.
// Potem w aplikacji ustaw adres workera (konsola: localStorage.api='https://TWOJ.workers.dev').
export default {
  async fetch(req) {
    const u = new URL(req.url), q = u.searchParams;
    let target;
    if (u.pathname === '/api/search') {
      const p = new URLSearchParams({ appid: '730', norender: '1', currency: '6', l: 'polish', cc: 'pl' });
      for (const k of ['query', 'start', 'count', 'sort_column', 'sort_dir']) if (q.has(k)) p.set(k, q.get(k));
      for (const [k, v] of q) if (/^category_730_\w+\[\]$/.test(k) && /^\w+$/.test(v)) p.append(k, v);
      target = 'https://steamcommunity.com/market/search/render/?' + p;
    } else if (u.pathname === '/api/price') {
      target = 'https://steamcommunity.com/market/priceoverview/?appid=730&currency=6&market_hash_name=' + encodeURIComponent(q.get('name') || '');
    } else return new Response('Skiny proxy', { status: 200 });
    const r = await fetch(target, { cf: { cacheTtl: 300, cacheEverything: true } });
    return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
  }
};
