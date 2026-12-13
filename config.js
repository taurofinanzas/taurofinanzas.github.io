// Configuración pública. Aquí nunca van contraseñas ni secretos de OAuth.
window.TAURO_CONFIG = Object.freeze({
  workspaceUrl: '/app/',
  ads: {
    enabled: false,
    client: '',
    slots: { home: '', guide: '' },
    certifiedCmpConfigured: false
  }
});
