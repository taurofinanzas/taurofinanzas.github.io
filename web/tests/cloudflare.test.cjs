const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { build } = require('../build-cloudflare.cjs');

test('Cloudflare separa código privado, conserva Drive y deja anuncios apagados', () => {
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
