// Cotizaciones públicas de CoinLore. No envía cantidades, costos, saldos ni credenciales.
(function(root) {
  function create(options = {}) {
    const storage = options.storage || root.localStorage, request = options.fetch || ((...args) => root.fetch(...args));
    const now = options.now || Date.now, delay = options.delay || (ms => new Promise(r => setTimeout(r, ms)));
    const key = 'fin_quotes_coinlore_v1', interval = 10 * 60 * 1000;
    let cache = { entries: {}, attemptedAt: 0 }, tail = Promise.resolve(), lastRequest = -Infinity, cooldown = 0;
    try { const raw = JSON.parse(storage.getItem(key) || 'null'); if (raw?.entries && typeof raw.entries === 'object' && !Array.isArray(raw.entries)) cache = raw; } catch {}
    const validId = id => /^\d{1,15}$/.test(String(id || ''));
    const positive = n => Number.isFinite(+n) && +n > 0;
    const persist = () => { try { storage.setItem(key, JSON.stringify(cache)); return true; } catch { return false; } };
    const searches = new Map();
    function json(url) {
      const result = tail.then(async () => {
        if (now() < cooldown) throw Error('La fuente pidió esperar antes de volver a consultar.');
        const wait = Math.max(0, 1050 - (now() - lastRequest)); if (wait) await delay(wait);
        lastRequest = now();
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
        try {
          const r = await request(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal });
          if (r.status === 429) { cooldown = now() + 60000; throw Error('La fuente alcanzó su límite temporal. Intentá más tarde.'); }
          if (!r.ok) throw Error('No se pudo consultar la fuente. Se conservan los precios anteriores.');
          return await r.json();
        } finally { clearTimeout(timer); }
      });
      tail = result.catch(() => {}); return result;
    }
    async function search(query) {
      const q = String(query || '').trim().slice(0,80); if (!q) return [];
      const hit = searches.get(q.toLowerCase()); if (hit && now() - hit.at < interval) return hit.items;
      const body = await json('https://api.coinlore.net/api/v2/search/?q=' + encodeURIComponent(q));
      if (!Array.isArray(body.data)) throw Error('La fuente devolvió una búsqueda inválida.');
      const items = body.data.filter(a => validId(a.id) && /^[A-Z0-9._-]{1,25}$/i.test(a.symbol || '') && typeof a.name === 'string').slice(0,20)
        .map(a => ({ id:String(a.id), symbol:a.symbol.toUpperCase(), name:a.name.slice(0,120) }));
      searches.set(q.toLowerCase(), { at:now(), items }); return items;
    }
    async function refresh(assets, force = false) {
      const ids = [...new Set(assets.filter(a => a.kind === 'cri' && validId(a.coinloreId)).map(a => String(a.coinloreId)))];
      if (!ids.length) return { updated:0, requested:0, skipped:true };
      if (!force && now() - (cache.attemptedAt || 0) < interval) return { updated:0, requested:ids.length, skipped:true };
      cache.attemptedAt = now(); persist();
      let updated = 0, failed = false, stored = true;
      for (let offset=0; offset<ids.length; offset+=100) {
        const batch = ids.slice(offset,offset+100), wanted = new Set(batch);
        try {
          const body = await json('https://api.coinlore.net/api/v2/price/?ids=' + batch.join(',') + '&vs=ars,usd');
          const sourceAt = Date.parse(body.meta?.synced_at);
          if (!Number.isFinite(sourceAt) || sourceAt <= 0 || sourceAt > now() + 5*60000 || !body.data || typeof body.data !== 'object') throw Error('Respuesta inválida');
          for (const row of Object.values(body.data)) {
            if (!row || !wanted.has(String(row.id)) || !positive(row.prices?.ARS)) continue;
            const previous = cache.entries[row.id];
            if (previous?.sourceAt > sourceAt) continue;
            cache.entries[row.id] = { ars:+row.prices.ARS, usd:positive(row.prices.USD) ? +row.prices.USD : null, sourceAt, fetchedAt:now() };
            updated++;
          }
        } catch { failed = true; }
      }
      stored = persist(); return { updated, requested:ids.length, failed, stored, skipped:false };
    }
    function quote(asset) {
      const entry = asset.kind === 'cri' && validId(asset.coinloreId) ? cache.entries[asset.coinloreId] : null;
      if (entry && positive(entry.ars) && Number.isFinite(entry.sourceAt) && entry.sourceAt > 0 && entry.sourceAt <= now()+5*60000)
        return { value:+entry.ars, currency:'ARS', usd:positive(entry.usd) ? +entry.usd : null, source:'CoinLore', sourceAt:entry.sourceAt, stale:now()-entry.sourceAt>interval };
      if (positive(asset.px)) return { value:+asset.px, currency:'ARS', source:'manual', sourceAt:asset.pxAt || null, stale:false };
      return { value:null, currency:'ARS', source:null, sourceAt:null, stale:false };
    }
    function summary(assets) {
      let value=0,cost=0,comparableValue=0,missing=0;
      for (const a of assets) {
        const q=quote(a); if (q.value === null || !Number.isFinite(a.qty) || a.qty<0) { missing++; continue; }
        const amount=a.qty*q.value; if (!Number.isFinite(amount)) { missing++; continue; }
        value+=amount;
        if (positive(a.cost)) { cost+=+a.cost; comparableValue+=amount; }
      }
      return { value,cost,gain:cost ? comparableValue-cost : null,missing };
    }
    return { search,refresh,quote,summary,interval };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else root.TauroQuotes = create();
})(typeof window === 'undefined' ? globalThis : window);
