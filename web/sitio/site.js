(() => {
  const url = new URL(window.TAURO_CONFIG?.workspaceUrl || '/app/', location.href);
  if (['https:', 'http:'].includes(url.protocol)) for (const link of document.querySelectorAll('[data-app-link]')) link.href = url.href;
  for (const button of document.querySelectorAll('[data-ad-preferences]')) button.addEventListener('click', () => {
    if (window.googlefc?.showRevocationMessage) googlefc.showRevocationMessage();
    else { const box = document.getElementById('ad-privacy-note') || document.createElement('p'); box.id = 'ad-privacy-note'; box.textContent = 'Los anuncios de terceros todavía no están activos en esta versión. Los espacios de patrocinio se identifican en cada página.'; button.after(box); }
  });
})();
