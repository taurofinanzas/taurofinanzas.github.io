(() => {
  const url = new URL(window.TAURO_CONFIG?.workspaceUrl || '/app/', location.href);
  if (['https:', 'http:'].includes(url.protocol)) for (const link of document.querySelectorAll('[data-app-link]')) link.href = url.href;
  for (const button of document.querySelectorAll('[data-ad-preferences]')) button.addEventListener('click', () => {
    if (window.googlefc?.showRevocationMessage) googlefc.showRevocationMessage();
    else { const box = document.getElementById('ad-privacy-note') || document.createElement('p'); box.id = 'ad-privacy-note'; box.textContent = 'El panel de preferencias todavía no está disponible. Volvé a intentarlo luego.'; button.after(box); }
  });
})();
