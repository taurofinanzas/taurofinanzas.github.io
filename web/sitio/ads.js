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
  let rendered = false, scriptReady = false, allowed = false;
  function start() {
    if (rendered || !scriptReady || !allowed) return;
    rendered = true;
    slots.forEach(el => {
      el.hidden = false; const label = document.createElement('small'); label.textContent = 'Publicidad';
      const ins = document.createElement('ins'); ins.className = 'adsbygoogle'; ins.style.display = 'block';
      ins.dataset.adClient = ads.client; ins.dataset.adSlot = ads.slots[el.dataset.adSlot]; ins.dataset.adFormat = 'auto'; ins.dataset.fullWidthResponsive = 'true';
      el.replaceChildren(label, ins); (window.adsbygoogle = window.adsbygoogle || []).push({});
    });
  }
  function consentChanged(data, success) {
    if (!success || !data || !['tcloaded','useractioncomplete'].includes(data.eventStatus)) return;
    const purposes = Object.values(data.purpose?.consents || {}), vendors = Object.values(data.vendor?.consents || {});
    // Configuración inicial conservadora: tampoco se piden anuncios tras rechazar.
    allowed = data.gdprApplies === false || (purposes.length > 0 && vendors.length > 0 && purposes.every(Boolean) && vendors.every(Boolean));
    if (allowed) start();
    else { rendered = false; for (const el of slots) { el.replaceChildren(); el.hidden = true; } }
  }
  // Google publica su mensaje mediante la etiqueta de AdSense. Esperar la API
  // antes de cargar esa etiqueta impedía arrancar la CMP en una página nueva.
  // https://developers.google.com/funding-choices/fc-api-docs
  window.googlefc = window.googlefc || {};
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
  window.googlefc.callbackQueue.push({ CONSENT_API_READY: () => {
    if (typeof window.__tcfapi === 'function') window.__tcfapi('addEventListener', 2, consentChanged);
  }});
  const script = document.createElement('script'); script.async = true; script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads.client);
  script.onload = () => { scriptReady = true; start(); };
  document.head.appendChild(script);
})();
