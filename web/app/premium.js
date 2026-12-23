// Funciones Pro: Excel, PDF, bloqueo con PIN. Usa globals de app.js (S, month, TODAY, cat, ent, toast, ask).
// Pro = suscripción "pro" de Play (planes base "mensual" y "anual"). En la web no hay cobro: queda todo abierto.
const NP = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.NativePurchases;
let PRO = localStorage.getItem('pro') === '1'; // caché para arrancar sin internet
const isPro = () => NP ? PRO : false;
let PRO_VENTA = false; // los botones de compra salen solo si Play devuelve la suscripción
async function checkPro() {
  if (!NP) return;
  if (!PRO_VENTA) try { const { products } = await NP.getProducts({ productIdentifiers: ['pro'], productType: 'subs' }); if (products?.length) { PRO_VENTA = true; render(); } } catch (e) { /* sin suscripciones creadas o sin Play */ }
  try {
    const { purchases } = await NP.getPurchases({ productType: 'subs' });
    const on = purchases.some(p => p.productIdentifier === 'pro' && p.purchaseState === '1');
    if (on !== PRO) { PRO = on; localStorage.setItem('pro', on ? '1' : ''); render(); }
  } catch (e) { /* sin conexión con Play: queda la caché */ }
}
async function buyPro(plan) {
  if (!NP) return toast('Pro se compra desde la app de Android.');
  try { await NP.purchaseProduct({ productIdentifier: 'pro', planIdentifier: plan, productType: 'subs' }); }
  catch (e) { return toast('No se completó la compra.'); }
  await checkPro();
  if (PRO) toast('¡Listo, ya sos Pro!');
}
setTimeout(checkPro, 1500);

const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Sin conexión')); document.head.appendChild(s); });

async function exportXlsx() {
  if (!isPro() && !await premiado()) return toast('Mirá el anuncio completo para sacar el Excel.');
  try {
    if (!window.ExcelJS) await loadScript('exceljs.min.js');
  } catch (e) { return toast('Necesito internet para armar el Excel (solo la primera vez).'); }
  const wb = new ExcelJS.Workbook(), head = ws => { ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } }; ws.views = [{ state: 'frozen', ySplit: 1 }]; };
  const money = { numFmt: '"$"#,##0.00' };
  const sheet = (name, cols, rows) => { const ws = wb.addWorksheet(name); ws.columns = cols.map(([header, key, width, m]) => ({ header, key, width, style: m ? money : {} })); ws.addRows(rows); head(ws); return ws; };
  const today = TODAY();
  sheet('Movimientos', [['Fecha', 'date', 12], ['Tipo', 'type', 10], ['Monto', 'amount', 14, 1], ['Segmento', 'cat', 18], ['Entidad', 'ent', 18], ['Nota', 'note', 36]],
    [...S.tx].sort((a, b) => b.date.localeCompare(a.date)).map(t => ({ date: t.date, type: t.type === 'in' ? 'Ingreso' : 'Gasto', amount: t.amount, cat: t.cat ? cat(t.cat).name : '', ent: ent(t.entity)?.name || '', note: t.note || '' })));
  const cu = [];
  for (const c of S.cards) { const paid = L.paidKs(c, today); for (const q of L.cuotas(c)) cu.push({ desc: c.desc, ent: ent(c.entity)?.name || '', k: `${q.k}/${c.n}`, date: q.date, amount: q.amount, st: paid.includes(q.k) ? 'Pagada' : 'Pendiente' }); }
  sheet('Cuotas', [['Compra', 'desc', 28], ['Entidad', 'ent', 18], ['Cuota', 'k', 8], ['Vence', 'date', 12], ['Monto', 'amount', 14, 1], ['Estado', 'st', 12]], cu.sort((a, b) => a.date.localeCompare(b.date)));
  const sp = L.spendBy(S, month);
  sheet('Resumen ' + month, [['Segmento', 'n', 24], ['Gastado', 'a', 14, 1], ['Presupuesto', 'b', 14, 1]], Object.entries(sp.cat).map(([k, a]) => ({ n: cat(k).name, a, b: cat(k).budget || null })));
  sheet('Préstamos', [['Persona', 'who', 22], ['Tipo', 'dir', 16], ['Monto', 'amount', 14, 1], ['Pagado', 'paid', 14, 1], ['Saldo', 'bal', 14, 1]],
    S.loans.map(l => ({ who: l.person, dir: l.dir === 'owe' ? 'Yo debo' : 'Me debe', amount: l.amount, paid: l.amount - L.loanBalance(l), bal: L.loanBalance(l) })));
  const buf = await wb.xlsx.writeBuffer(), name = `finanzas-${today}.xlsx`, mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (window.Capacitor?.isNativePlatform?.()) { let b = ''; new Uint8Array(buf).forEach(x => b += String.fromCharCode(x)); await NOTIF.share({ name, mime, b64: btoa(b), title: 'Guardar Excel en…' }); }
  else Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([buf], { type: mime })), download: name }).click();
  toast('Excel listo ✓');
}

// PDF: usa el diálogo de impresión del sistema ("Guardar como PDF"), sin librerías.
async function exportPdf() {
  if (!isPro() && !await premiado()) return toast('Mirá el anuncio completo para sacar el PDF.');
  const v = V(), s = L.monthSummary(v, month), sp = L.spendBy(v, month), dt = L.debt(v, TODAY()); // la cuenta elegida, igual que en pantalla
  const rows = Object.entries(sp.cat).sort((a, b) => b[1] - a[1]).map(([k, a]) => `<tr><td>${esc(cat(k).name)}</td><td style="text-align:right">${fmt(a)}</td><td style="text-align:right">${cat(k).budget ? fmt(cat(k).budget) : ''}</td></tr>`).join('');
  const el = document.createElement('div');
  el.id = 'printdoc';
  el.innerHTML = `<h1>Tauro Finanzas · ${monthLabel(month)}</h1><p>Ingresos <b>${fmt(s.inc)}</b> · Gastos <b>${fmt(s.spent)}</b> · Neto <b>${fmt(s.net)}</b></p><p>Deuda total en cuotas: <b>${fmt(dt.total)}</b></p><table><tr><th>Segmento</th><th>Gastado</th><th>Presupuesto</th></tr>${rows}</table>`;
  document.body.appendChild(el); document.body.classList.add('printing');
  const done = () => { el.remove(); document.body.classList.remove('printing'); removeEventListener('afterprint', done); };
  if (window.Capacitor?.isNativePlatform?.()) NOTIF.print({ name: `Tauro Finanzas ${month}` }).finally(done); else { addEventListener('afterprint', done); print(); }
}

/* ---------- PIN ---------- */
const pinKey = () => 'fin_pin_' + TauroSync.identity();
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fin|' + t)))].map(b => b.toString(16).padStart(2, '0')).join('');
function pinPad(title, onDone) {
  // Diálogo modal: tapa también a los formularios abiertos, que un div deja usables por encima.
  const o = document.createElement('dialog'); o.id = 'lock'; o.setAttribute('aria-label', title); let v = '', msg = '';
  const draw = () => { o.innerHTML = `<h2>${title}</h2><p role="alert">${msg}</p><div class="dots">${[0, 1, 2, 3].map(i => `<i class="${i < v.length ? 'on' : ''}"></i>`).join('')}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => `<button data-k="${k}"${k === '' ? ' disabled' : ''}>${k}</button>`).join('')}</div>${onDone.cancel ? '<button class="btn g" data-k="x">Cancelar</button>' : ''}`; };
  o.onclick = async e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === undefined) return;
    if (k === 'x') return o.remove();
    v = k === '⌫' ? v.slice(0, -1) : v.length < 4 ? v + k : v; msg = ''; draw();
    if (v.length === 4) { const ok = await onDone(v, m => { msg = m; }); if (ok) o.remove(); else { v = ''; o.classList.add('bad'); setTimeout(() => { o.classList.remove('bad'); draw(); }, 350); } }
  };
  o.oncancel = e => { if (!onDone.cancel) e.preventDefault(); };
  o.onclose = () => { if (onDone.cancel) o.remove(); else if (o.isConnected && !o.open) o.showModal(); };
  // Si otro diálogo se abre con el bloqueo puesto, el bloqueo vuelve arriba.
  const top = new MutationObserver(ms => {
    if (!o.isConnected) return top.disconnect();
    if (ms.some(m => m.target !== o && m.target.open)) { o.close(); if (!o.open) o.showModal(); }
  });
  draw(); document.body.appendChild(o); o.showModal(); top.observe(document, { subtree: true, attributeFilter: ['open'] });
}
// Intentos fallidos guardados: cerrar y abrir la app no reinicia la espera.
const pinOk = async (v, h, say) => {
  const k = pinKey() + '_f', f = JSON.parse(localStorage.getItem(k) || '[0,0]');
  if (Date.now() < f[1]) { say(`Muchos intentos. Esperá ${Math.ceil((f[1] - Date.now()) / 1000)} s.`); return false; }
  if ((await sha(v)) === h) { localStorage.removeItem(k); return true; }
  if (++f[0] % 5 === 0) f[1] = Date.now() + 30000 * f[0] / 5; // 5 errores: 30 s, 10: 60 s...
  localStorage.setItem(k, JSON.stringify(f)); return false;
};
const lockNow = () => { const h = localStorage.getItem(pinKey()); if (h && !document.getElementById('lock')) pinPad('Ingresá tu PIN', (v, say) => pinOk(v, h, say)); };
function setPin() {
  const h = localStorage.getItem(pinKey());
  if (h) return pinPad('Ingresá tu PIN actual', Object.assign(async (v, say) => { if (!(await pinOk(v, h, say))) return false; localStorage.removeItem(pinKey()); toast('PIN desactivado'); render(); return true; }, { cancel: 1 }));
  ask('El PIN bloquea este espacio local y no cifra tus datos. Conservá una copia para poder recuperarlos si lo olvidás. ¿Activarlo?', 'Activar').then(y => y && pinPad('Elegí un PIN de 4 dígitos', Object.assign(async v => { localStorage.setItem(pinKey(), await sha(v)); toast('PIN activado ✓'); render(); return true; }, { cancel: 1 })));
}
lockNow();
document.addEventListener('visibilitychange', () => { if (document.hidden) lockNow(); });

window.tauroLockAccount = lockNow;
