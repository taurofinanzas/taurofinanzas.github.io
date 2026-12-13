// Mantiene finanzas.json y el mismo proyecto OAuth que Android. Tokens sólo en memoria.
const GOOGLE_CLIENT_ID = '184242571166-p43jvpnk823btk7qgirj563fjdsms7st.apps.googleusercontent.com';
const SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const FILE = 'finanzas.json';
let token = '', tokenExp = 0, syncing = false, syncTimer, dirtyVersion = 0, cleanVersion = 0;
let activeAccount = null, gisPromise, lastSync = 0, syncMessage = '';
try { activeAccount = JSON.parse(sessionStorage.getItem('tauro_account') || 'null'); } catch {}
if (!activeAccount || !/^[\w.-]+$/.test(activeAccount.sub || '')) activeAccount = null;
const accountKey = account => account ? 'tauro_user_' + account.sub : 'tauro_guest_v1';
const hasRecords = state => ['tx','cards','fijos','loans','goals','books','recs','inv'].some(key => state[key]?.length);
const syncState = () => ({ account: activeAccount, syncing, pending: dirtyVersion > cleanVersion, lastSync, message: syncMessage, needsLogin: !token || Date.now() >= tokenExp });
const syncStatus = message => { syncMessage = message; window.dispatchEvent(new CustomEvent('tauro:sync', { detail: syncState() })); };
window.TauroSync = { key: () => accountKey(activeAccount), identity: () => activeAccount?.sub || 'guest', state: syncState };
const loadGis = () => gisPromise ||= new Promise((ok, no) => {
  if (window.google?.accounts?.oauth2) return ok();
  const script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
  script.onload = ok; script.onerror = () => { gisPromise = null; no(new Error('No se pudo conectar con Google. Probá de nuevo con internet.')); }; document.head.appendChild(script);
});
function validateState(data) {
  if (!data || data.v !== 2) throw new Error('La copia tiene un formato que esta versión no puede abrir.');
  for (const key of ['tx','cards','fijos','loans','entities','cats']) if (!Array.isArray(data[key])) throw new Error('La copia está incompleta: ' + key);
  for (const key of ['goals','books','recs','inv','del']) if (data[key] != null && !Array.isArray(data[key])) throw new Error('Colección inválida: ' + key);
  for (const key of ['tx','fijos']) for (const r of data[key]) {
    if (!r || !Number.isFinite(r.amount) || r.amount < 0) throw new Error('Hay montos inválidos en la copia.');
    if (key === 'fijos' && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.start) || !(r.day >= 1 && r.day <= 31))) throw new Error('Hay fechas de fijos inválidas.');
  }
  for (const r of data.cards) if (!r || !Number.isInteger(r.n) || r.n < 1 || r.n > 1200 || !Number.isFinite(r.total) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(r.first)) throw new Error('Hay cuotas inválidas.');
  for (const r of data.loans) if (!r || !Number.isFinite(r.amount) || !Array.isArray(r.pays) || r.pays.some(p => !p || !Number.isFinite(p.amount) || p.amount < 0)) throw new Error('Hay pagos inválidos.');
  for (const r of data.inv || []) if (!r || !['acc','ced','cri'].includes(r.kind) || !Number.isFinite(r.qty) || r.qty < 0 || !Number.isFinite(r.cost || 0) || !Number.isFinite(r.px || 0)) throw new Error('Hay inversiones inválidas en la copia.');
  return data;
}
async function authorize() {
  await loadGis();
  return new Promise((ok, no) => {
    const client = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
      callback: r => r.error ? no(new Error('Google no autorizó la conexión.')) : ok(r), error_callback: () => no(new Error('La conexión con Google se canceló.')) });
    client.requestAccessToken({ prompt: activeAccount ? 'select_account' : 'consent', ...(activeAccount && { hint: activeAccount.email }) });
  });
}
async function connectGoogle() {
  if (syncing) return;
  try {
    if (window.tauroStorageError) throw new Error('Primero recuperá la copia local que no se pudo abrir.');
    const result = await authorize(), accessToken = result.access_token;
    if (!accessToken) throw new Error('Google no devolvió el acceso.');
    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + accessToken }, cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('No pude comprobar la cuenta Google.');
    const info = await response.json();
    if (!/^[\w.-]+$/.test(info.sub || '')) throw new Error('No pude identificar la cuenta.');
    if (activeAccount && activeAccount.sub !== info.sub) throw new Error('Elegiste otra cuenta. Cerrá primero la sesión actual para mantener tus datos separados.');
    if (!activeAccount) {
      const account = { sub: info.sub, email: info.email || 'Cuenta Google' };
      const cached = localStorage.getItem(accountKey(account)); let next = cached ? migrate(validateState(JSON.parse(cached))) : null, moveGuest = false;
      if (hasRecords(S)) {
        if (await ask('Este navegador tiene datos sin cuenta. ¿Querés llevarlos a ' + account.email + '? Si los conservás aparte, la cuenta abrirá sus propios datos.', 'Llevar a esta cuenta', 'Conservar aparte')) {
          next = next ? migrate(L.merge(next, S)) : S; moveGuest = true;
        }
      }
      const nextState = next || migrate(null);
      localStorage.setItem(accountKey(account), JSON.stringify(nextState));
      sessionStorage.setItem('tauro_account', JSON.stringify(account));
      activeAccount = account; KEY = accountKey(account); S = nextState; book = ''; filt = ''; tab = 'inicio';
      if (moveGuest) localStorage.removeItem('tauro_guest_v1');
      localStorage.removeItem('fin_ult'); localStorage.removeItem('fin_book');
      document.getElementById('lock')?.remove(); window.tauroLockAccount?.(); render(); dirtyVersion++;
    }
    token = accessToken; tokenExp = Date.now() + Math.max(60, (+result.expires_in || 3600) - 120) * 1000;
    syncStatus('Conectado. Buscando tu copia de Drive…'); await syncNow(false);
  } catch (error) { syncStatus(error.message); toast(error.message); }
}
const api = async (url, options = {}) => {
  if (!token || Date.now() >= tokenExp) throw new Error('Reconectá Google para sincronizar. Tus cambios siguen guardados en este navegador.');
  const response = await fetch(url, { ...options, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + token, ...options.headers } });
  if (!response.ok) { if (response.status === 401) { token = ''; tokenExp = 0; } throw new Error('No pude sincronizar con Drive (' + response.status + '). Tus datos locales se conservaron.'); }
  return response;
};
async function listCopies() {
  let page = '', files = [];
  do {
    const params = new URLSearchParams({ spaces: 'appDataFolder', q: "name='finanzas.json' and trashed=false", fields: 'nextPageToken,files(id,modifiedTime)', pageSize: '100' });
    if (page) params.set('pageToken', page);
    const result = await (await api('https://www.googleapis.com/drive/v3/files?' + params)).json(); files.push(...(result.files || [])); page = result.nextPageToken || '';
  } while (page);
  return files.sort((a,b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)));
}
async function runSync() {
  const sub = activeAccount.sub, version = dirtyVersion, copies = await listCopies(); let merged = S, adoptedRemote = false;
  for (const file of copies) {
    const remote = migrate(validateState(await (await api('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id) + '?alt=media')).json()));
    if (!hasRecords(merged) && !adoptedRemote) { merged = remote; adoptedRemote = true; } else merged = migrate(L.merge(merged, remote));
  }
  if (activeAccount?.sub !== sub) throw new Error('La cuenta cambió durante la sincronización.');
  localStorage.setItem(KEY + '_anterior', JSON.stringify(S));
  S = adoptedRemote && !hasRecords(S) ? merged : migrate(L.merge(S, merged)); localStorage.setItem(KEY, JSON.stringify(S)); render();
  const snapshot = JSON.stringify(S), id = copies[0]?.id, boundary = 'tauro_' + crypto.randomUUID().replaceAll('-', '');
  const meta = id ? {} : { name: FILE, parents: ['appDataFolder'] };
  const body = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${snapshot}\r\n--${boundary}--\r\n`;
  await api('https://www.googleapis.com/upload/drive/v3/files' + (id ? '/' + encodeURIComponent(id) : '') + '?uploadType=multipart', { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
  cleanVersion = version; lastSync = Date.now(); localStorage.setItem(KEY + '_last', String(lastSync)); localStorage.setItem(KEY, JSON.stringify(S));
}
async function syncNow(silent = false) {
  if (!activeAccount || !token || Date.now() >= tokenExp) { if (!silent) return connectGoogle(); syncStatus('Reconectá Google para sincronizar.'); return; }
  if (syncing) return; syncing = true; syncStatus('Sincronizando…');
  try {
    const perform = async () => { let rounds = 0; do { await runSync(); } while (dirtyVersion > cleanVersion && ++rounds < 3); };
    if (navigator.locks?.request) await navigator.locks.request('tauro-drive-' + activeAccount.sub, perform); else await perform();
    syncStatus(dirtyVersion > cleanVersion ? 'Hay cambios guardados pendientes de enviar.' : 'Sincronizado con Google Drive'); if (!silent) toast('Sincronizado con tu cuenta de Google ✓');
  } catch (error) { syncStatus(error.message); if (!silent) toast(error.message); }
  finally { syncing = false; syncStatus(syncMessage); }
}
const syncSoon = () => {
  dirtyVersion++; syncStatus(activeAccount ? 'Cambios locales pendientes de sincronizar.' : 'Guardado en este navegador');
  if (activeAccount && token && Date.now() < tokenExp) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(true), 3000); }
};
async function signOut() {
  if (!activeAccount) return;
  if (syncing) return toast('Esperá a que termine la sincronización.');
  if (dirtyVersion > cleanVersion) { await syncNow(false); if (dirtyVersion > cleanVersion) return toast('Quedan cambios pendientes. Sincronizá antes de cerrar sesión.'); }
  if (!await ask('Se quitará de este navegador la copia local de ' + activeAccount.email + '. Tus datos sincronizados quedan en tu Google Drive.', 'Cerrar sesión', 'Seguir acá')) return;
  clearTimeout(syncTimer); for (const suffix of ['', '_anterior', '_last']) localStorage.removeItem(KEY + suffix);
  localStorage.removeItem('fin_pin_' + activeAccount.sub); sessionStorage.removeItem('tauro_account');
  activeAccount = null; token = ''; tokenExp = 0; dirtyVersion = cleanVersion = lastSync = 0;
  KEY = accountKey(null); S = migrate(JSON.parse(localStorage.getItem(KEY) || 'null')); book = ''; filt = ''; tab = 'inicio';
  localStorage.removeItem('fin_ult'); localStorage.removeItem('fin_book'); document.getElementById('lock')?.remove(); save(); render(); syncStatus('Sesión cerrada. Estás en el espacio sin cuenta.');
}
setInterval(() => { if (activeAccount && token && !document.hidden && navigator.onLine) syncNow(true); }, 60000);
window.addEventListener('online', () => { if (activeAccount && token) syncNow(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && activeAccount && token) syncNow(true); });
