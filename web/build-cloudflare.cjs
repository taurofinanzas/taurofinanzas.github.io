const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

function origin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw Error(`${name}: falta una dirección HTTPS válida`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw Error(`${name}: usar solo el origen HTTPS, sin carpetas ni credenciales`);
  return url.origin;
}

function build(env = process.env) {
  const publicOrigin = origin(env.TAURO_PUBLIC_URL, 'TAURO_PUBLIC_URL');
  const appOrigin = origin(env.TAURO_APP_URL, 'TAURO_APP_URL');
  if (publicOrigin === appOrigin) throw Error('La web pública y la app deben tener orígenes distintos');
  const dist = path.resolve(__dirname, 'dist-cloudflare');
  for (const [source, target] of [['sitio', 'public'], ['app', 'app']]) {
    const dest = path.resolve(dist, target);
    if (path.dirname(dest) !== dist || !['public', 'app'].includes(path.basename(dest)))
      throw Error('Destino de build inválido');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    fs.cpSync(path.join(__dirname, source), dest, { recursive: true });
  }
  const config = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'sitio/config.js'), 'utf8'), config);
  const sourceAds = config.window.TAURO_CONFIG.ads;
  const allowedAdsOrigin = Array.isArray(sourceAds.allowedOrigins) && sourceAds.allowedOrigins.includes(publicOrigin);
  const publicConfig = { ...config.window.TAURO_CONFIG, workspaceUrl: appOrigin + '/',
    ads: { ...sourceAds, enabled: allowedAdsOrigin && sourceAds.enabled === true,
      certifiedCmpConfigured: allowedAdsOrigin && sourceAds.certifiedCmpConfigured === true } };
  const writeConfig = (folder, value) => fs.writeFileSync(path.join(dist, folder, 'config.js'),
    `window.TAURO_CONFIG = Object.freeze(${JSON.stringify(value, null, 2)});\n`);
  writeConfig('public', publicConfig);
  writeConfig('app', { publicUrl: publicOrigin + '/', donar: config.window.TAURO_CONFIG.donar || '' });
  fs.writeFileSync(path.join(dist, 'public', '404.html'),
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página no encontrada · Tauro Finanzas</title><h1>Esta página no existe</h1><p><a href="/">Volver a Tauro Finanzas</a></p></html>');
  for (const name of ['robots.txt', 'sitemap.xml']) {
    const filename = path.join(dist, 'public', name);
    fs.writeFileSync(filename, fs.readFileSync(filename, 'utf8').replaceAll('https://taurofinanzas.github.io', publicOrigin));
  }
  const index = path.join(dist, 'app', 'index.html');
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replaceAll('https://taurofinanzas.github.io', publicOrigin));
  fs.writeFileSync(path.join(dist, 'public', '_redirects'),
    `/app ${appOrigin}/ 302\n/app/* ${appOrigin}/:splat 302\n`);
  fs.writeFileSync(path.join(dist, 'public', '_headers'),
    "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Strict-Transport-Security: max-age=31536000\n  Content-Security-Policy: base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests\n/config.js\n  Cache-Control: no-cache\n");
  const appDir = path.join(dist, 'app');
  const headerPath = path.join(appDir, '_headers');
  fs.appendFileSync(headerPath,
    '\n  Cross-Origin-Opener-Policy: same-origin-allow-popups\n/config.js\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n');
  const hash = createHash('sha256');
  for (const name of fs.readdirSync(appDir).sort()) {
    if (name !== 'sw.js' && fs.statSync(path.join(appDir, name)).isFile())
      hash.update(name).update(fs.readFileSync(path.join(appDir, name)));
  }
  const swPath = path.join(appDir, 'sw.js');
  fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(
    /const CACHE = '[^']+';/, `const CACHE = 'tauro-web-cf-${hash.digest('hex').slice(0, 16)}';`));
  return { publicOrigin, appOrigin, dist };
}

module.exports = { build };
if (require.main === module) {
  require('./prepare-ocr-assets.cjs').prepare().then(() => {
    const result = build();
    console.log(`Preparados dos sitios separados en ${result.dist}; OCR local incluido.`);
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
