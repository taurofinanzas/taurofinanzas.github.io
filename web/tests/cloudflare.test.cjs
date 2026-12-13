const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { build } = require('../build-cloudflare.cjs');

test('Cloudflare separa código privado y deja anuncios apagados fuera del origen aprobado', () => {
  const env = { TAURO_PUBLIC_URL: 'https://public.example.invalid', TAURO_APP_URL: 'https://app.example.invalid' };
  const { dist } = build(env);
  const read = (folder, name) => fs.readFileSync(path.join(dist, folder, name), 'utf8');
  const config = folder => { const context = { window: {} }; vm.runInNewContext(read(folder, 'config.js'), context); return context.window.TAURO_CONFIG; };
  assert.equal(config('public').workspaceUrl, env.TAURO_APP_URL + '/');
  assert.equal(config('app').publicUrl, env.TAURO_PUBLIC_URL + '/');
  assert.match(read('public', 'sitemap.xml'), /https:\/\/public.example.invalid\/guias\//);
  assert.doesNotMatch(read('public', 'robots.txt'), /taurofinanzas.github.io/);
  assert.doesNotMatch(read('app', 'index.html'), /taurofinanzas.github.io/);
  assert.equal(config('public').ads.enabled, false);
  assert.equal(config('public').ads.certifiedCmpConfigured, false);
  assert.equal(fs.existsSync(path.join(dist, 'public', 'app')), false);
  assert.equal(fs.existsSync(path.join(dist, 'public', 'sync.js')), false);
  assert.match(read('public', '_redirects'), /https:\/\/app.example.invalid\/:splat 302/);
  assert.match(read('app', '_headers'), /Cross-Origin-Opener-Policy: same-origin-allow-popups/);
  assert.match(read('app', '_headers'), /frame-ancestors 'none'/);
  assert.match(read('app', 'sync.js'), /drive\.appdata/);
  assert.match(read('app', 'sync.js'), /finanzas\.json/);
  assert.doesNotMatch(read('app', 'index.html'), /adsbygoogle|fundingchoices|ads\.js/);
  const sw = read('app', 'sw.js');
  build({ ...env, TAURO_PUBLIC_URL: 'https://other.example.invalid' });
  assert.notEqual(read('app', 'sw.js'), sw, 'cambiar configuración invalida el caché offline');
});

test('AdSense se habilita solo en la web pública Cloudflare y nunca en la app ni en GitHub', () => {
  for (const publicOrigin of ['https://tauro-finanzas.pages.dev', 'https://taurofinanzas.github.io', 'https://preview.example.invalid']) {
    const { dist } = build({ TAURO_PUBLIC_URL: publicOrigin, TAURO_APP_URL: 'https://tauro-finanzas-app.pages.dev' });
    const context = { window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(dist, 'public/config.js'), 'utf8'), context);
    const enabled = publicOrigin === 'https://tauro-finanzas.pages.dev';
    assert.equal(context.window.TAURO_CONFIG.ads.enabled, enabled);
    let loads = 0;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../sitio/ads.js'), 'utf8'), {
      URL, location: new URL(enabled ? 'https://taurofinanzas.github.io' : publicOrigin), localStorage: {}, window: context.window,
      document: { querySelectorAll() { throw Error('No debe pedir bloques en un origen distinto'); }, head: { appendChild() { loads++; } } }
    });
    assert.equal(loads, 0);
    assert.doesNotMatch(fs.readFileSync(path.join(dist, 'app/config.js'), 'utf8'), /ads|allowedOrigins/);
    assert.doesNotMatch(fs.readFileSync(path.join(dist, 'app/index.html'), 'utf8'), /adsbygoogle|fundingchoices|ads\.js/);
  }
});

test('Cloudflare rechaza publicaciones sin separación o con orígenes inválidos', () => {
  const good = 'https://public.example.invalid';
  for (const bad of [undefined, 'http://app.example.invalid', 'https://app.example.invalid/app/',
    'https://user:secret@app.example.invalid', 'https://app.example.invalid/?x=1', good]) {
    assert.throws(() => build({ TAURO_PUBLIC_URL: good, TAURO_APP_URL: bad }));
  }
});

test('El build anterior conserva la app funcional aunque el acceso principal cambie de origen', () => {
  require('../build.cjs');
  const oldApp = path.join(__dirname, '../dist/sitio/app');
  assert.equal(fs.readFileSync(path.join(oldApp, 'app.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../app/app.js'), 'utf8'));
  assert.match(fs.readFileSync(path.join(oldApp, 'index.html'), 'utf8'), /id="app"/);
  assert.equal(fs.existsSync(path.join(oldApp, 'migration.js')), false);
});
