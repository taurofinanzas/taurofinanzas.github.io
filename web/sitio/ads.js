// Anuncios sólo en páginas públicas, con configuración explícita y origen separado.
(() => {
  const config = window.TAURO_CONFIG, ads = config?.ads;
  if (!ads?.enabled || !/^ca-pub-\d{16}$/.test(ads.client || '') || !ads.certifiedCmpConfigured) return;
  if (!Array.isArray(ads.allowedOrigins) || !ads.allowedOrigins.includes(location.origin)) return;
  const app = new URL(config.workspaceUrl, location.href);
  if (app.origin === location.origin || location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
  // También proteger datos de una versión anterior alojada en este origen.
  try { if (Object.keys(localStorage).some(key => key.startsWith('finanzas_v1') || key.startsWith('tauro_') || key.startsWith('fin_'))) return; } catch { return; }
  const slots = [...document.querySelectorAll('[data-ad-slot]')].filter(el => /^\d+$/.test(ads.slots[el.dataset.adSlot] || ''));
  if (!slots.length) return;
  // El consentimiento lo aplica la etiqueta de Google con su CMP certificada: ella
  // pide, limita o bloquea los anuncios según la región y lo que elija cada visitante.
  // Un filtro propio dejaba sin anuncios a quien no recibe __tcfapi (fuera de Europa).
  const script = document.createElement('script'); script.async = true; script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads.client);
  script.onload = () => slots.forEach(el => {
    el.hidden = false; const label = document.createElement('small'); label.textContent = 'Publicidad';
    const ins = document.createElement('ins'); ins.className = 'adsbygoogle'; ins.style.display = 'block';
    ins.dataset.adClient = ads.client; ins.dataset.adSlot = ads.slots[el.dataset.adSlot]; ins.dataset.adFormat = 'auto'; ins.dataset.fullWidthResponsive = 'true';
    el.replaceChildren(label, ins); (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
  document.head.appendChild(script);
})();
