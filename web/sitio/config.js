// Configuración pública. Aquí nunca van contraseñas ni secretos de OAuth.
window.TAURO_CONFIG = Object.freeze({
  donar: 'https://cafecito.app/taurovlog', // link de Cafecito o Mercado Pago; vacío = botón oculto
  workspaceUrl: 'https://tauro-finanzas-app.pages.dev/',
  ads: {
    enabled: true,
    allowedOrigins: ['https://tauro-finanzas.pages.dev'],
    client: 'ca-pub-7237143913002888',
    slots: { home: '6829102265', guide: '1576775585' },
    certifiedCmpConfigured: true
  }
});
