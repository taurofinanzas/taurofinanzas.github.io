let KEY = window.TauroSync.key(); // copia local separada por cuenta; formato Android v2
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtS = (n, c) => { const a = Math.round(Math.abs(n) * 100) / 100; return (n < 0 ? '-' : '') + c + '\u00a0' + a.toLocaleString('es-AR', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const fmt = n => fmtS(n, mon === 'usd' ? 'US$' : '$'), fmtP = n => fmtS(n, '$'), fmtU = n => fmtS(n, 'US$'); // fmt sigue la moneda elegida arriba
const PAL = ['#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#f43f5e', '#6366f1', '#84cc16', '#a78bfa', '#fb923c'];
const DEFCATS = [['Comida', '🍔'], ['Transporte', '🚌'], ['Servicios', '💡'], ['Salud', '💊'], ['Ocio', '🎮'], ['Hogar', '🏠'], ['Ropa', '👕'], ['Otros', '🏷️']];
const INCATS = [['Sueldo / laboral', '💼'], ['Emprendimiento', '🚀'], ['Negocio', '🏪'], ['Personal', '🙋'], ['Otros ingresos', '💰']];
const inCat = ([name, emoji], i) => ({ id: 'in' + i, name, emoji, color: PAL[(i + 5) % PAL.length], in: 1 });

const fresh = () => ({
  v: 2,
  entities: [['Efectivo', '#34d399'], ['Mercado Pago', '#38bdf8'], ['Banco', '#a78bfa'], ['Tarjeta', '#fb7185']].map(([name, color]) => ({ id: uid(), name, color })),
  cats: [...DEFCATS.map(([name, emoji], i) => ({ id: uid(), name, emoji, color: PAL[i % PAL.length] })), ...INCATS.map(inCat)], inCats: 2,
  tx: [], cards: [], fijos: [], loans: [], goals: [], books: [], recs: [], inv: [], items: [], cajas: [],
});

// Completa campos nuevos: cuotas con lista de pagadas y bajas (tombstones) para sincronizar.
function norm(d) {
  const t = L.todayStr();
  d.cards.forEach(c => { c.paid ||= L.paidKs(c, t); });
  d.del ||= []; d.goals ||= []; d.books ||= []; d.recs ||= []; d.inv ||= []; d.items ||= []; d.cajas ||= [];
  for (const k of ['tx', 'cards', 'fijos', 'loans', 'cats', 'entities', 'books', 'goals', 'recs', 'inv', 'items', 'cajas']) for (const o of d[k] || []) { // un archivo o copia trucha no puede meter HTML en atributos
    if (o.id != null && !/^[\w.-]+$/.test(o.id)) o.id = uid();
    if (o.color != null && !/^#[0-9a-f]{3,8}$/i.test(o.color)) o.color = '#6b6190';
  }
  if (!d.inCats) { // una sola vez: categorías de ingreso para los datos viejos ("Sueldo" pasa a ser de ingreso)
    d.cats.forEach(c => { if (/^sueldo/i.test(c.name)) c.in = 1; });
    INCATS.forEach((x, i) => { if (!d.cats.some(c => c.in && c.name.split(' ')[0].toLowerCase() === x[0].split(' ')[0].toLowerCase())) d.cats.push(inCat(x, i)); });
    d.inCats = 1;
  }
  if (d.inCats < 2) { // una sola vez: antes un fijo vencido bajaba el saldo sin marcarlo; se marca para que el saldo cargado no cambie
    d.fijos.forEach(f => { f.paid ||= []; for (let m = f.start; m <= t.slice(0, 7); m = L.addMonths(m, 1)) if (L.fijoDate(f, m) <= t && !f.paid.includes(m)) f.paid.push(m); });
    d.inCats = 2;
  }
  return d;
}
function migrate(d) {
  if (d) window.TauroGuard.validate(d);
  if (!d) return norm(fresh());
  if (d.v === 2) return norm(d);
  const S2 = fresh(), r = d.rate || 1;
  const ars = (o, k = 'amount') => (o.cur === 'USD' ? o[k] * r : o[k]);
  if (d.entities?.length) S2.entities = d.entities.map((e, i) => ({ id: e.id || uid(), name: e.name, color: e.color || PAL[i % PAL.length] }));
  const catId = name => {
    if (!name) return '';
    let c = S2.cats.find(c => c.name.toLowerCase() === String(name).toLowerCase());
    if (!c) S2.cats.push(c = { id: uid(), name, emoji: '🏷️', color: PAL[S2.cats.length % PAL.length] });
    return c.id;
  };
  S2.tx = (d.tx || []).map(t => ({ id: t.id || uid(), type: t.type, amount: ars(t), date: t.date, entity: t.entity || '', cat: catId(t.cat), note: t.note || '' }));
  S2.cards = (d.cards || []).map(c => ({ id: c.id || uid(), desc: c.desc, entity: c.entity || '', total: ars(c, 'total'), n: c.n, first: c.first, day: c.day }));
  S2.loans = (d.loans || []).map(l => ({ id: l.id || uid(), person: l.person, dir: l.dir, amount: ars(l), date: l.date, note: l.note || '', pays: (l.pays || []).map(p => ({ date: p.date, amount: l.cur === 'USD' ? p.amount * r : p.amount })) }));
  return norm(S2);
}

let S;
try {
  const raw = localStorage.getItem(KEY);
  S = migrate(JSON.parse(raw || 'null'));
  if (raw) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} // norm no debe volver a marcar fijos otro día
} catch (e) { window.tauroStorageError = true; S = migrate(null); }
// Si algo no se pudo guardar, la pantalla vuelve a lo último que sí quedó en el equipo (ilegible = vuelve a bloquear).
const undo = () => { try { const raw = localStorage.getItem(KEY); if (raw) S = migrate(JSON.parse(raw)); } catch { window.tauroStorageError = true; } };
const save = (say = toast) => {
  if (window.tauroStorageError) return;
  try { window.TauroGuard.validate(S); localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { undo(); say(e?.name === 'QuotaExceededError' ? 'No se guardó: no queda espacio en este equipo. Liberá espacio y volvé a intentar.' : e?.message || 'No se guardó. Revisá los valores.'); return false; }
  if (typeof syncSoon === 'function') syncSoon(); window.avisos?.();
};
let tab = 'inicio', month = L.todayStr().slice(0, 7), filt = '', mon = localStorage.getItem('fin_mon') || 'ars', selDay = L.todayStr(), lastKey = '';
const TODAY = () => L.todayStr();

// vista de la cuenta actual (Personal = '', Negocio…) y filtrada por entidad (los préstamos y metas no tienen entidad)
let book = localStorage.getItem('fin_book') || '';
const pro = () => typeof isPro === 'function' && isPro(); // premium.js carga después
const BOOKED = ['tx', 'cards', 'fijos', 'loans', 'goals', 'cajas'];
const V = () => {
  const u = mon === 'usd', b = x => (x.book || '') === book, f = x => b(x) && !!ent(x.entity)?.usd === u && (!filt || x.entity === filt), r = dolHoy() || 1;
  const p = xs => xs.map(x => ent(x.entity)?.usd ? { ...x, entity: '' } : x).filter(f); // cuotas y fijos son siempre en pesos: los que quedaron en una cuenta en dólares se ven en pesos y sin cuenta
  if (u) return { ...S, tx: S.tx.filter(f).map(t => ({ ...t, amount: t.usd ?? t.amount / (t.rate || r) })), cards: p(S.cards), fijos: p(S.fijos), loans: [], goals: [] }; // modo dólares: montos en US$; lo demás es en pesos
  return { ...S, tx: S.tx.filter(f), cards: p(S.cards), fijos: p(S.fijos), loans: S.loans.filter(b), goals: S.goals.filter(b) };
};
const VB = () => { const f0 = filt; filt = ''; const v = V(); filt = f0; return v; }; // la cuenta actual sin el filtro por entidad, para saldos de cada una
const ent = id => S.entities.find(e => e.id === id);
const cat = id => id === 'cuotas' ? { name: 'Cuotas', emoji: '💳', color: '#fbbf24' } : S.cats.find(c => c.id === id) || { name: 'Sin categoría', emoji: '•', color: '#6b6190' };
const monthLabel = m => { const [y, mo] = m.split('-'); return new Date(y, mo - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const monthShort = m => { const [y, mo] = m.split('-'); return new Date(y, mo - 1, 1).toLocaleDateString('es-AR', { month: 'short' }).replace('.', ''); };
const fd = d => window.TauroGuard.displayDate(d); // 2026-12-10 -> 10/12/2026, 2026-12 -> 12/2026
const dayLabel = d => new Date(d + 'T00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const num = (n, cls = '') => `<b class="num ${cls}" data-n="${n}" style="--l:${fmt(n).length}">${fmt(n)}</b>`;

const ADD = '<path d="M12 5v14M5 12h14"/>';
// Íconos de línea para los segmentos; un emoji propio que no esté acá se muestra tal cual.
const ICO = {
  '🍔': '<path d="M4 11a8 7 0 0 1 16 0zM3 15h18M5 15l1 3h12l1-3"/>', '🚌': '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8.5" cy="14.5" r=".6"/><circle cx="15.5" cy="14.5" r=".6"/>',
  '💡': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', '💊': '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="M9.6 7.4l5 5"/>',
  '🎮': '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v4M5 12h4M16 11h.01M18 13h.01"/>', '🏠': '<path d="M3 11l9-8 9 8v10H3z"/><path d="M10 21v-6h4v6"/>',
  '👕': '<path d="M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>', '💼': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  '🏷️': '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>', '💳': '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
  '🤝': '<circle cx="12" cy="6" r="3.5"/><path d="M3 15h4l4 2h4a1.5 1.5 0 0 1 0 3h-5"/><path d="M3 20h3l5 2 9-4a1.8 1.8 0 0 0-2-3l-3 1.5"/>', '📈': '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>', '🏦': '<path d="M3 10l9-6 9 6z"/><path d="M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>', '🛒': '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l3 12h11l2-8H6"/>', '⚙️': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  '🎯': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', '🧾': '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
};
const ico = e => ICO[e] ? `<svg class="si" viewBox="0 0 24 24">${ICO[e]}</svg>` : esc(e);
const TABS = [
  ['inicio', 'Inicio', '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'],
  ['cal', 'Calendario', '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>'],
  ['stats', 'Gráficos', '<path d="M6 20V11M12 20V4M18 20v-6"/>'],
  ['comp', 'Cuotas', '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>'],
  ['mas', 'Más', '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'],
];

/* ---------- formularios ---------- */
const upsert = (arr, o) => { o.updatedAt = Date.now(); if (BOOKED.some(k => S[k] === arr)) o.book = byId(arr, o.id)?.book ?? book; const i = arr.findIndex(x => x.id === o.id), col = Object.keys(S).find(k => S[k] === arr), next = [...arr]; i < 0 ? next.push(o) : (next[i] = o); if (col) window.TauroGuard.validate({ ...S, [col]: next }); i < 0 ? arr.push(o) : (arr[i] = o); };
const ask = (msg, okLabel = 'Borrar', noLabel = 'Cancelar') => new Promise(res => {
  const d = document.getElementById('ask'), b = d.querySelector('[value=ok]');
  d.querySelector('p').textContent = msg; d.querySelector('[value=no]').textContent = noLabel; b.textContent = okLabel; b.className = okLabel === 'Borrar' ? 'btn red' : 'btn';
  d.onclose = () => res(d.returnValue === 'ok');
  d.returnValue = ''; d.showModal();
});
let toastT;
const FRASES = ['¡Liberado, papá! 🎉', '¡Una deuda menos, qué alivio! 🧉', '¡Sos un crack, terminaste de pagar! 🏆', '¡Se terminó, a festejar con un asado! 🥩'];
const festejo = () => {
  toast(FRASES[Math.floor(Math.random() * FRASES.length)]);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('span');
    s.className = 'conf'; s.textContent = ['🎉', '💸', '✨', '🧉'][i % 4];
    s.style.cssText = `left:${Math.random() * 100}vw;animation-delay:${Math.random() * .4}s;animation-duration:${1.4 + Math.random()}s`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 2800);
  }
};
const toast = msg => { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3500); };
const msgBorrar = t => `¿Borrar ${(t.note || '').trim() || cat(t.cat).name}${document.documentElement.classList.contains('priv') ? '' : ' de ' + (t.usd ? fmtU(t.usd) : fmtP(t.amount))} del ${fd(t.date)}?`;
const remove = (arr, id, msg, also) => {
  const k = Object.keys(S).find(k => S[k] === arr); // la sincronización pudo reemplazar S con el cartel abierto
  ask(msg || '¿Borrar?').then(ok => { if (!ok) return; S[k] = S[k].filter(x => x.id !== id); S.del.push({ id, at: Date.now() }); also?.(); save(); render(); });
  return 'noren';
};
// Movimientos que genera la app desde cuotas y fijos: siempre en pesos, así que nunca van a una cuenta en dólares.
const addTx = t => upsert(S.tx, ent(t.entity)?.usd ? { ...t, entity: '' } : t);
const dropTx = f => { S.del.push(...S.tx.filter(f).map(t => ({ id: t.id, at: Date.now() }))); S.tx = S.tx.filter(t => !f(t)); };
// Un pase entre cuentas son dos movimientos sin vínculo guardado: la otra parte se reconoce por las notas que escribe fMove.
const delTx = t => {
  if (!t.adj || !/^(Pasé a|Vino de) /.test(t.note)) return remove(S.tx, t.id, msgBorrar(t));
  const nota = (x, y) => (x.type === 'out' ? 'Pasé a ' : 'Vino de ') + ent(y.entity)?.name;
  const par = S.tx.filter(x => x.adj && x.type !== t.type && x.date === t.date && x.amount === t.amount && x.usd === t.usd && (x.book || '') === (t.book || '') && t.note === nota(t, x) && x.note === nota(x, t));
  // varios pases iguales entre las mismas cuentas son intercambiables; si las cuentas no coinciden, no se adivina
  if (par.length && par.every(x => x.entity === par[0].entity)) return remove(S.tx, t.id, `${msgBorrar(t)} Es un pase entre cuentas: se borran las dos partes, la de ${ent(t.entity).name} y la de ${ent(par[0].entity).name}.`, () => dropTx(x => x.id === par[0].id));
  return remove(S.tx, t.id, msgBorrar(t) + ' Esto es la mitad de un pase entre cuentas: borrá también la otra o el total no va a cerrar.');
};
const delFijo = id => {
  ask('¿Borrar este gasto fijo?').then(async ok => {
    if (!ok) return;
    const past = () => L.fijoPast(byId(S.fijos, id), TODAY());
    if (byId(S.fijos, id) && past().length && !await ask('¿Qué hacemos con los meses que ya marcaste como pagados? Si los conservás, tu saldo no cambia.', 'Borrar todo', 'Conservarlos') && byId(S.fijos, id)) past().forEach(addTx);
    S.fijos = S.fijos.filter(x => x.id !== id); S.del.push({ id, at: Date.now() }); save(); render();
  });
  return 'noren';
};
// Entidades (bancos, billeteras, tarjetas) en chips con alta y edición sin salir del formulario.
const entChips = (sel, none, ars) => `<label><input type="radio" name="entity" value=""${sel ? '' : ' checked'}><span>${none}</span></label>`
  + S.entities.filter(e => !ars || !e.usd || e.id === sel).map(e => `<label style="--c:${esc(e.color)}"><input type="radio" name="entity" value="${esc(e.id)}"${e.id === sel ? ' checked' : ''}><span>${esc(e.name)}</span></label>`).join('')
  + '<button type="button" class="cadd" data-en>＋ Nueva</button><button type="button" class="cadd" data-ee aria-label="Editar la entidad elegida">✎ Editar</button>';
// ars: solo cuentas en pesos (más la ya elegida, para no cambiarla sin avisar)
const entField = (sel, l, none = '—', ars = '') => ({ html: `<label id="entl">${l}</label><div id="ewrap" data-none="${none}" data-ars="${ars}"><div class="chips cats" id="ech">${entChips(sel, none, ars)}</div><div class="cnew" id="enew" hidden><input id="enom" placeholder="Nombre (Galicia, Ualá, Visa…)" aria-label="Nombre de la entidad" autocomplete="off"><button type="button" class="btn" data-eok>OK</button></div></div>` });
function entWire(f) {
  const w = f.querySelector('#ewrap'), box = w.querySelector('#enew'), nom = w.querySelector('#enom');
  let ed = null;
  const ok = () => {
    const name = nom.value.trim(); if (!name) return nom.focus();
    if (S.entities.some(x => x !== ed && x.name.trim().toLowerCase() === name.toLowerCase())) return toast(`Ya tenés "${name}". Usá esa o poné otro nombre.`);
    const e = ed || { id: uid(), color: PAL[S.entities.length % PAL.length] };
    e.name = name; if (!ed) S.entities.push(e); if (save() === false) return;
    w.querySelector('#ech').innerHTML = entChips(e.id, w.dataset.none, w.dataset.ars); box.hidden = true;
  };
  w.onclick = e => {
    const b = e.target.closest('[data-en],[data-ee],[data-eok]'); if (!b) return;
    if (b.dataset.eok != null) return ok();
    ed = b.dataset.ee != null ? S.entities.find(x => x.id === f.entity.value) : null;
    if (b.dataset.ee != null && !ed) return toast('Tocá una entidad y después Editar.');
    nom.value = ed?.name || ''; box.hidden = false; nom.focus();
  };
  nom.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
}
// Monto con puntos de miles mientras se escribe: "12500,5" -> "12.500,5" (se permite "-" adelante para sacar plata)
const fmtIn = s => { const neg = /^\s*-/.test(s), [e, ...d] = s.replace(/[^\d,]/g, '').split(','); return (neg ? '-' : '') + (e ? (+e).toLocaleString('es-AR') : '') + (d.length ? ',' + d.join('').slice(0, 2) : ''); };
const parseIn = s => +s.replace(/\./g, '').replace(',', '.');
console.assert(fmtIn('12500,555') === '12.500,55' && parseIn('12.500,5') === 12500.5 && parseIn(fmtIn('-350000')) === -350000, 'fmtIn/parseIn');
// Categorías en chips (las más usadas primero) con alta y edición sin salir del formulario.
const catChips = sel => {
  const uso = {}; S.tx.forEach(x => uso[x.cat] = (uso[x.cat] || 0) + 1);
  const r = (k, l, a = '') => `<label${a}><input type="radio" name="cat" value="${esc(k)}"${k === (sel || '') ? ' checked' : ''}><span>${l}</span></label>`;
  return r('', 'Sin categoría') + [...S.cats].sort((a, b) => (uso[b.id] || 0) - (uso[a.id] || 0)).map(c => r(c.id, `${ico(c.emoji)} ${esc(c.name)}`, ` data-k="${c.in ? 'in' : 'out'}" style="--c:${esc(c.color)}"`)).join('')
    + '<button type="button" class="cadd" data-cn>＋ Nueva</button><button type="button" class="cadd" data-ce aria-label="Editar la categoría elegida">✎ Editar</button>';
};
const catField = sel => ({ html: `<label>Categoría</label><div id="cwrap"><div class="chips cats" id="cch">${catChips(sel)}</div><div class="cnew" id="cnew" hidden><input id="cemo" maxlength="8" placeholder="🏷️" aria-label="Emoji"><input id="cnom" placeholder="Nombre (gym, mascota…)" aria-label="Nombre de la categoría" autocomplete="off"><button type="button" class="btn" data-cok>OK</button></div></div>` });
// kind(): 'in' u 'out' según el tipo elegido; refresh(): volver a filtrar los chips.
function catWire(f, kind, refresh) {
  const w = f.querySelector('#cwrap'), box = w.querySelector('#cnew'), emo = w.querySelector('#cemo'), nom = w.querySelector('#cnom');
  let ed = null;
  const ok = () => {
    const name = nom.value.trim(); if (!name) return nom.focus();
    const c = ed || { id: uid(), color: PAL[S.cats.length % PAL.length], in: kind() === 'in' ? 1 : 0 };
    Object.assign(c, { name, emoji: emo.value.trim() || '🏷️' }); if (!ed) S.cats.push(c); if (save() === false) return;
    w.querySelector('#cch').innerHTML = catChips(c.id); box.hidden = true; refresh();
  };
  w.onclick = e => {
    const b = e.target.closest('[data-cn],[data-ce],[data-cok]'); if (!b) return;
    if (b.dataset.cok != null) return ok();
    ed = b.dataset.ce != null ? S.cats.find(c => c.id === f.cat.value) : null;
    if (b.dataset.ce != null && !ed) return toast('Tocá una categoría y después Editar.');
    emo.value = ed?.emoji || ''; nom.value = ed?.name || ''; box.hidden = false; nom.focus();
  };
  nom.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
}

// Preferencias recuperables: nunca se usa para reemplazar la copia financiera.
function readPreference(key, fallback, valid) {
  try { const v=JSON.parse(localStorage.getItem(key)); return valid(v)?v:fallback; } catch { return fallback; }
}
const prefObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
function labelForm(f) {
  [...f.querySelectorAll('label')].filter(l=>!l.querySelector('input,select,textarea')&&!l.htmlFor).forEach((l,i)=>{const group=l.nextElementSibling;if(group?.querySelector('input[type=radio]')){l.id ||= 'tauro-group-'+i;group.setAttribute('role','radiogroup');group.setAttribute('aria-labelledby',l.id);}});
  [...f.querySelectorAll('input,select,textarea')].forEach((el,i)=>{
    el.id ||= 'tauro-field-'+i;
    if(el.type==='hidden'||el.labels?.length||el.hasAttribute('aria-label'))return;
    let label=el.previousElementSibling;
    if(label?.tagName==='LABEL'){label.htmlFor=el.id;return;}
    label=el.parentElement?.previousElementSibling;
    if(label?.tagName==='LABEL'&&!label.querySelector('input,select,textarea')){label.htmlFor=el.id;return;}
    label=el.parentElement?.querySelector('label');
    if(label&&!label.querySelector('input,select,textarea')){label.htmlFor=el.id;return;}
    el.setAttribute('aria-label',el.placeholder||el.name||'Dato');
  });
}

function form(title, fields, vals, ok) {
  fields = window.TauroCaptureParser.amountFirst(fields);
  const formOwner = window.TauroSync?.identity?.() || 'local', formBook = book;
  const d = document.getElementById('dlg'), f = document.getElementById('frm');
  f.innerHTML = `<h3>${esc(title)}</h3>` + fields.map(x => {
    if (x.html) return x.html;
    const v = vals[x.n] ?? '';
    const input = x.ta
      ? `<textarea name="${x.n}" rows="5" placeholder="${esc(x.ph || '')}">${esc(v)}</textarea>`
      : x.opts
      ?`<select name="${x.n}">${x.opts.map(([k, l]) => `<option value="${esc(k)}"${k == v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : x.m ? `<input name="${x.n}" data-m inputmode="decimal" autocomplete="off" pattern="-?[0-9.]*[0-9](,[0-9]{0,2})?" placeholder="0" value="${v === '' ? '' : fmtIn(String(v).replace('.', ','))}"${x.req ? ' required' : ''}>`
      : `<input name="${x.n}" type="${x.t || 'text'}" value="${esc(v)}"${x.step ? ` step="${x.step}" min="0"` : ''}${x.req ? ' required' : ''}${x.t === 'number' ? ' inputmode="numeric"' : ''}>`;
    return `<label>${esc(x.l)}</label>${input}`;
  }).join('') + '<div class="acts"><button class="btn g" value="no" formnovalidate>Cancelar</button><button class="btn" value="ok">Guardar</button></div>';
  labelForm(f);
  const formError = message => { let p=f.querySelector('[data-form-error]'); if(!p){p=document.createElement('p');p.dataset.formError='1';p.setAttribute('role','alert');f.querySelector('.acts').before(p);}p.textContent=message;toast(message); };
  f.onchange = null; // #frm es siempre el mismo: lo que agregue cada formulario va en oninput/onchange, para que no siga vivo en el siguiente
  f.oninput = e => { if (e.target.dataset.m != null) e.target.value = fmtIn(e.target.value); };
  f.onsubmit = e => { if (e.submitter?.value === 'ok') { if (formOwner !== (window.TauroSync?.identity?.() || 'local') || formBook !== book) { e.preventDefault(); document.getElementById('dlg').close(); return toast('Cambió la cuenta. Volvé a abrir el formulario.'); } const d = Object.fromEntries(new FormData(f)); fields.forEach(x => { if (x.m && d[x.n]) d[x.n] = parseIn(d[x.n]); }); e.preventDefault(); if(window.tauroStorageError)return formError('Recuperá la copia local antes de guardar.'); let done; try { done = ok(d); if(done===false)return; } catch(error) { formError(error.message || 'Revisá los valores antes de guardar.'); return; } if (save(formError) === false) return render(); render(); document.getElementById('dlg').close(); if (typeof done === 'function') done(); } };
  d.showModal();
}

// los 3 gastos que más se repiten (misma categoría, medio de pago y detalle), con el monto del último
const frecuentes = tx => Object.values(tx.filter(x => x.type === 'out' && !x.adj).reduce((m, x) => { const k = [x.cat, x.entity, (x.note || '').trim().toLowerCase()].join('|'), a = m[k]; m[k] = { ...(a && a.date > x.date ? a : x), veces: (a?.veces || 0) + 1 }; return m; }, {})).filter(x => x.veces > 1).sort((a, b) => b.veces - a.veces || b.date.localeCompare(a.date)).slice(0, 3);

function fTx(t = {}) {
  const ult = t.id ? {} : readPreference('fin_ult', {}, v=>prefObject(v)&&['cat','entity'].every(k=>v[k]==null||typeof v[k]==='string'||typeof v[k]==='number')); // última categoría y medio de pago, solo para nuevos
  const v = { type: 'out', date: tab === 'cal' ? selDay : TODAY(), cur: mon, rate: localStorage.getItem('fin_dolar') || '', ...ult, ...Object.fromEntries(Object.entries(t).filter(([, x]) => x != null && x !== '')) };
  if (t.usd) Object.assign(v, { cur: 'usd', amount: t.usd });
  const radio = (n, k, l) => `<label><input type="radio" name="${n}" value="${esc(k)}"${k == (v[n] ?? '') ? ' checked' : ''}><span>${esc(l)}</span></label>`;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const quick = t.id || t.amount || t.usd ? [] : frecuentes(VB().tx);
  form(t.id ? 'Editar movimiento' : 'Nuevo movimiento', [
    { html: `${quick.length ? `<div class="chips quick" role="group" aria-label="Gastos frecuentes">${quick.map((q, i) => `<button type="button" data-q="${i}">${esc(q.note || cat(q.cat).name)} <b class="amt">${fmt(q.amount)}</b></button>`).join('')}</div>` : ''}<div class="monto"><span id="cursym">$</span><input name="amount" inputmode="decimal" autocomplete="off" autofocus required pattern="[0-9.]*[0-9](,[0-9]{0,2})?" placeholder="0" aria-label="Monto" value="${v.amount ? fmtIn(String(v.amount).replace('.', ',')) : ''}"><div class="seg">${radio('cur', 'ars', '$')}${radio('cur', 'usd', 'US$')}</div></div>
      <div class="seg">${radio('type', 'out', '💸 Gasto')}${radio('type', 'in', '💰 Ingreso')}</div>
      ${t.id ? '' : `<div class="seg" id="pagow">${radio('pago', '', '💵 De una')}${radio('pago', 'cuotas', '💳 En cuotas')}</div>`}<div id="ratew">` },
    { n: 'rate', l: 'Cotización ($ por cada US$)', m: 1 },
    { html: '</div>' },
    catField(v.cat),
    entField(v.entity, '¿Con qué pagaste?', 'No sé'),
    { html: `<label>Fecha</label><div class="fecha"><input name="date" type="date" required value="${esc(v.date)}"><button type="button" data-d="${TODAY()}">Hoy</button><button type="button" data-d="${L.dstr(y)}">Ayer</button></div>
      <details${t.note ? ' open' : ''}><summary>Más datos</summary>` },
    { n: 'note', l: 'Detalle' },
    { html: '</details>' },
  ], v, d => {
    const a = parseIn(d.amount), usd = d.cur === 'usd' && +d.rate > 0;
    if (d.cur === 'usd' && !usd) throw Error('Poné la cotización del dólar.');
    upsert(S.tx, { id: t.id || uid(), type: d.type, amount: usd ? a * d.rate : a, date: d.date, cat: d.cat, entity: d.entity, note: d.note, ...(t.adj && { adj: t.adj }), ...(t.id && t.caja && { caja: t.caja, pago: t.pago }), ...(usd && { usd: a, rate: +d.rate }) });
    if (usd) localStorage.setItem('fin_dolar', d.rate);
    if (!t.id) localStorage.setItem('fin_ult', JSON.stringify({ cat: d.cat, entity: d.entity }));
  });
  const f = document.getElementById('frm');
  f.amount.oninput = e => { e.target.value = fmtIn(e.target.value); };
  const verSel = () => f.querySelectorAll('.cats input:checked').forEach(i => { const l = i.parentElement, c = l.parentElement; c.scrollLeft = l.offsetLeft - c.offsetLeft - 40; });
  f.onclick = e => {
    const b = e.target.closest('[data-d]'); if (b) f.date.value = b.dataset.d;
    const q = quick[e.target.closest('[data-q]')?.dataset.q]; if (!q) return;
    f.type.value = 'out'; tipo(0); f.amount.value = fmtIn(String(Math.round(q.amount * 100) / 100).replace('.', ',')); f.note.value = q.note || '';
    for (const n of ['cat', 'entity']) f.querySelectorAll(`[name=${n}]`).forEach(i => { i.checked = i.value === (q[n] || ''); });
    tipo(0); verSel();
  };
  const tipo = reset => { // ingreso: solo categorías de ingreso; al cambiar de tipo se suelta la categoría del otro tipo
    const k = f.type.value, pw = document.getElementById('pagow'); if (pw) pw.hidden = k === 'in'; document.getElementById('entl').textContent = k === 'in' ? '¿Dónde entró la plata?' : '¿Con qué pagaste?';
    if (reset && f.querySelector(`[data-k]:not([data-k="${k}"]) input:checked`)) f.cat[0].checked = true; // RadioNodeList.value = '' no destilda en Chrome
    f.querySelectorAll('[data-k]').forEach(l => l.style.display = l.dataset.k === k || l.querySelector('input').checked ? '' : 'none');
  };
  f.type.forEach(x => x.onchange = () => tipo(1)); tipo(!t.id);
  if (!t.id) f.pago[1].onchange = () => { // en cuotas: pasa a la compra en cuotas con lo ya cargado (el monto es el contado)
    const c = S.cats.find(x => x.id === f.cat.value), a = parseIn(f.amount.value || '0');
    document.getElementById('dlg').close();
    fCard({ desc: f.note.value || c?.name || '', entity: f.entity.value, contado: f.cur.value === 'usd' ? a * (parseIn(f.rate.value || '0') || 0) : a });
  };
  const moneda = () => { const u = f.cur.value === 'usd'; document.getElementById('ratew').style.display = u ? '' : 'none'; document.getElementById('cursym').textContent = u ? 'US$' : '$'; };
  f.cur.forEach(x => x.onchange = moneda); moneda();
  f.onchange = e => { if (e.target.name === 'entity' && ent(e.target.value)?.usd) { f.cur.value = 'usd'; moneda(); } }; // cuenta en dólares: el gasto va en US$
  catWire(f, () => f.type.value, () => tipo(0)); entWire(f); verSel();
}

// Pegar notificación/mail (o recibirlo por "Compartir") -> movimiento sugerido para confirmar.
const suggest = text => {
  const p = L.parseText(text);
  if (!p) return toast('No encontré ningún monto con $ en ese texto.');
  setTimeout(() => fTx(p), 0);
};
const fPaste = () => form('Cargar desde notificación o mail', [
  { n: 'text', l: 'Pegá el texto (ej. "Pagaste $ 12.500 en Coto")', ta: 1, ph: 'Pagaste $ 12.500 en Coto' },
], {}, d => { if (!L.parseText(d.text)) throw Error('No encontré ningún monto con $ en ese texto.'); suggest(d.text); });

// Lectura de notificaciones (solo app Android, opcional): el servicio nativo guarda textos con "$" y acá se confirman.
const NOTIF = window.Capacitor?.Plugins?.Notif;
// En Android la WebView no descarga archivos: se abre "Compartir" (Drive, mail, WhatsApp…).
const bajar = (name, mime, text, title) => window.Capacitor?.isNativePlatform?.() ? NOTIF.share({ name, mime, text, title }).catch(() => toast('No se pudo abrir Compartir.'))
  : Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name }).click();
const notifQ = () => readPreference('fin_notif', [], v=>Array.isArray(v)&&v.every(x=>typeof x==='string'));
const setNotifQ = q => localStorage.setItem('fin_notif', JSON.stringify([...new Set(q)].slice(-50)));
const pullNotif = () => NOTIF?.take().then(r => { if (r.list?.length) { setNotifQ([...notifQ(), ...r.list.map(x => x.text)]); render(); } }).catch(() => {});
let notifOn = false;
const notifCheck = () => NOTIF?.status().then(r => { if (r.on !== notifOn) { notifOn = r.on; render(); } if (r.on) pullNotif(); }).catch(() => {});
// Aviso destacado que exige Google Play antes de pedir el acceso (va en el diálogo, antes de abrir Ajustes).
const NOTIF_AVISO = `Leer tus avisos de pagos (opcional)

Tauro Finanzas lee las notificaciones que traen un monto en $ (Mercado Pago, bancos, billeteras) para proponerte cargar ese gasto o ingreso.

• No lee chats, mails ni redes sociales: esas notificaciones se ignoran.
• El texto queda solo en tu celular hasta que lo revisás; después se borra.
• Nunca se envía a nosotros ni a terceros, y no se usa para publicidad.
• Nada se guarda sin tu OK.
• Lo podés desactivar cuando quieras en Ajustes de Android.

Si aceptás, se abre Ajustes de Android: activá "Tauro Finanzas".`;
const notifCard = (on = notifOn) => NOTIF ? `<h2>Notificaciones de pagos</h2><div class="card"><small>${on
  ? 'Activado. Cuando Mercado Pago, tu banco o una billetera te avisa un pago con un monto en $, la app te lo propone para que lo confirmes. Chats, mails y redes se ignoran. El texto queda solo en tu celular hasta que lo revisás, no se envía a nadie ni se usa para publicidad. Podés desactivarlo cuando quieras.'
  : 'Opcional. Si lo activás, la app lee las notificaciones que traen un monto en $ (Mercado Pago, bancos, billeteras) y te propone cargarlas sin copiar y pegar. No lee chats, mails ni redes. Todo queda en tu celular, no se envía a nadie ni se usa para publicidad, y nada se guarda sin tu OK.'}</small><div class="acts"><button class="btn${on ? ' g' : ''}" data-a="notif">${on ? 'Desactivar en Ajustes de Android' : 'Activar'}</button></div></div>` : '';

// "Me olvidé": anotar algo de otro día, o decir cuánta plata tenés de verdad y que la app cree el ajuste.
const fForgot = () => {
  form('Me olvidé de algo', [
    { n: 'how', l: '¿Qué pasó?', opts: [['past', 'Me olvidé de anotar un gasto o ingreso'], ['fix', 'La plata que tengo no coincide con la app']] },
    { html: '<div id="fixf">' },
    { n: 'entity', l: '¿En qué cuenta o billetera?', opts: [...(mon === 'usd' ? [] : [['', 'Todo junto']]), ...S.entities.filter(e => !!e.usd === (mon === 'usd')).map(e => [e.id, e.name])] },
    { n: 'real', l: `¿Cuánta plata tenés hoy ahí? (${mon === 'usd' ? 'US$' : '$'})`, m: 1 },
    { html: '<small class="mut">La app anota la diferencia como "Ajuste de saldo". No cuenta como ingreso ni como gasto.</small></div>' },
  ], { how: 'past' }, d => {
    if (d.how === 'past') { const y = new Date(); y.setDate(y.getDate() - 1); return setTimeout(() => fTx({ date: L.dstr(y), note: '' }), 0); }
    if (d.real === '') throw Error('Poné cuánta plata tenés hoy.');
    if (mon === 'usd' && !d.entity) throw Error('Primero agregá una cuenta en dólares.'); // sin cuenta, el ajuste iría a pesos
    const diff = Math.round((d.real - L.balance(VB(), TODAY(), d.entity)) * 100) / 100;
    if (!diff) return toast('Tu saldo ya coincide.'), false;
    const r = dolHoy() || 1, u = mon === 'usd' ? { usd: Math.abs(diff), rate: r } : {}; // en dólares el ajuste se guarda en US$
    upsert(S.tx, { id: uid(), type: diff > 0 ? 'in' : 'out', amount: Math.abs(diff) * (u.rate || 1), date: TODAY(), cat: '', entity: d.entity, note: 'Ajuste de saldo', adj: 1, ...u });
    return () => toast(`Listo: ajusté ${fmt(diff)} para que cierre.`);
  });
  const g = document.getElementById('frm'), sh = () => { document.getElementById('fixf').hidden = g.how.value !== 'fix'; };
  g.how.onchange = sh; sh();
};

const fCard = (c = {}) => {
  const today = TODAY(), paid = c.id ? L.paidKs(c, today) : [], pend = c.id ? c.n - paid.length : (c.pend ?? '');
  form(c.id ? 'Editar compra en cuotas' : 'Nueva compra en cuotas', [
    { n: 'desc', l: '¿Qué compraste? (ej. Televisor)', req: 1 },
    entField(!c.id && ent(c.entity)?.usd ? '' : c.entity, 'Tarjeta / entidad', '—', 1),
    { n: 'contado', l: '¿Cuánto salía de contado? ($)', m: 1 },
    { n: 'n', l: 'Cantidad total de cuotas', t: 'number', step: '1', req: 1 },
    { n: 'cuota', l: 'Valor de cada cuota ($)', m: 1 },
    { n: 'total', l: 'O el total que terminás pagando ($)', m: 1 },
    { html: '<div id="calc"></div>' },
    { n: 'pend', l: 'Cuotas que te faltan pagar', t: 'number', step: '1', req: 1 },
    { n: 'day', l: 'Día de vencimiento', t: 'number', step: '1', req: 1 },
    ...(!c.id ? [{ n: 'next', l: 'Próxima cuota pendiente (opcional: elegí mes y día)', t: 'date' },
      { html: '<div id="yaf">' },
      { n: 'ya', l: 'Las cuotas que ya pagaste, ¿ya están descontadas de tu saldo?', opts: [['si', 'Sí, mi saldo ya las tiene en cuenta'], ['no', 'No, descontalas ahora']] },
      { html: '</div>' }] : []),
  ], { n: 12, day: 10, ...c, cuota: c.id ? Math.round(c.total / c.n * 100) / 100 : (c.cuota ?? ''), pend }, d => {
    if (!(+d.total > 0)) throw Error('Poné el valor de la cuota o el total.');
    const n = Math.max(1, Math.round(+d.n)), p = Math.min(n, Math.max(0, Math.round(+d.pend))), day = Math.min(31, Math.max(1, Math.round(+d.day)));
    const cur = today.slice(0, 7), next = d.next ? d.next.slice(0, 7) : (L.clampDay(cur, day) >= today ? cur : L.addMonths(cur, 1)); // próxima cuota
    const old = c.id && (byId(S.cards, c.id) || c), kept = old ? L.paidKs(old, today).filter(k => k <= n) : [], keep = old && p === n - kept.length; // al editar no se corre el calendario, salvo que cambien las pendientes
    const card = { id: c.id || uid(), desc: d.desc, entity: d.entity, total: +d.total, contado: +d.contado || 0, n, first: keep ? old.first : L.addMonths(next, p - n), day, paid: keep ? kept : Array.from({ length: n - p }, (_, k) => k + 1) };
    upsert(S.cards, card);
    if (!c.id && d.ya === 'si') { // compensa lo ya descontado; las pagadas por adelantado, el día en que vencen
      // shortcut: si después se corrige el monto o la cuenta de la compra, el ajuste no se recalcula; hacerlo si alguien lo reporta
      const qs = L.cuotas(card).filter(q => q.k <= n - p), past = qs.filter(q => q.date <= today);
      for (const q of [{ k: 'ya', date: today, amount: Math.round(past.reduce((a, q) => a + q.amount, 0) * 100) / 100 }, ...qs.filter(q => q.date > today)])
        if (q.amount) addTx({ id: `${card.id}-${q.k}`, type: 'in', amount: q.amount, date: q.date, cat: '', entity: card.entity, note: 'Ajuste de saldo', adj: 1 });
    }
  });
  let fija, tocoPend;
  const f = document.getElementById('frm'), calc = e => {
    if (e?.target === f.next && f.next?.value) f.day.value = +f.next.value.slice(-2);
    if (e?.target === f.pend) tocoPend = 1;
    if (c.id && e?.target === f.n && !tocoPend) { const t = Math.round(+f.n.value); f.pend.value = t > 0 ? t - paid.filter(k => k <= t).length : ''; }
    if (!c.id) document.getElementById('yaf').hidden = !f.pend.value || +f.pend.value >= +f.n.value;
    // cuota y total se completan solos: la gente suele saber uno de los dos
    const nn = Math.max(1, Math.round(+f.n.value || 1)), fx = v => v ? fmtIn(String(Math.round(v * 100) / 100).replace('.', ',')) : '';
    // al cambiar la cantidad queda fijo el último monto que escribió la persona
    fija ??= f.total.value ? 'total' : 'cuota';
    if (e?.target === f.cuota) fija = 'cuota'; else if (e?.target === f.total) fija = 'total';
    if (e && [f.n, f.cuota, f.total].includes(e.target)) {
      if (fija === 'cuota') f.total.value = fx(parseIn(f.cuota.value || '0') * nn);
      else f.cuota.value = fx(parseIn(f.total.value || '0') / nn);
    }
    const ct = parseIn(f.contado.value || '0'), tot = parseIn(f.total.value || '0'), n = Math.max(1, Math.round(+f.n.value || 1)), r = L.recargo(ct, tot, n);
    if (!tot) return document.getElementById('calc').innerHTML = '';
    const rounding = Math.round(tot*100)%n ? '<br>Los centavos se distribuyen entre las cuotas para respetar el total.' : '';
    const pc = Math.round(r.pct * 10) / 10, cmp = ct > 0 ? `<br>De una: <b>${fmtP(ct)}</b>${n > 3 ? `<br>En 3 sin interés: 3 de <b>${fmtP(ct / 3)}</b> (si te lo ofrecen)` : ''}<br>En ${n} cuotas: ${n} de <b>${fmtP(r.cuota)}</b> = ${fmtP(tot)}<br>`
      + (pc < 0 ? '<span class="out">El total es menor que el contado: revisá los montos.</span>' : pc < 1 ? '<span class="in">Sin interés: te conviene en cuotas, la inflación las va achicando.</span>' : `<span class="out">Pagás ${fmtP(r.extra)} de más: un ${pc}% más caro.</span> Si tenés la plata, conviene de contado o buscar cuotas sin interés.`) : '';
    document.getElementById('calc').innerHTML = `<div class="card" style="margin:8px 0"><small><b>${n} cuotas de ${rounding ? '≈ ' : ''}${fmtP(r.cuota)}</b>${rounding}${cmp}</small></div>`;
  };
  const conPuntos = f.oninput; f.oninput = e => { conPuntos(e); calc(e); }; calc();
};

const fFijo = (f = {}) => { form(f.id ? 'Editar fijo mensual' : 'Nuevo fijo mensual', [
  { n: 'type', l: 'Tipo', opts: [['out', 'Gasto o vencimiento (alquiler, luz, Netflix…)'], ['in', 'Ingreso (sueldo, jubilación…)']] },
  { n: 'desc', l: 'Nombre', req: 1 },
  { n: 'amount', l: 'Monto mensual ($)', m: 1, req: 1 },
  { n: 'day', l: 'Día del mes', t: 'number', step: '1', req: 1 },
  { n: 'start', l: 'Desde (mes)', t: 'month', req: 1 },
  ...(f.id && f.start < TODAY().slice(0, 7) ? [{ n: 'desde', l: 'Si cambiás el monto o la cuenta, ¿desde cuándo vale?', opts: [['mes', 'Desde este mes (los meses ya pagados quedan como estaban)'], ['todo', 'Corregir también los meses anteriores']] }] : []),
  catField(f.cat),
  entField(f.entity, 'Se paga con', '—', 1),
], { type: 'out', day: 1, start: month, ...f }, d => {
  const old = byId(S.fijos, f.id) || f, id = f.id || uid(), cur = TODAY().slice(0, 7);
  const split = d.desde === 'mes' && (+d.amount !== old.amount || d.type !== old.type || d.entity !== (old.entity || ''));
  const start = split && d.start < cur ? cur : d.start;
  const back = t => t.id.startsWith(id + '-') && t.id.slice(id.length + 1) >= start, sep = S.tx.filter(back).map(t => t.id.slice(id.length + 1)); // meses separados que el fijo vuelve a cubrir: ya estaban pagados
  upsert(S.fijos, { id, type: d.type, desc: d.desc, amount: +d.amount, day: Math.min(31, Math.max(1, Math.round(+d.day))), start, cat: d.cat, entity: d.entity, paid: [...new Set([...(old.paid || []).filter(m => !split || m >= start), ...sep])] });
  if (split) L.fijoPast({ ...old, start: d.start < cur ? d.start : old.start }, start + '-00').forEach(addTx); // los meses anteriores quedan con el monto viejo
  dropTx(back); // si el fijo vuelve a cubrir un mes separado, no contarlo dos veces
});
  const g = document.getElementById('frm'), tp = () => { // solo categorías del tipo elegido
    const k = g.type.value; if (g.querySelector(`[data-k]:not([data-k="${k}"]) input:checked`)) g.cat[0].checked = true;
    g.querySelectorAll('[data-k]').forEach(l => l.style.display = l.dataset.k === k ? '' : 'none');
  };
  g.type.onchange = tp; tp(); catWire(g, () => g.type.value, tp); entWire(g);
};

const fLoan = (l = {}) => form(l.id ? 'Editar préstamo o fiado' : 'Nuevo préstamo o fiado', [
  { n: 'person', l: 'Persona o cliente', req: 1 },
  { n: 'dir', l: 'Tipo', opts: [['me', 'Me debe (fiado o préstamo)'], ['owe', 'Yo le debo']] },
  { n: 'amount', l: 'Monto ($)', m: 1, req: 1 },
  { n: 'date', l: 'Fecha del préstamo', t: 'date', req: 1 },
  { n: 'due', l: '¿Cuándo se paga? (opcional: te aviso)', t: 'date' },
  { n: 'note', l: 'Nota' },
], { dir: 'me', date: TODAY(), ...l }, d => upsert(S.loans, { id: l.id || uid(), person: d.person, dir: d.dir, amount: +d.amount, date: d.date, due: d.due, note: d.note, pays: (byId(S.loans, l.id) || l).pays || [] }));

const fPay = l => form(`Pago · ${l.person}`, [
  { n: 'amount', l: `Monto ($) — falta ${fmt(L.loanBalance(l))}`, m: 1, req: 1 },
  { n: 'date', l: 'Fecha', t: 'date', req: 1 },
], { date: TODAY(), amount: L.loanBalance(l) }, d => {
  const x = byId(S.loans, l.id); // la sincronización pudo reemplazar S con el formulario abierto
  if (!x) throw Error('Este préstamo ya no existe: se borró desde otro equipo.');
  const b = L.loanBalance(x), a = Math.min(d.amount, b);
  if (!(a > 0)) throw Error('Poné un monto mayor a 0.');
  x.pays.push({ id: crypto.randomUUID(), date: d.date, amount: a }); x.updatedAt = Date.now();
  return () => { if (d.amount > b) toast('Pagaste de más: lo cerré con el saldo exacto.'); if (L.loanBalance(x) <= 0) festejo(); };
});

// Recordatorio propio (sin monto): "llamar al contador", "renovar el seguro"…
const fRec = (r = {}) => form(r.id ? 'Editar recordatorio' : 'Nuevo recordatorio', [
  { n: 'desc', l: '¿De qué te aviso?', req: 1 },
  { n: 'date', l: 'Día', t: 'date', req: 1 },
  { n: 'time', l: 'Hora', t: 'time', req: 1 },
  { n: 'rep', l: 'Repetir', opts: [['', 'Una sola vez'], ['m', 'Todos los meses']] },
], { date: selDay, time: '09:00', ...r }, d => upsert(S.recs, { id: r.id || uid(), desc: d.desc, date: d.date, time: d.time, rep: d.rep }));

// Configuración de avisos: cuántos días antes y a qué hora.
const aviso = () => ({ d: 1, h: 9, ...readPreference('fin_aviso', {}, v=>prefObject(v)&&Number.isInteger(v.d)&&v.d>=0&&v.d<=31&&Number.isInteger(v.h)&&v.h>=0&&v.h<=23) });
const fAviso = () => form('Avisos de vencimientos', [
  { n: 'd', l: '¿Cuándo te aviso?', opts: [['0', 'El mismo día'], ['1', '1 día antes'], ['2', '2 días antes'], ['3', '3 días antes'], ['7', '1 semana antes']] },
  { n: 'h', l: 'Hora del aviso', opts: Array.from({ length: 16 }, (_, i) => [String(i + 7), `${i + 7}:00`]) },
], aviso(), d => localStorage.setItem('fin_aviso', JSON.stringify({ d: +d.d, h: +d.h })));

// Google Calendar: abre el evento ya cargado (de día completo; los fijos se repiten todos los meses).
const gcalUrl = e => {
  const d = e.date.replace(/-/g, ''), n = new Date(e.date + 'T00:00'); n.setDate(n.getDate() + 1);
  const txt = e.kind === 'rec' ? e.label : `${e.label} · ${fmt(e.ars)}`;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(txt) + `&dates=${d}/${L.dstr(n).replace(/-/g, '')}&details=` + encodeURIComponent('Desde Tauro Finanzas') + (e.fijo || e.rep ? '&recur=' + encodeURIComponent('RRULE:FREQ=MONTHLY') : '');
};
// Archivo .ics con todo lo que vence en el próximo año, para importar en cualquier calendario.
const icsTxt = () => {
  const ev = L.upcoming(S, TODAY(), 365), st = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tauro Finanzas//ES', ...ev.flatMap((e, i) => {
    const n = new Date(e.date + 'T00:00'); n.setDate(n.getDate() + 1);
    return ['BEGIN:VEVENT', `UID:${e.date}-${i}@taurofinanzas`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${L.dstr(n).replace(/-/g, '')}`,
      `SUMMARY:${(e.kind === 'rec' ? e.label : `${e.label} · ${fmtP(e.ars)}`).replace(/[,;\\]/g, ' ')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio', 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'];
  }), 'END:VCALENDAR'].join('\r\n');
};

const SUG = ['Efectivo', 'Mercado Pago', 'Naranja X', 'Ualá', 'Brubank', 'Lemon', 'Personal Pay', 'Cuenta DNI', 'BBVA', 'Provincia', 'Galicia', 'Santander', 'Macro', 'Nación', 'ICBC'];
const fEnt = (e = {}) => { form(e.id ? 'Editar cuenta' : e.usd ? 'Nueva cuenta en dólares' : 'Nueva cuenta o billetera', [
  { n: 'name', l: 'Nombre (banco, billetera, tarjeta…)', req: 1 }, { html: `<datalist id="entsug">${SUG.filter(n => !S.entities.some(x => x.name.toLowerCase() === n.toLowerCase())).map(n => `<option value="${n}">`).join('')}</datalist>` }, { n: 'emoji', l: 'Emoji (opcional: tocá uno, escribí el tuyo o dejalo vacío)' }, { html: `<div class="emos">${['💳', '🏦', '💵', '🐷', '👛', '📱', '🧉', '🔥', '🚀', '😎'].map(x => `<button type="button" data-e="${x}">${x}</button>`).join('')}<button type="button" data-e="" aria-label="Sin emoji">✕</button></div>` }, { n: 'color', l: 'Color', t: 'color' },
], { color: PAL[S.entities.length % PAL.length], ...e }, d => { if (S.entities.some(x => x.id !== e.id && x.name.trim().toLowerCase() === d.name.trim().toLowerCase())) throw Error(`Ya tenés "${d.name.trim()}". Usá esa o poné otro nombre.`); upsert(S.entities, { id: e.id || uid(), name: d.name, emoji: d.emoji.trim(), color: d.color, ...(e.usd && { usd: 1 }) }); });
  const f = document.getElementById('frm'); f.name.setAttribute('list', 'entsug');
  f.querySelector('.emos').onclick = ev => { const b = ev.target.closest('[data-e]'); if (b) f.emoji.value = b.dataset.e; }; };

// Pasar plata entre cuentas: dos ajustes (sale de una, entra en otra), no cuenta como gasto ni ingreso.
const fMove = () => {
  if (S.entities.length < 2) return toast('Necesitás al menos dos cuentas. Agregalas en Ajustes.');
  const o = S.entities.map(e => [e.id, `${e.name} (${fmt(L.balance(VB(), TODAY(), e.id))})`]);
  const hayUsd = S.entities.some(e => e.usd);
  form('Pasar plata entre cuentas', [{ n: 'from', l: 'Sale de', opts: o }, { n: 'to', l: 'Entra en', opts: o }, { n: 'amount', l: hayUsd ? '¿Cuánto? (en US$ si una de las dos es en dólares)' : '¿Cuánto? ($)', m: 1, req: 1 }, ...(hayUsd ? [{ n: 'rate', l: 'Dólar a ($ por US$, solo si una es en dólares)', m: 1 }] : []), { n: 'date', l: 'Fecha', t: 'date' }],
    { from: S.entities[0].id, to: S.entities[1].id, date: TODAY(), rate: localStorage.getItem('fin_dolar') || '' }, d => {
      if (d.from === d.to) throw Error('Elegí dos cuentas distintas.');
      if (!(d.amount > 0)) throw Error('Poné cuánto pasaste.');
      const a = ent(d.from).name, b = ent(d.to).name, date = d.date || TODAY(), usd = ent(d.from).usd || ent(d.to).usd; // compra/venta de dólares: el monto va en US$
      if (usd && !(+d.rate > 0)) throw Error('Poné a cuánto está el dólar.');
      const u = usd ? { usd: +d.amount, rate: +d.rate } : {}, amount = usd ? d.amount * d.rate : d.amount;
      upsert(S.tx, { id: uid(), type: 'out', amount, date, cat: '', entity: d.from, note: `Pasé a ${b}`, adj: 1, ...u });
      upsert(S.tx, { id: uid(), type: 'in', amount, date, cat: '', entity: d.to, note: `Vino de ${a}`, adj: 1, ...u });
      if (usd) localStorage.setItem('fin_dolar', d.rate);
      toast(`Listo: ${usd ? `${fmtU(+d.amount)} (${fmtP(amount)})` : fmt(d.amount)} de ${a} a ${b}.`);
    });
};
const dolHoy = () => +localStorage.getItem('fin_dolar') || 0;
const usdTot = () => { const v = { tx: S.tx.filter(t => (t.book || '') === book) }; return S.entities.filter(e => e.usd).reduce((a, e) => a + L.usdBalance(v, TODAY(), e.id, dolHoy()), 0); };
const usdLine = () => S.entities.some(e => e.usd) ? `<p class="mut" style="margin:6px 0 0">💵 Tenés <b>${fmtU(usdTot())}</b>${dolHoy() ? ` ≈ <b>${fmtP(usdTot() * dolHoy())}</b> con el dólar a ${fmtP(dolHoy())}` : '. Poné la cotización del dólar para ver cuánto es en pesos.'}</p>` : '';
const cuentasCard = () => { const es = S.entities.filter(e => !!e.usd === (mon === 'usd')), v = VB(), r = dolHoy(), sel = id => filt === id ? ' style="border-color:var(--ac)" aria-current="true"' : '';
  if (!es.length) return '';
  return `<h2>👛 Tus cuentas · saldo previsto</h2><div class="card fade" style="--i:4">${es.length > 1 ? `<div class="row" data-a="filtent" data-id=""${sel('')}><div class="ic">👛</div><div class="m"><b>Todas</b></div><b class="num">${fmt(L.balance(v, TODAY()))}</b></div>` : ''}${es.map(e => { const b = L.balance(v, TODAY(), e.id); return `<div class="row" data-a="filtent" data-id="${esc(e.id)}"${sel(e.id)}><div class="ic" style="background:${e.color}33">${e.emoji ? ico(e.emoji) : e.usd ? '💵' : `<i style="width:14px;height:14px;border-radius:50%;background:${e.color}"></i>`}</div><div class="m"><b>${esc(e.name)}</b>${e.usd && r ? `<small>≈ ${fmtP(b * r)}</small>` : ''}</div><b class="num ${b < 0 ? 'out' : ''}">${fmt(b)}</b></div>`; }).join('')}${usdLine()}<div class="acts"><button class="btn" data-a="move">↔ Pasar plata</button><button class="btn g" data-a="forgot">✏️ Corregir saldo</button><button class="btn g" data-a="nent">+ Cuenta</button></div></div>`; };

const fGoal = (g = {}) => form(g.id ? 'Editar meta' : 'Nueva meta de ahorro', [
  { n: 'name', l: '¿Para qué ahorrás? (vacaciones, moto…)', req: 1 },
  { n: 'target', l: 'Cuánto necesitás ($)', m: 1, req: 1 },
], g, d => upsert(S.goals, { id: g.id || uid(), name: d.name, target: +d.target, saved: (byId(S.goals, g.id) || g).saved || 0 }));
const fAporte = g => form(`Aporte · ${g.name}`, [
  { n: 'amount', l: 'Cuánto guardaste ($). Si sacaste, poné un - adelante (ej. -5.000).', m: 1, req: 1 },
], {}, d => {
  const x = byId(S.goals, g.id); // la sincronización pudo reemplazar S con el formulario abierto
  if (!x) throw Error('Esta meta ya no existe: se borró desde otro equipo.');
  const was = x.saved, now = was + +d.amount;
  if (now < 0) throw Error('No podés retirar más de lo que tenés ahorrado.');
  upsert(S.goals, { ...x, saved: now });
  return () => { if (was < x.target && now >= x.target) festejo(); };
});
const fBook = () => form('Nueva cuenta', [{ n: 'name', l: 'Nombre (Negocio, Casa, Kiosco…)', req: 1 }], {}, d => upsert(S.books, { id: uid(), name: d.name }));
const fDolar = () => form('Cotización del dólar', [{ n: 'rate', l: '$ por cada US$', m: 1, req: 1 }], { rate: localStorage.getItem('fin_dolar') || '' }, d => localStorage.setItem('fin_dolar', d.rate));

const fCat = (c = {}) => form(c.id ? 'Editar categoría' : 'Nueva categoría', [
  { n: 'name', l: 'Nombre (mascota, gym, regalos…)', req: 1 }, { n: 'in', l: 'Es para', opts: [['', 'Gastos'], ['1', 'Ingresos (de dónde entra la plata)']] }, { n: 'emoji', l: 'Emoji' }, { n: 'color', l: 'Color', t: 'color' },
  { n: 'budget', l: 'Presupuesto mensual ($, opcional)', m: 1 },
], { emoji: '🏷️', color: PAL[S.cats.length % PAL.length], ...c, in: c.in ? '1' : '' }, d => upsert(S.cats, { id: c.id || uid(), name: d.name, in: d.in ? 1 : 0, emoji: d.emoji || '🏷️', color: d.color, budget: +d.budget || 0 }));

/* ---------- vistas ---------- */
const topbar = (withMonth = true) => `<div class="top"><div class="mon" role="group" aria-label="Moneda">${[['ars', 'Pesos'], ['usd', 'Dólares']].map(([k, l]) => `<button data-a="mon" data-id="${k}"${mon === k ? ' class="on" aria-pressed="true"' : ''}>${k === 'ars' ? '<i class="ar" aria-hidden="true"></i>' : '<i class="us" aria-hidden="true">$</i>'}${l}</button>`).join('')}</div>${withMonth ? `<div class="mnav"><button data-a="mm" data-id="-1" aria-label="Mes anterior">‹</button><span class="mn">${monthLabel(month)}</span><button data-a="mm" data-id="1" aria-label="Mes siguiente">›</button></div>` : '<b style="font-size:18px">Ajustes</b>'}
<div class="tsel">${bookSel()}<select data-a="filt" aria-label="¿Qué cuenta querés ver?"><option value="">Todas</option>${S.entities.filter(e => !!e.usd === (mon === 'usd')).map(e => `<option value="${e.id}"${e.id === filt ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></div></div>`;
const bookSel = () => `<select data-a="book" aria-label="Cuenta"><option value="">Personal</option>${S.books.map(b => `<option value="${b.id}"${b.id === book ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}<option value="+">＋ Nueva cuenta (Negocio…)</option></select>`;

const cobro = e => e.kind === 'in' || e.dir === 'me'; // plata que entra
const evRow = (e, i) => {
  const c = e.kind === 'prest' ? { name: 'Préstamo', emoji: '🤝', color: '#8b5cf6' } : e.kind === 'rec' ? { name: e.time || 'Recordatorio', emoji: '🔔', color: '#9d93c4' } : cat(e.cat), en = ent(e.ent);
  const tag = { cuota: '<span class="tag">cuota</span>', fijo: '<span class="tag f">fijo</span>' }[e.kind] || (e.fijo ? '<span class="tag f">fijo</span>' : '');
  const sign = cobro(e) ? '+' : '-', usd = e.id && S.tx.find(t => t.id === e.id)?.usd, dt = e.date || selDay;
  const g = e.id ? '' : `<button class="ib" data-a="gcal" data-id="${esc(JSON.stringify({ kind: e.kind, label: e.label, ars: e.ars, date: dt, fijo: e.fijo, rep: S.recs.find(r => r.id === e.rec)?.rep }))}" aria-label="Agregar a Google Calendar" title="Agregar a Google Calendar">📅</button>`;
  const pg = (id, on) => `<button class="pg${on ? ' on' : ''}" data-a="${e.card ? 'cpaid' : 'fpaid'}" data-id="${id}">${on ? '✓ ' : ''}${cobro(e) ? (on ? 'Cobrado' : 'Cobré') : (on ? 'Pagado' : 'Pagué')}</button>`;
  const btns = e.id ? (S.tx.find(t => t.id === e.id)?.adj ? '' : `<button class="ib" data-a="rtx" data-id="${e.id}" aria-label="Repetir hoy" title="Repetir hoy">↻</button>`) + `<button class="ib" data-a="etx" data-id="${e.id}" aria-label="Editar">✎</button><button class="ib" data-a="dtx" data-id="${e.id}" aria-label="Borrar">✕</button>`
    : e.card ? pg(`${e.card}|${e.k}`, e.paid) + g + `<button class="ib" data-a="ecard" data-id="${e.card}" aria-label="Editar cuota">✎</button>`
    : e.fijo ? pg(`${e.fijo}|${dt.slice(0, 7)}`, e.paid) + g + `<button class="ib" data-a="efijo" data-id="${e.fijo}" aria-label="Editar fijo">✎</button>`
    : e.loan ? `<button class="pg" data-a="pay" data-id="${e.loan}">${cobro(e) ? 'Me pagó' : 'Pagué'}</button>` + g
    : e.rec ? g + `<button class="ib" data-a="erec" data-id="${e.rec}" aria-label="Editar">✎</button><button class="ib" data-a="drec" data-id="${e.rec}" aria-label="Borrar">✕</button>` : '';
  return `<div class="row fade${e.paid ? ' done' : ''}" style="--i:${i}"><div class="ic" style="background:${c.color}33">${ico(c.emoji)}</div><div class="m"><b>${esc(e.label || c.name)}${tag}</b><small>${esc(c.name)}${en ? ' · ' + esc(en.name) : ''}${usd ? ' · US$ ' + usd.toLocaleString('es-AR') : ''}${e.date ? ' · ' + e.date.slice(8) + '/' + e.date.slice(5, 7) : ''}</small></div>${e.kind === 'rec' ? '' : `<span class="amt ${cobro(e) ? 'in' : e.kind}">${sign}${fmt(e.ars)}</span>`}${btns}</div>`;
};
const cap = s => s[0].toUpperCase() + s.slice(1);

function monthEvents(v) {
  const [y, m] = month.split('-').map(Number), n = new Date(y, m, 0).getDate(), out = [];
  for (let d = n; d >= 1; d--) for (const e of L.dayEvents(v, L.clampDay(month, d)).reverse()) out.push({ ...e, date: L.clampDay(month, d) });
  return out;
}

let dolBusy = false;
function traerDolares(blue) { // gratis, de dolarapi.com; se guarda para verlo sin internet
  if (dolBusy) return; dolBusy = true;
  fetch('https://dolarapi.com/v1/dolares').then(r => r.json()).then(l => {
    localStorage.setItem('fin_dolares', JSON.stringify({ t: Date.now(), l: l.filter(x => ['oficial', 'blue', 'bolsa', 'tarjeta'].includes(x.casa)).map(x => ({ casa: x.casa, compra: +x.compra || 0, venta: +x.venta || 0 })) }));
    const b = l.find(x => x.casa === 'blue'); if (blue && b) { localStorage.setItem('fin_dolar', b.venta); toast(`Dólar blue: ${fmt(b.venta)}`); }
    render();
  }).catch(() => blue && toast('No pude traer el dólar. Cargalo a mano.')).finally(() => { dolBusy = false; });
}
function dolarCard() {
  const d = readPreference('fin_dolares', null, v=>prefObject(v)&&Number.isFinite(v.t)&&Array.isArray(v.l)&&v.l.every(x=>prefObject(x)&&typeof x.casa==='string'&&Number.isFinite(x.compra)&&Number.isFinite(x.venta))), N = { oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', tarjeta: 'Tarjeta' };
  if (!d || Date.now() - d.t > 30 * 6e4) setTimeout(traerDolares, 0); // shortcut: refresca al entrar a Inicio; si falla, queda lo guardado
  if (!d) return '';
  return `<div class="card fade" style="--i:4"><b>💵 Dólar hoy</b> <small class="mut">· ${new Date(d.t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</small><div class="grid3" style="margin-top:6px">${d.l.map(x => `<div data-a="dusar" data-id="${x.venta}" title="Usar para gastos en dólares"><small>${N[x.casa]}</small><br><b class="num">${fmtP(x.venta)}</b>${x.compra ? `<br><small class="mut">compra ${fmtP(x.compra)}</small>` : ''}</div>`).join('')}</div><small class="mut">Tocá uno para usarlo en tus gastos en dólares. Fuente: <a href="https://dolarapi.com" target="_blank" rel="noopener" style="color:inherit">DolarApi.com</a> (precios de venta de cada mercado).</small></div>`;
}
function vInicio() {
  const v = V(), s = L.monthSummary(v, month), dt = L.debt(v, TODAY()), lt = L.loansTotals(v), ev = monthEvents(v).filter(e => !e.loan && !e.rec);
  const cur = month === TODAY().slice(0, 7), hm = new Date().toTimeString().slice(0, 5), atr = cur ? L.overdue(v, TODAY()) : [], up = L.upcoming(v, TODAY(), 7).filter(e => !(e.rec && e.date === TODAY() && e.time && e.time < hm)), tm = new Date(); tm.setDate(tm.getDate() + 1);
  const man = up.filter(e => e.date === L.dstr(tm));
  const left = s.inc ? Math.max(0, Math.min(100, s.net / s.inc * 100)) : 0;
  const nx = dt.next, dd = nx && Math.round((new Date(nx.date) - new Date(TODAY())) / 864e5);
  const extra = (cur && nx ? `<div class="card fade" style="--i:4" data-a="tab" data-id="comp"><b>💳 Te quedan ${fmt(dt.total)} en cuotas</b><br><small>Próxima: ${esc(nx.desc)} ${nx.k}/${nx.n} · ${fmt(nx.amount)} · ${dd < 0 ? '<span class="out">atrasada desde el ' + fd(nx.date).slice(0, 5) + '</span>' : dd === 0 ? '<span class="cuota">vence hoy</span>' : `vence el ${fd(nx.date).slice(0, 5)} (en ${dd} día${dd > 1 ? 's' : ''})`}</small></div>` : '') + (cur && man.length ? `<div class="card fade" style="--i:4;border-color:var(--cu)"><b>⏰ Para mañana</b><br><small>${man.map(e => e.rec ? esc(e.label) : `${cobro(e) ? 'Cobrás' : 'Vence'}: ${esc(e.label)} · ${fmt(e.ars)}`).join('<br>')}</small></div>` : '')
    + (cur ? `<div class="card fade" style="--i:4;display:flex;gap:14px;align-items:center"><div style="flex:1"><small>Proyección diaria</small><div class="v in">${num(L.dailyBudget(v, TODAY()))}</div><small>Estimación con ingresos y gastos previstos; puede incluir cobros pendientes.</small></div><svg class="ring" viewBox="0 0 42 42" aria-label="Te queda el ${Math.round(left)}% de lo que entró"><circle cx="21" cy="21" r="15.9155" stroke="var(--card2)"/><circle class="r" cx="21" cy="21" r="15.9155" stroke-dasharray="${left} ${100 - left}"/></svg></div>` : '')
    + (cur ? cuentasCard() : '')
    + (cur ? dolarCard() : '')
    + (atr.length ? `<details id="atr"${document.getElementById('atr')?.open ?? atr.length < 4 ? ' open' : ''}><summary>Atrasados o sin marcar (${atr.length})</summary><small class="mut">Los fijos y las cuotas cambian tu saldo recién cuando los marcás.</small>${atr.map(evRow).join('')}</details>` : '')
    + (cur && up.length ? `<h2>Próximos 7 días: pagos, cobros y avisos</h2>${up.map(evRow).join('')}` : '')
    + (notifQ().length ? `<div class="card fade" style="--i:5;border-color:var(--ac)"><b>🔔 ${notifQ().length} movimiento(s) detectado(s) en tus notificaciones</b><br><small>Revisalos uno por uno: nada se guarda sin tu OK.</small><div class="acts"><button class="btn" data-a="nrev">Revisar</button><button class="btn g" data-a="nskip">Descartar todos</button></div></div>` : '')
    + (NOTIF && !notifOn && !localStorage.getItem('fin_notif_no') ? `<div class="card fade" style="--i:5"><b>🔔 ¿Anotar tus pagos sin copiar y pegar?</b><br><small>La app puede leer los avisos de pago de Mercado Pago, tu banco o billetera (solo los que traen $) y proponerte cargarlos. Opcional.</small><div class="acts"><button class="btn" data-a="notif">Ver cómo funciona</button><button class="btn g" data-a="nnot">No, gracias</button></div></div>` : '')
    + `<div class="acts"><button class="btn g" data-a="paste">📋 Cargar desde notificación o mail</button><button class="btn g" data-a="forgot">🕐 Me olvidé de algo</button></div>`;
  return topbar() + `<div class="cols"><div><div class="hero fade${mascId() === 'no' ? '' : ' mas'}" data-a="tab" data-id="stats">${mascota(s.net)}<small>Saldo del mes <button class="eye" data-a="eye" aria-pressed="${localStorage.getItem('fin_hide') === '1'}" aria-label="Ocultar importes"><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button></small><div class="big">${num(s.net)}</div><div class="two"><div><small>Ingresos</small>${num(s.inc)}</div><div><small>Gastos</small>${num(s.spent)}</div></div>${s.inc ? `<div class="spent"><i style="width:${Math.min(100, s.spent / s.inc * 100)}%"></i></div><small>Gastaste el ${Math.round(s.spent / s.inc * 100)}% de tus ingresos</small>` : ''}</div>
<div class="grid3"><div class="card fade" style="--i:1" data-a="tab" data-id="comp"><small>Deuda en cuotas</small><div class="v cuota">${num(dt.total)}</div></div><div class="card fade" style="--i:2" data-a="tab" data-id="prest"><small>Me deben</small><div class="v in">${num(lt.owedToMe)}</div></div><div class="card fade" style="--i:3" data-a="tab" data-id="prest"><small>Yo debo</small><div class="v out">${num(lt.iOwe)}</div></div></div>
${extra}</div><div><h2>Movimientos del mes</h2>${ev.length ? `<div class="movq"><input type="search" id="movq" placeholder="Buscar movimiento" aria-label="Buscar movimiento" value="${esc(movq)}">${[['', 'Todo'], ['out', 'Gastos'], ['in', 'Ingresos']].map(([k, l]) => `<button data-a="movk" data-id="${k}" aria-pressed="${movk === k}">${l}</button>`).join('')}</div><div id="movs">${ev.map(evRow).join('')}</div>` : '<div class="empty">Sin movimientos este mes.<br>Tocá + para agregar el primero.</div>'}</div></div>`;
}

let movq = '', movk = '';
function filtrarMovs() {
  const q = movq.trim().toLowerCase();
  document.querySelectorAll('#movs .row').forEach(r => { r.hidden = !r.textContent.toLowerCase().includes(q) || (movk !== '' && !!r.querySelector('.amt.in') !== (movk === 'in')); });
}
document.addEventListener('input', e => { if (e.target.id === 'movq') { movq = e.target.value; filtrarMovs(); } });

function vCal() {
  const v = V(), s = L.monthSummary(v, month), [y, m] = month.split('-').map(Number), n = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, KC = { in: 'var(--in)', out: 'var(--out)', cuota: 'var(--cu)', fijo: 'var(--fi)', prest: 'var(--ac)', rec: 'var(--mut)' };
  let cells = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<div class="h">${x}</div>`).join('') + '<button class="blank"></button>'.repeat(lead);
  for (let d = 1; d <= n; d++) {
    const date = L.clampDay(month, d), kinds = [...new Set(L.dayEvents(v, date).map(e => e.kind))];
    cells += `<button data-a="day" data-id="${date}" class="${date === TODAY() ? 'today ' : ''}${date === selDay ? 'sel' : ''}">${d}<span class="dots">${kinds.map(k => `<i style="background:${KC[k]}"></i>`).join('')}</span></button>`;
  }
  const evs = L.dayEvents(v, selDay), net = evs.reduce((a, e) => a + (e.kind === 'in' ? e.ars : e.loan || e.rec ? 0 : -e.ars), 0);
  const pend = monthEvents(v).filter(e => (e.card || e.fijo || e.loan) && !e.paid), sum = f => pend.filter(f).reduce((a, e) => a + e.ars, 0);
  return topbar() + `<div class="card sum2"><div><small>Ingresos</small><div class="v in">${num(s.inc)}</div><small>Falta cobrar ${fmt(sum(cobro))}</small></div><div><small>Gastos</small><div class="v out">${num(s.spent)}</div><small>Falta pagar ${fmt(sum(e => !cobro(e)))}</small></div></div>
<div class="cal">${cells}</div>
<div class="lg"><span><i style="background:var(--in)"></i>Ingreso</span><span><i style="background:var(--out)"></i>Gasto</span><span><i style="background:var(--cu)"></i>Cuota</span><span><i style="background:var(--fi)"></i>Fijo</span><span><i style="background:var(--ac)"></i>Préstamo</span><span><i style="background:var(--mut)"></i>Aviso</span></div>
<h2><span>${cap(dayLabel(selDay))}</span><span class="${net < 0 ? 'out' : 'in'}">${evs.length ? fmt(net) : ''}</span></h2>${evs.map(evRow).join('') || '<div class="empty">Nada este día.</div>'}
<div class="acts"><button class="btn" data-a="dayadd">+ Anotar en este día</button><button class="btn g" data-a="nrec">🔔 Recordatorio</button><button class="btn g" data-a="forgot">🕐 Me olvidé de algo</button></div>`;
}

function donut(map, label = 'Gastado', vacio = 'Sin gastos este mes.') {
  const items = Object.entries(map).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1]), tot = items.reduce((s, [, a]) => s + a, 0);
  if (!tot) return `<div class="empty">${vacio}</div>`;
  let acc = 0;
  const arcs = items.map(([k, a], i) => { const p = a / tot * 100, el = `<circle cx="21" cy="21" r="15.9155" stroke="${cat(k).color}" stroke-dasharray="${Math.max(p - .7, .1)} ${100 - Math.max(p - .7, .1)}" stroke-dashoffset="${-acc}" style="--i:${i}" data-a="val" data-id="${esc(`${cat(k).name}: ${fmt(a)} (${Math.round(p)}%)`)}"/>`; acc += p; return el; }).join('');
  return `<div class="donut"><div class="dw"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="15.9155" stroke="#ffffff10" style="animation:none"/>${arcs}</svg><div class="c"><small class="mut">${label}</small>${num(tot)}</div></div><div class="leg">${items.map(([k, a]) => `<div><i style="background:${cat(k).color}"></i>${ico(cat(k).emoji)} ${esc(cat(k).name)}<span>${Math.round(a / tot * 100)}% · ${fmt(a)}</span></div>`).join('')}</div></div>`;
}

const DIAS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'], mesN = m => monthLabel(m).split(' ')[0];
function resumen(v, m) { // líneas de "qué pasó con tu plata": [texto, clase]
  const r = L.insights(v, m, TODAY()), pv = mesN(L.addMonths(m, -1)), open = TODAY().startsWith(m), out = [];
  if (!r.spent && !r.prevSpent) return out;
  out.push(open ? [`En lo que va de ${mesN(m)} llevás ${fmt(r.spent)} gastados; en todo ${pv} gastaste ${fmt(r.prevSpent)}.`, '']
    : r.prevSpent ? [`Gastaste ${fmt(Math.abs(r.diff))} ${r.diff > 0 ? 'más' : 'menos'} que en ${pv}.`, r.diff > 0 ? 'out' : 'in'] : [`Gastaste ${fmt(r.spent)} en ${mesN(m)}.`, '']);
  if (r.up) out.push([`En ${cat(r.up.cat).emoji} ${cat(r.up.cat).name} te fuiste ${r.up.pct}% arriba que en ${pv}.`, 'out']);
  if (r.down) out.push([r.down.pct === -100 ? `En ${cat(r.down.cat).emoji} ${cat(r.down.cat).name} no gastaste nada todavía.` : `En ${cat(r.down.cat).emoji} ${cat(r.down.cat).name} gastaste ${-r.down.pct}% menos.`, 'in']);
  if (r.top) out.push([`Gasto más grande: ${r.top.note || cat(r.top.cat).name}, ${fmt(r.top.amount)} el ${fd(r.top.date).slice(0, 5)}.`, '']);
  if (r.spent) out.push([`Promedio: ${fmt(Math.round(r.avg))} por día.`, '']);
  if (r.wd >= 0) out.push([`El día que más gastás: los ${DIAS[r.wd]}.`, '']);
  return out;
}
function vStats() {
  const v = V(), s = L.monthSummary(v, month), sp = L.spendBy(v, month), ib = L.incomeBy(v, month), ser = L.series(v, month, 6), dt = L.debt(v, TODAY());
  const ients = Object.entries(ib.ent).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1]), imx = Math.max(1, ...ients.map(x => x[1]));
  const icats = [...new Set(ser.flatMap(x => Object.keys(x.incBy).filter(k => x.incBy[k] > 0)))];
  const incBar = x => { // barra de ingresos dividida por categoría con cortes duros del degradado
    const it = Object.entries(x.incBy).filter(([, a]) => a > 0);
    if (icats.length < 2) return 'linear-gradient(var(--in),#059669)';
    let acc = 0; return 'linear-gradient(to top,' + it.map(([k, a]) => { const p0 = acc; acc += a / x.inc * 100; return `${cat(k).color} ${p0}% ${acc}%`; }).join(',') + ')';
  };
  // rayado: con ingresos divididos, una categoría roja no se confunde con Gastos
  const gBar = icats.length < 2 ? 'linear-gradient(var(--out),#e11d48)' : 'repeating-linear-gradient(135deg,#e11d48 0 4px,#e11d4866 4px 8px)';
  const mx = Math.max(1, ...ser.flatMap(x => [x.inc, x.spent])), ah = s.inc ? Math.round(s.net / s.inc * 100) : 0;
  const dm = Array.from({ length: 12 }, (_, i) => { const mm = L.addMonths(TODAY().slice(0, 7), i); return { m: mm, a: dt.byMonth[mm] || 0 }; }), dmx = Math.max(1, ...dm.map(x => x.a));
  const ents = Object.entries(sp.ent).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1]), emx = Math.max(1, ...ents.map(x => x[1]));
  const rs = resumen(v, month);
  return topbar() + `<div class="cols"><div><h2>En qué gastás</h2><div class="card">${donut(sp.cat)}</div>` + gNudge() + (rs.length ? `<h2>Qué pasó con tu plata</h2><div class="card fade">${rs.map(([t, c]) => `<div class="${c}" style="margin:4px 0">${esc(t)}</div>`).join('')}<div class="acts"><button class="btn g" data-a="resumen">📤 Compartir resumen</button></div></div>` : '') + (S.entities.some(e => e.usd) ? `<div class="card fade">${usdLine()}</div>` : '') + `<div class="grid3"><div class="card fade"><small>Ahorro del mes</small><div class="v ${ah < 0 ? 'out' : 'in'}">${ah}%</div></div><div class="card fade" style="--i:1" data-a="tab" data-id="comp"><small>Gasto fijo + cuotas</small><div class="v cuota">${num(s.fij + s.cuo)}</div></div><div class="card fade" style="--i:2" data-a="tab" data-id="comp"><small>Deuda total en cuotas</small><div class="v out">${num(dt.total)}</div></div></div>
<h2>De dónde entra tu plata</h2><div class="card">${donut(ib.cat, 'Entró', 'Sin ingresos este mes.')}</div>
${ients.length > 1 ? `<h2>Ingresos por cuenta</h2><div class="card">${ients.map(([k, a], i) => { const e = ent(k); return `<div class="hb"><div><span>${esc(e?.name || 'Sin entidad')}</span><b class="num">${fmt(a)}</b></div><div class="prog"><i style="width:${a / imx * 100}%;background:${e?.color || '#6b6190'};animation-delay:${i * 80}ms"></i></div></div>`; }).join('')}</div>` : ''}
</div><div>${S.cats.some(c => c.budget) ? `<h2>Presupuestos</h2><div class="card">${S.cats.filter(c => c.budget).map(c => { const a = sp.cat[c.id] || 0, p = a / c.budget * 100; return `<div class="bud"><div><span>${ico(c.emoji)} ${esc(c.name)}</span><b class="num">${fmt(a)} / ${fmt(c.budget)}</b></div><div class="prog"><i style="width:${Math.min(p, 100)}%;background:${p > 100 ? 'var(--out)' : p > 80 ? 'var(--cu)' : 'var(--in)'}"></i></div>${p > 100 ? `<small class="out">Te pasaste ${fmt(a - c.budget)}</small>` : p > 80 ? '<small class="cuota">Cerca del límite</small>' : ''}</div>`; }).join('')}</div>` : ''}
<h2>Ingresos vs gastos · 6 meses</h2><div class="card"><div class="bars">${ser.map((x, i) => `<div class="col" data-a="val" data-id="${esc(`${monthShort(x.m)}: entró ${fmt(x.inc)}${Object.keys(x.incBy).length > 1 ? ' (' + Object.entries(x.incBy).filter(([, a]) => a > 0).map(([k, a]) => cat(k).name + ' ' + fmt(a)).join(', ') + ')' : ''} · gastaste ${fmt(x.spent)}`)}"><div class="pair"><b style="--i:${i};height:${x.inc / mx * 100}%;background:${incBar(x)}"></b><b style="--i:${i};height:${x.spent / mx * 100}%;background:${gBar}"></b></div><small>${monthShort(x.m)}</small></div>`).join('')}</div><div class="lg">${icats.length > 1 ? icats.map(k => `<span><i style="background:${cat(k).color}"></i>${esc(cat(k).name)}</span>`).join('') : '<span><i style="background:var(--in)"></i>Ingresos</span>'}<span><i style="background:${gBar}"></i>Gastos</span></div></div>
<h2>Lo que debés por mes · próximos 12 meses</h2><div class="card"><div class="bars">${dm.map((x, i) => `<div class="col" data-a="val" data-id="${esc(`${monthShort(x.m)}: debés ${fmt(x.a)}`)}"><div class="pair"><b style="--i:${i};width:60%;max-width:34px;height:${x.a / dmx * 100}%;background:linear-gradient(var(--cu),#d97706)"></b></div><small>${monthShort(x.m)}</small></div>`).join('')}</div></div>
<h2>Gasto por entidad</h2><div class="card">${ents.map(([k, a], i) => { const e = ent(k); return `<div class="hb"><div><span>${esc(e?.name || 'Sin entidad')}</span><b class="num">${fmt(a)}</b></div><div class="prog"><i style="width:${a / emx * 100}%;background:${e?.color || '#6b6190'};animation-delay:${i * 80}ms"></i></div></div>`; }).join('') || '<div class="empty">Sin datos.</div>'}</div></div></div>`;
}

function vComp() {
  const v = V(), today = TODAY(), fijoTot = v.fijos.filter(f => f.type !== 'in').reduce((a, f) => a + f.amount, 0);
  const cards = v.cards.map((c, i) => {
    const q = L.cuotas(c), pk = L.paidKs(c, today), paid = pk.length, next = q.find(x => !pk.includes(x.k)), en = ent(c.entity), late = next && next.date < today;
    return `<div class="card fade" style="--i:${i}"><div style="display:flex;gap:8px;align-items:center"><div style="flex:1;min-width:0"><b>${esc(c.desc)}</b><br><small>${en ? esc(en.name) + ' · ' : ''}${next ? `${late ? '<span class="out">atrasada</span> · ' : 'próx. '}${next.date.slice(8)}/${next.date.slice(5, 7)}/${next.date.slice(0, 4)}` : 'terminada ✓'}</small></div><div style="text-align:right"><b class="cuota num">${fmt(next?.amount ?? q[q.length - 1]?.amount ?? 0)}</b><br><small>${paid}/${c.n} pagas</small></div></div><div class="prog"><i style="width:${paid / c.n * 100}%"></i></div><div class="acts"><small class="mut" style="flex:1;align-self:center">Resta ${fmt(q.filter(x => !pk.includes(x.k)).reduce((sum,x) => sum+x.amount,0))}${c.contado ? `<br>Contado ${fmt(c.contado)} · ${L.recargo(c.contado, c.total, c.n).pct >= 1 ? `<span class="out">+${Math.round(L.recargo(c.contado, c.total, c.n).pct)}%</span>` : 'sin interés'}` : ''}</small>${next ? `<button class="btn" data-a="cpay" data-id="${c.id}">✓ Pagué la ${next.k}</button>` : ''}${paid ? `<button class="ib" data-a="cundo" data-id="${c.id}" aria-label="Deshacer último pago" title="Deshacer último pago">↶</button>` : ''}<button class="ib" data-a="ecard" data-id="${c.id}" aria-label="Editar">✎</button><button class="ib" data-a="dcard" data-id="${c.id}" aria-label="Borrar">✕</button></div></div>`;
  }).join('');
  const fijos = v.fijos.map((f, i) => { const en = ent(f.entity), c = cat(f.cat); return `<div class="row fade" style="--i:${i}"><div class="ic" style="background:${c.color}33">${ico(c.emoji)}</div><div class="m"><b>${esc(f.desc)}</b><small>día ${f.day}${en ? ' · ' + esc(en.name) : ''} · desde ${esc(fd(f.start))}</small></div><span class="amt ${f.type === 'in' ? 'in' : 'fijo'}">${f.type === 'in' ? '+' : ''}${fmt(f.amount)}</span><button class="ib" data-a="efijo" data-id="${f.id}" aria-label="Editar">✎</button><button class="ib" data-a="dfijo" data-id="${f.id}" aria-label="Borrar">✕</button></div>`; }).join('');
  if (mon === 'usd') return topbar(false).replace('Ajustes', 'Cuotas y fijos') + '<div class="empty">Las cuotas y los fijos van siempre en pesos. Tocá Pesos arriba para verlos o cargarlos.</div>';
  return topbar(false).replace('Ajustes', 'Cuotas y fijos') + `<div class="acts"><button class="btn g" data-a="capture" data-id="card">Leer captura de cuotas</button></div><h2>Compras en cuotas<button data-a="ncard">+ Cuota</button></h2>${cards || '<div class="empty">Sin compras en cuotas.</div>'}<h2>Fijos mensuales<button data-a="nfijo">+ Fijo</button></h2>${fijoTot ? `<div class="card"><small>Gastos fijos y suscripciones por mes</small><div class="v fijo">${num(fijoTot)}</div><small>Al año: ${fmt(fijoTot * 12)}</small></div>` : ''}${fijos || '<div class="empty">Alquiler, luz, gas, Netflix, sueldo, jubilación…</div>'}`;
}

function vPrest() {
  const v = V(), lt = L.loansTotals(v);
  const rows = v.loans.map((l, i) => {
    const bal = L.loanBalance(l), me = l.dir === 'me', pct = l.amount ? (l.amount - bal) / l.amount * 100 : 0;
    const wa = me && bal > 0 ? `<a class="btn g" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Hola ${l.person}, te recuerdo los ${fmt(bal)} que me debés. ¡Gracias!`)}">WhatsApp</a>` : '';
    return `<div class="card fade" style="--i:${i}"><div style="display:flex;gap:8px;align-items:center"><div style="flex:1"><b>${esc(l.person)}</b><br><small>${me ? 'Me debe' : 'Le debo'} · ${esc(fd(l.date))}${l.note ? ' · ' + esc(l.note) : ''}</small></div><div style="text-align:right"><b class="num ${me ? 'in' : 'out'}">${fmt(bal)}</b><br><small>de ${fmt(l.amount)}</small></div></div><div class="prog"><i style="width:${pct}%"></i></div><div class="acts">${bal > 0 ? `<button class="btn" data-a="pay" data-id="${l.id}">+ Pago</button>` : '<small class="in" style="align-self:center">Saldado ✓</small>'}${wa}<span style="flex:1"></span><button class="ib" data-a="eloan" data-id="${l.id}" aria-label="Editar">✎</button><button class="ib" data-a="dloan" data-id="${l.id}" aria-label="Borrar">✕</button></div></div>`;
  }).join('');
  return `<div class="top"><b style="font-size:18px">Préstamos y fiados</b>${bookSel()}</div><div class="acts"><button class="btn g" data-a="capture" data-id="loan">Leer captura de préstamo</button></div><div class="grid3"><div class="card"><small>Me deben</small><div class="v in">${num(lt.owedToMe)}</div></div><div class="card"><small>Yo debo</small><div class="v out">${num(lt.iOwe)}</div></div></div>${rows || '<div class="empty">Sin préstamos ni fiados. Tocá + para anotar lo que te deben un cliente, un amigo o un familiar.</div>'}`;
}

function vMetas() {
  const rows = V().goals.map((g, i) => { const p = g.target > 0 ? Math.min(100, g.saved / g.target * 100) : 0; return `<div class="card fade" style="--i:${i}"><div style="display:flex;gap:8px"><b style="flex:1">${esc(g.name)}</b><b class="num in">${fmt(g.saved)}</b><small class="mut">/ ${fmt(g.target)}</small></div><div class="prog"><i style="width:${p}%"></i></div><div class="acts"><small class="mut" style="flex:1;align-self:center">${p >= 100 ? '¡Llegaste! 🎉' : 'Faltan ' + fmt(g.target - g.saved)}</small><button class="btn" data-a="gadd" data-id="${g.id}">+ Aporte</button><button class="ib" data-a="egoal" data-id="${g.id}" aria-label="Editar">✎</button><button class="ib" data-a="dgoal" data-id="${g.id}" aria-label="Borrar">✕</button></div></div>`; }).join('');
  return `<div class="top"><b style="font-size:18px">Metas de ahorro</b>${bookSel()}</div>${rows || '<div class="empty">Ponete una meta (vacaciones, la moto, el aguinaldo…) y anotá lo que vas guardando.</div>'}<div class="acts"><button class="btn" data-a="ngoal">+ Meta</button></div>${pro() ? '' : '<small class="mut">Gratis: 1 meta. Con Pro, todas las que quieras.</small>'}`;
}

// Seguimiento de cartera. Costos y valoración se mantienen en ARS para conservar las copias v2.
const cant = s => Number(String(s).trim().includes(',') ? String(s).trim().replace(/\./g,'').replace(',','.') : String(s).trim());
let pxBusy = false;
async function traerPrecios(avisar = false) {
  if (pxBusy) return; pxBusy = true; let refreshUI = false;
  try {
    const result = await TauroQuotes.refresh(S.inv, avisar);
    refreshUI = !result.skipped;
    if (avisar) toast(!result.requested ? 'Identificá una cripto para consultar su precio. Acciones y CEDEARs usan precio manual.' : result.failed || result.updated < result.requested ? 'No llegaron todas las cotizaciones. Revisá la fuente y la fecha de cada precio.' : !result.stored ? 'Precios recibidos; no se pudieron guardar para usarlos sin conexión.' : 'Cotizaciones recibidas. La fecha de la fuente figura en cada activo.');
  } catch { if (avisar) toast('No se pudo consultar la fuente. Se conservan los precios anteriores.'); }
  finally { pxBusy = false; if (refreshUI) render(); }
}
const invOwner = () => window.TauroSync?.identity?.() || 'local';
function fInv(a = {}) {
  const owner = invOwner();
  form(a.id ? 'Editar activo' : 'Nuevo activo', [
    { n:'kind', l:'Tipo', opts:[['acc','Acción argentina'],['ced','CEDEAR'],['cri','Cripto']] },
    { n:'sym', l:'Ticker o nombre de la cripto (GGAL, AAPL, BTC, Bitcoin…)', req:1 },
    { n:'qty', l:'Cantidad que tenés (ej. 0,005)', req:1 },
    { n:'cost', l:'Cuánto pagaste en total (ARS)', m:1 },
    { n:'px', l:'Precio manual por unidad (ARS; respaldo si falta cotización)', m:1 },
  ], a, d => {
    const query=String(d.sym || '').trim(),qty=cant(d.qty),cost=+d.cost||0,px=+d.px||0;
    if (!query || !Number.isFinite(qty) || qty<=0 || !Number.isFinite(cost) || cost<0 || !Number.isFinite(px) || px<0) throw Error('Revisá cantidad, costo y precio. La cantidad debe ser mayor que cero.');
    const current = () => owner===invOwner() && (!a.id || S.inv.some(x=>x.id===a.id));
    const commit = coin => {
      if (!current()) return toast('La cuenta o el activo cambió. Volvé a abrir el formulario.');
      const sym=coin?.symbol || query.toUpperCase().replace(/[^A-Z0-9._-]/g,'');
      if (!sym) return toast('Ingresá un ticker válido.'), false;
      upsert(S.inv,{...a,id:a.id||uid(),kind:d.kind,sym,qty,cost,px,
        pxAt:px ? (px===a.px ? a.pxAt||null : Date.now()) : null,
        coinloreId:d.kind==='cri' ? coin?.id||'' : '',name:d.kind==='cri' ? coin?.name||'' : ''});
      save(); render(); if (coin) traerPrecios();
    };
    if (d.kind!=='cri') return commit(null);
    if (a.kind==='cri' && a.coinloreId && query.toUpperCase()===a.sym) return commit({id:a.coinloreId,symbol:a.sym,name:a.name||a.sym});
    toast('Buscando la cripto en CoinLore…');
    TauroQuotes.search(query).then(items => {
      if (!current()) return;
      const choices=items.map(c=>[c.id,c.name+' ('+c.symbol+')']);
      choices.push(['manual','Usar solo el precio manual, sin consulta automática']);
      setTimeout(()=>{ if (current()) form('Elegí la criptomoneda', [{n:'asset',l:'Confirmá el activo; un ticker puede corresponder a más de una moneda',opts:choices}], {asset:choices[0][0]}, selected=>commit(items.find(c=>c.id===selected.asset)||null)); },0);
    }).catch(()=>{ if (current()) { commit(null); toast('No se pudo buscar la cripto. Se guardó con precio manual; podés identificarla al editar.'); } });
  });
}
function vInv() {
  const types={acc:'Acción',ced:'CEDEAR',cri:'Cripto'},summary=TauroQuotes.summary(S.inv),stamp=t=>new Date(t).toLocaleString('es-AR');
  if (S.inv.some(a=>a.kind==='cri'&&a.coinloreId) && !pxBusy) setTimeout(()=>traerPrecios(),0);
  const rows=S.inv.map((a,i)=>{
    const q=TauroQuotes.quote(a),raw=q.value===null?null:a.qty*q.value,value=Number.isFinite(raw)?raw:null,gain=value!==null&&a.cost>0?value-a.cost:null;
    const source=q.source==='CoinLore' ? `<a href="https://www.coinlore.com/cryptocurrency-data-api" target="_blank" rel="noopener noreferrer">CoinLore</a> · ${q.stale?'Cotización guardada':'Cotización de referencia'} del ${esc(stamp(q.sourceAt))}${q.usd!==null?' · USD '+esc(q.usd.toLocaleString('es-AR',{maximumFractionDigits:8}))+' por unidad':''}` : q.source==='manual' ? 'Precio ingresado por vos'+(q.sourceAt?' el '+esc(stamp(q.sourceAt)):' · fecha no registrada') : 'Sin precio disponible';
    const identify=a.kind==='cri'&&!a.coinloreId?'<br>Para consultar una cotización, editá e identificá la cripto.':'';
    return `<div class="card fade" style="--i:${i}"><div style="display:flex;gap:8px"><b style="flex:1">${esc(a.name||a.sym)}${a.name?' · '+esc(a.sym):''}<br><small class="mut">${types[a.kind]||'Activo'} · ${esc(String(a.qty).replace('.',','))}</small></b><b class="num">${value===null?'—':fmtP(value)+' ARS'}</b></div><small class="mut">${source}${identify}</small><div class="acts"><small class="mut" style="flex:1">${gain===null?(q.value===null?'Cargá un precio manual o identificá la cripto':fmtP(q.value)+' ARS por unidad'):`<span class="${gain>=0?'in':'out'}">Variación estimada: ${gain>=0?'+':''}${fmtP(gain)} ARS (${(gain/a.cost*100).toFixed(1).replace('.',',')}%)</span>`}</small><button class="ib" data-a="einv" data-id="${esc(a.id)}" aria-label="Editar">✎</button><button class="ib" data-a="dinv" data-id="${esc(a.id)}" aria-label="Borrar">✕</button></div></div>`;
  }).join('');
  return `<div class="top"><b style="font-size:18px">Inversiones</b></div>${S.inv.length?`<div class="card"><small>Valor estimado con los precios disponibles · ARS</small><div class="v">${fmtP(summary.value)}</div>${summary.missing?`<small>${summary.missing} activo(s) sin precio: no se suman al valor ni a la variación.</small>`:''}${summary.gain!==null?`<small class="${summary.gain>=0?'in':'out'}">Variación de activos con precio y costo: ${fmtP(summary.gain)} ARS</small>`:''}</div>`:''}${rows||'<div class="empty">Registrá acciones, CEDEARs y cripto. Costos y valoración en pesos argentinos.</div>'}<div class="acts"><button class="btn" data-a="ninv">+ Activo</button>${S.inv.some(a=>a.kind==='cri'&&a.coinloreId)?'<button class="btn g" data-a="pxup">Actualizar cripto</button>':''}</div><small class="mut">Cripto: datos proporcionados por <a href="https://www.coinlore.com/" target="_blank" rel="noopener noreferrer">CoinLore</a>, con conversión de referencia a ARS. Acciones y CEDEARs: precio manual. Los precios pueden tener demora y distintas fechas; no son precios de ejecución ni una recomendación de inversión.${pro()?'':' Gratis: 3 activos. Con Pro, sin límite.'}</small>`;
}

// Cierre de caja del día: lo que entró y salió hoy, por medio de pago. Gratis: mandarlo por WhatsApp pide ver un anuncio.
let cajaTxt = '';
function vResumen() {
  const top = `<div class="top"><b style="font-size:18px">Resumen de hoy</b>${bookSel()}</div>`;
  const tx = V().tx.filter(t => t.date === TODAY() && !t.adj), by = {}; // el ajuste de saldo no es plata que entró o salió
  for (const t of tx) { const k = ent(t.entity)?.name || 'Sin medio'; by[k] ||= { in: 0, out: 0 }; by[k][t.type] += t.amount; }
  const inc = tx.filter(t => t.type === 'in').reduce((a, t) => a + t.amount, 0), out = tx.filter(t => t.type === 'out').reduce((a, t) => a + t.amount, 0);
  const txt = `Resumen de ${dayLabel(TODAY())}\n` + Object.entries(by).map(([k, x]) => `${k}: +${fmt(x.in)} / -${fmt(x.out)}`).join('\n') + `\nEntró ${fmt(inc)} · Salió ${fmt(out)} · Neto ${fmt(inc - out)}`;
  return top + `<div class="grid3"><div class="card"><small>Entró hoy</small><div class="v in">${num(inc)}</div></div><div class="card"><small>Salió hoy</small><div class="v out">${num(out)}</div></div><div class="card"><small>Neto</small><div class="v">${num(inc - out)}</div></div></div>
<h2>Por medio de pago</h2><div class="card">${Object.entries(by).map(([k, x]) => `<div class="hb"><div><span>${esc(k)}</span><b class="num"><span class="in">+${fmt(x.in)}</span> · <span class="out">-${fmt(x.out)}</span></b></div></div>`).join('') || '<div class="empty">Hoy no hay movimientos.</div>'}</div>
${tx.length ? waBoton(txt) : ''}`;
}
const waBoton = txt => pro() ? `<div class="acts wa"><a class="btn" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">Mandar por WhatsApp</a></div>`
  : (cajaTxt = txt, '<div class="acts wa"><button class="btn" data-a="waCaja">Mandar por WhatsApp</button></div><small class="mut">Gratis viendo un anuncio corto. Con Pro, sin anuncios.</small>');

// Mascota: cara según el saldo del mes y reacción cuando entra o sale plata
const MASC = [['carpincho', 'Carpincho'], ['gato', 'Gato', 1], ['perro', 'Perro', 1], ['chancho', 'Chancho', 1], ['zorra', 'Zorrita', 1]];
let mascVer, mascT; // vista previa de una Pro sin comprar; último movimiento ya festejado
const mascId = () => { const id = mascVer || localStorage.fin_masc || 'carpincho'; return id === 'no' || MASC.some(m => m[0] === id) ? id : 'carpincho'; };
const CACHETES = '<circle cx="29" cy="58" r="5" fill="#ff7b8a" stroke="none" opacity=".55"/><circle cx="71" cy="58" r="5" fill="#ff7b8a" stroke="none" opacity=".55"/>';
const CARAS = {
  n: '<circle class="o" cx="38" cy="48" r="3"/><circle class="o" cx="62" cy="48" r="3"/><path d="M43 65q7 5 14 0" fill="none"/>',
  f: '<path d="M33 49q5-6 10 0M57 49q5-6 10 0M41 63q9 9 18 0" fill="none"/>' + CACHETES,
  t: '<circle class="o" cx="38" cy="49" r="3"/><circle class="o" cx="62" cy="49" r="3"/><path d="M32 43l9-3M68 43l-9-3M43 68q7-6 14 0" fill="none"/>',
  s: '<circle cx="38" cy="47" r="6" fill="#fff" stroke-width="2"/><circle cx="62" cy="47" r="6" fill="#fff" stroke-width="2"/><circle cx="38" cy="47" r="2.5" stroke="none"/><circle cx="62" cy="47" r="2.5" stroke="none"/><ellipse cx="50" cy="67" rx="4" ry="5"/>',
  p: '<path d="M33 49q5-6 10 0M57 49q5-6 10 0" fill="none"/><path d="M40 61q10 13 20 0z" stroke-linejoin="round"/>' + CACHETES,
};
const CUERPOS = {
  carpincho: '<circle cx="27" cy="24" r="8" fill="#7d5530"/><circle cx="73" cy="24" r="8" fill="#7d5530"/><rect x="13" y="19" width="74" height="70" rx="32" fill="#a5743f"/><ellipse cx="50" cy="63" rx="21" ry="15" fill="#8a5d33"/><circle cx="45" cy="57" r="1.8" fill="#2b1d14"/><circle cx="55" cy="57" r="1.8" fill="#2b1d14"/><path d="M80 52l9-16" stroke="#c9ccd3" stroke-width="3" stroke-linecap="round"/><path d="M70 58h20q2 26-10 30q-12-4-10-30z" fill="#5d7a3a" stroke="#3f5527" stroke-width="2"/><ellipse cx="80" cy="58" rx="10" ry="3" fill="#8fb35a"/>',
  gato: '<path d="M18 40l7-30 20 17zM82 40l-7-30-20 17z" fill="#8e97aa"/><path d="M23 33l3-15 10 9zM77 33l-3-15-10 9z" fill="#f4a6b4"/><ellipse cx="50" cy="56" rx="37" ry="33" fill="#9aa3b5"/><path d="M47 57h6l-3 3z" fill="#e57a90"/><path d="M8 56l18 2M8 64l18-2M92 56l-18 2M92 64l-18-2" stroke="#ffffffaa" stroke-width="1.6"/>',
  perro: '<ellipse cx="50" cy="55" rx="34" ry="32" fill="#d9a35b"/><ellipse cx="18" cy="48" rx="10" ry="21" transform="rotate(18 18 48)" fill="#a8742f"/><ellipse cx="82" cy="48" rx="10" ry="21" transform="rotate(-18 82 48)" fill="#a8742f"/><ellipse cx="50" cy="66" rx="17" ry="12" fill="#f1cf98"/><ellipse cx="50" cy="58" rx="5" ry="3.5" fill="#2b1d14"/>',
  chancho: '<path d="M20 34l4-22 18 14zM80 34l-4-22-18 14z" fill="#e88aa2"/><ellipse cx="50" cy="56" rx="37" ry="33" fill="#f4a7bb"/><ellipse cx="50" cy="59" rx="11" ry="7.5" fill="#e88aa2"/><ellipse cx="46" cy="59" rx="2" ry="3" fill="#2b1d14"/><ellipse cx="54" cy="59" rx="2" ry="3" fill="#2b1d14"/>',
  zorra: '<path d="M16 42l6-34 24 20zM84 42l-6-34-24 20z" fill="#e0742c"/><path d="M22 34l3-18 12 10zM78 34l-3-18-12 10z" fill="#3a2418"/><path d="M50 22c22 0 36 14 36 32 0 20-16 34-36 34S14 74 14 54c0-18 14-32 36-32z" fill="#f08a3c"/><path d="M14 56q18 4 36 30q18-26 36-30q-4 30-36 32q-32-2-36-32z" fill="#fff4ea"/><ellipse cx="50" cy="58" rx="4" ry="3" fill="#2b1d14"/><path d="M60 24l8-5 2 8z" fill="#ff6fa3"/>',
};
const mascSvg = (id, cara, reac) => `<svg viewBox="0 0 100 100" aria-hidden="true">${CUERPOS[id]}<g fill="#2b1d14" stroke="#2b1d14" stroke-width="3" stroke-linecap="round">${reac ? `<g class="fb">${CARAS[cara]}</g><g class="fr">${CARAS[reac]}</g>` : CARAS[cara]}</g></svg>`;
function mascota(net) {
  const id = mascId(); if (id === 'no') return '';
  const last = S.tx.reduce((a, t) => (t.updatedAt || 0) > (a?.updatedAt || 0) ? t : a, null), u = last?.updatedAt || 0;
  const reac = mascT !== undefined && u > mascT ? last.type : ''; mascT = u;
  const cara = net > 0 ? 'f' : net < 0 ? 't' : 'n';
  const dice = reac && (reac === 'in' ? ['¡Entró guita!', '¡Vamo arriba!', '¡Qué lindo es cobrar!'] : ['¡Auch!', 'Chau platita 👋', 'Uh, se fue…'])[Math.random() * 3 | 0];
  const nom = MASC.find(m => m[0] === id)[1];
  return `<div class="masc${reac ? ' r r-' + reac : ''}" role="button" data-a="mpick" aria-label="Cambiar mascota. ${nom} ${dice || { f: 'contento', t: 'preocupado', n: 'tranqui' }[cara]}">${mascSvg(id, cara, reac && (reac === 'in' ? 'p' : 's'))}${dice ? `<b class="burb">${dice}</b>` : ''}</div>`;
}
const mascGrid = () => `<div class="temas">${[...MASC, ['no', 'Sin mascota']].map(([id, n, p]) => `<button data-a="masc" data-id="${id}" class="${id === mascId() ? 'on' : ''}">${id === 'no' ? '<i></i>' : `<span class="mini">${mascSvg(id, 'f')}</span>`}${n}${p && !pro() ? ' 🔒' : ''}</button>`).join('')}</div><small style="display:block;margin-top:8px">Reacciona cuando entra o sale plata. Las de 🔒 son Pro: tocalas para verlas.</small>`;
const TEMAS = [['', 'Nebulosa', 'linear-gradient(135deg,#7c3aed,#db2777)'], ['claro', 'Claro', '#f5f3fb'], ['noche', 'Noche', '#000'],
  ['azuloro', 'Azul y oro', 'linear-gradient(180deg,#0b3d91 40%,#f5c518 40% 60%,#0b3d91 60%)', 1], ['minimal', 'Minimal', 'linear-gradient(135deg,#ededed,#3a3a3f)', 1],
  ['albi', 'Albiceleste', 'linear-gradient(180deg,#75aadb 33%,#fff 33% 67%,#75aadb 67%)', 1], ['neon', 'Neón', 'linear-gradient(135deg,#a855f7,#e879f9)', 1]];
// shortcut: compras guardadas en el celular y sin Play Billing todavía; conectar Billing antes de cobrar de verdad
const temaComprado = id => pro() || readPreference('fin_temas', [], v=>Array.isArray(v)&&v.every(x=>typeof x==='string')).includes(id);
function setTema(id, keep = true) {
  document.documentElement.dataset.t = id;
  if (keep) localStorage.setItem('fin_tema', id);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--bg').trim();
}

function vAjustes() {
  const cr = S.cats.map(c => `<div class="row"><div class="ic" style="background:${c.color}33">${ico(c.emoji)}</div><div class="m"><b>${esc(c.name)}</b>${c.in ? '<small>Ingreso</small>' : ''}</div><button class="ib" data-a="ecat" data-id="${c.id}" aria-label="Editar">✎</button><button class="ib" data-a="dcat" data-id="${c.id}" aria-label="Borrar">✕</button></div>`).join('');
  const last = +localStorage.getItem('fin_last'), on = localStorage.getItem('fin_sync');
  const cloud = `<h2>Cuenta de Google</h2><div class="card"><small>${on ? 'Conectado. Última sincronización: ' + (last ? new Date(last).toLocaleString('es-AR') : 'pendiente') + '. Tus datos viajan a tu Drive (carpeta oculta de la app) y los recuperás en otro celular.' : 'Guardá tus datos en tu Google Drive para no perderlos si cambiás de celular. Solo esta app puede ver esa copia.'}</small><div class="acts">${on ? '<button class="btn" data-a="gsync">Sincronizar ahora</button><button class="btn g" data-a="gout">Desconectar</button>' : '<button class="btn" data-a="gsync">Conectar con Google</button>'}</div></div>`;
  const cur = document.documentElement.dataset.t;
  const masc = `<h2>Mascota</h2><div class="card">${mascGrid()}</div>`;
  const temas = `<h2>Apariencia</h2><div class="card"><div class="temas">${TEMAS.map(([id, n, c, pro]) => `<button data-a="tema" data-id="${id}" class="${id === cur ? 'on' : ''}"><i style="background:${c}"></i>${n}${pro && !temaComprado(id) ? ' 🔒' : ''}</button>`).join('')}</div><small style="display:block;margin-top:8px">Los temas con 🔒 son Pro: tocalos para probarlos.</small></div>`;
  const big = document.documentElement.classList.contains('big'), dol = localStorage.getItem('fin_dolar');
  const seg = `<h2>Seguridad y lectura</h2><div class="card"><small>Bloqueá la app con un PIN de 4 dígitos y agrandá la letra si te cuesta leer.</small><div class="acts"><button class="btn" data-a="pin">${localStorage.getItem(window.TauroSync.pinKey?.() || ('fin_pin_' + window.TauroSync.identity())) ? 'Quitar PIN' : 'Poner PIN'}</button><button class="btn g" data-a="big">${big ? 'Letra normal' : 'Letra grande'}</button><button class="btn g" data-a="intro">Ver tutorial</button></div></div>
<h2>Dólar</h2><div class="card"><small>${dol ? `Cotización guardada: ${fmtP(+dol)} por US$. Se usa al cargar gastos en dólares.` : 'Cargá la cotización para anotar gastos en dólares (en "Más datos" de cada movimiento).'}</small><div class="acts"><button class="btn g" data-a="dolar">Cargar a mano</button><button class="btn g" data-a="dolarapi">Traer dólar blue</button></div></div>`;
  const br = S.books.map(b => `<div class="row"><div class="ic" style="background:#8b5cf633">${ico('💼')}</div><div class="m"><b>${esc(b.name)}</b></div><button class="ib" data-a="dbook" data-id="${b.id}" aria-label="Borrar">✕</button></div>`).join('');
  const av = aviso(), avi = `<h2>Avisos y calendario</h2><div class="card"><small>En Android te aviso ${av.d ? `${av.d === 7 ? '1 semana' : av.d + (av.d > 1 ? ' días' : ' día')} antes` : 'el mismo día'}, a las ${av.h}:00, de cuotas, fijos, cobros y préstamos con fecha. Los recordatorios suenan a la hora que elegiste. También podés pasar todo a Google Calendar u otro calendario.</small><div class="acts"><button class="btn g" data-a="aviso">Cambiar día y hora</button>${window.Capacitor?.isNativePlatform?.() ? '<button class="btn g" data-a="exact">Que lleguen a horario exacto</button>' : ''}<button class="btn g" data-a="ics">Pasar vencimientos al calendario</button></div></div>`;
  return topbar(false) + temas + masc + seg + avi + cloud + notifCard() + `<h2>Cuentas</h2><button class="row" style="width:100%;text-align:left" data-a="tab" data-id="cuentas"><div class="m"><b>Bancos, billeteras y tarjetas</b><small>Agregá, editá o borrá las tuyas</small></div><span class="mut">›</span></button><h2>Categorías<button data-a="ncat">+ Categoría</button></h2>${cr}
<h2>Cuentas separadas<button data-a="nbook">+ Cuenta${pro() || !S.books.length ? '' : ' 🔒'}</button></h2><small class="mut">Llevá aparte la plata de la casa y la del negocio: no se mezclan. "Personal" siempre está; gratis tenés 1 cuenta más.</small>${br}
<h2>Comercio</h2><div class="card"><small>Si tenés un negocio, activá la caja: cargás artículos con su código y cobrás con un lector de códigos de barras (o tipeando el código).</small><div class="acts"><button class="btn${comercio() ? '' : ' g'}" data-a="comer">${comercio() ? 'Modo comercio: activado' : 'Activar modo comercio'}</button></div></div><h2>Importar extracto</h2><div class="card"><small>Subí el CSV que baja de Mercado Pago o de tu banco (columnas fecha, monto, descripción). No se duplican los que ya cargaste.</small><div class="acts"><button class="btn" data-a="csv">Importar CSV</button></div><input type="file" id="csv" accept=".csv,text/csv,.txt" hidden></div>
<h2>Exportar y Pro</h2><div class="card"><small>Excel, PDF y copia de datos disponibles en la web. Los límites gratuitos de cuentas, metas y activos se mantienen. La suscripción Pro de Android todavía no se vincula con la web; no necesitás comprar de nuevo para probar esta versión.</small><div class="acts"><button class="btn" data-a="xlsx">Excel</button><button class="btn g" data-a="pdf">PDF del mes</button></div></div>
<h2>Tus datos</h2><div class="card"><small>Tus datos se guardan en este navegador. Conectá Google para llevar una copia a Drive y sincronizar. En una computadora compartida, cerrá sesión al terminar.</small><div class="acts"><button class="btn" data-a="exp">Exportar copia</button><button class="btn g" data-a="imp">Importar copia</button></div><input type="file" id="file" accept=".json" hidden></div>${window.TAURO_CONFIG?.donar && !window.Capacitor?.isNativePlatform?.() ? `<h2>Apoyá el proyecto</h2><div class="card"><small>Tauro es gratis. Si te sirve, podés invitarme un café.</small><div class="acts"><a class="btn g" href="${esc(TAURO_CONFIG.donar)}" target="_blank" rel="noopener">☕ Invitame un café</a></div></div>` : ''}`;
}

const comercio = () => localStorage.getItem('fin_comercio') === '1';
let ticket = []; // [{id, qty}] de la venta en curso; por pestaña, sobrevive a la recarga
try { const t = JSON.parse(sessionStorage.getItem('fin_ticket')); if (Array.isArray(t)) ticket = t.filter(l => typeof l?.id === 'string' && l.qty > 0); } catch {}
let cobradoEn = 0;
let verProd = false;
const totTicket = () => ticket.reduce((s, l) => s + (byId(S.items, l.id)?.price || 0) * l.qty, 0);
const cajas = () => S.cajas.filter(c => (c.book || '') === book).sort((a, b) => b.abre - a.abre);
const cajaAbierta = () => cajas().find(c => !c.cierra);
const enfocarScan = () => setTimeout(() => document.getElementById('scan')?.focus({ preventScroll: true }));
const alTicket = id => { const l = ticket.find(x => x.id === id); l ? l.qty++ : ticket.push({ id, qty: 1 }); };
function scan(text) {
  text = String(text || '').trim(); if (!text) return;
  const it = S.items.find(x => x.code && x.code === text) || S.items.find(x => x.name.toLowerCase() === text.toLowerCase());
  if (it) return alTicket(it.id);
  // No existe: se carga ahí mismo y entra en la venta
  fItem(/^\d{4,}$/.test(text) ? { code: text } : { name: text }, id => { alTicket(id); enfocarScan(); });
}
const plata = n => `<b class="amt">${fmtP(n)}</b>`;
const fila = (label, n) => `<div class="row"><div class="m"><b>${label}</b></div>${plata(n)}</div>`;
function vProductos() {
  const items = S.items.slice().sort((a, b) => a.name.localeCompare(b.name)).map(it => `<div class="row"><div class="m"><b>${esc(it.name)}</b><small>${esc(it.code || 'sin código')} · ${fmtP(it.price)}</small></div><button class="ib" data-a="eitem" data-id="${it.id}" aria-label="Editar">✎</button><button class="ib" data-a="ditem" data-id="${it.id}" aria-label="Borrar">✕</button></div>`).join('');
  return `<div class="top"><b style="font-size:18px">Mis productos</b><button class="btn g" data-a="prods">Volver a la caja</button></div><h2>Productos y precios<button data-a="nitem">+ Producto</button></h2>${items || '<div class="card"><small>Todavía no cargaste productos. También se cargan solos al vender: escribí uno nuevo y te pide el precio.</small></div>'}`;
}
function vCierre(c) {
  const r = L.cajaResumen(S, c), dif = Math.round((c.contado - r.esperado) * 100) / 100;
  const estado = !dif ? 'Cerró justo' : dif > 0 ? 'Sobran ' + fmtP(dif) : 'Faltan ' + fmtP(-dif);
  const txt = `Cierre de caja ${new Date(c.cierra).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}\nArrancó con ${fmtP(c.inicial)}\nEfectivo ${fmtP(r.efectivo)}\nTransferencia ${fmtP(r.transferencia)}\nTarjeta ${fmtP(r.tarjeta)}\nSacado/puesto ${fmtP(r.movs)}\nDebería haber ${fmtP(r.esperado)}\nContado ${fmtP(c.contado)}\n${estado}`;
  return `<h2>Último cierre</h2><div class="card"><b class="amt">${estado}</b><small style="display:block">Debería haber ${fmtP(r.esperado)} · contaste ${fmtP(c.contado)}</small></div>${waBoton(txt)}`;
}
function vCaja() {
  if (!comercio()) return vResumen();
  if (verProd) return vProductos();
  const top = `<div class="top"><b style="font-size:18px">Caja</b>${bookSel()}</div>`, prods = '<div class="acts"><button class="btn g" data-a="prods">Mis productos</button></div>';
  const c = cajaAbierta();
  if (!c) { const ult = cajas()[0]; return top + `<div class="card"><b>La caja está cerrada</b><small style="display:block">Abrila para empezar a vender.</small><div class="acts wa"><button class="btn" data-a="abrir">Abrir caja</button></div></div>${ult ? vCierre(ult) : ''}${prods}`; }
  const r = L.cajaResumen(S, c);
  const lines = ticket.filter(l => byId(S.items, l.id)).map(l => { const it = byId(S.items, l.id); return `<div class="row"><div class="m"><b>${esc(it.name)}</b><small>${l.qty} × ${fmtP(it.price)}</small></div>${plata(it.price * l.qty)}<span style="display:flex"><button class="ib" data-a="tmenos" data-id="${it.id}" aria-label="Quitar uno">−</button><button class="ib" data-a="tmas" data-id="${it.id}" aria-label="Agregar uno">+</button></span></div>`; }).join('');
  const venta = lines ? `${lines}<div class="card"><b style="font-size:24px">Total: ${fmtP(totTicket())}</b><label style="display:block;margin-top:8px">¿Con cuánto paga? (opcional, para el vuelto)<input data-paga inputmode="decimal" autocomplete="off" style="width:100%"></label><b id="vuelto" role="status"></b></div>
<h2>Cobrar</h2><div class="acts wa"><button class="btn" data-a="cobrar" data-id="efectivo">Efectivo</button><button class="btn" data-a="cobrar" data-id="transferencia">Transferencia</button><button class="btn" data-a="cobrar" data-id="tarjeta">Tarjeta</button></div><div class="acts"><button class="btn g" data-a="tvaciar">Vaciar venta</button></div>` : '';
  const movs = c.movs.map(m => fila(esc(m.nota || (m.monto < 0 ? 'Retiro' : 'Ingreso')), m.monto)).join('');
  return top + `<input id="scan" data-scan list="prodlist" autocomplete="off" placeholder="Pasá el lector o escribí el producto y Enter" aria-label="Código o nombre del producto" style="width:100%"><datalist id="prodlist">${S.items.map(it => `<option value="${esc(it.name)}">`).join('')}</datalist>${venta}
<h2>Esta caja</h2>${fila('Arrancaste con', c.inicial)}${fila('Vendido en efectivo', r.efectivo)}${fila('Transferencia', r.transferencia)}${fila('Tarjeta', r.tarjeta)}${movs}
<div class="acts"><button class="btn g" data-a="sacar">Sacar plata</button><button class="btn g" data-a="poner">Poner plata</button><button class="btn" data-a="cerrar">Cerrar caja</button></div><small class="mut">Sacar o poner plata solo ajusta la caja: no se anota como gasto ni ingreso.</small>${prods}`;
}
const monto = (v, min = 0) => { if (!(v >= min)) throw Error('Revisá el monto.'); return +v; };
const fAbrir = () => form('¿Con cuánta plata arrancás?', [{ n: 'inicial', l: 'Efectivo en la caja (ARS)', m: 1, req: 1 }], {}, d => {
  if (!cajaAbierta()) upsert(S.cajas, { id: uid(), abre: Date.now(), inicial: monto(d.inicial), movs: [] });
  enfocarScan();
});
const fMov = signo => form(signo < 0 ? 'Sacar plata de la caja' : 'Poner plata en la caja', [{ n: 'monto', l: 'Monto (ARS)', m: 1, req: 1 }, { n: 'nota', l: signo < 0 ? '¿Para qué? (ej: proveedor)' : '¿De dónde? (ej: cambio)' }], {}, d => {
  const c = cajaAbierta(); if (!c) return;
  upsert(S.cajas, { ...c, movs: [...c.movs, { id: uid(), monto: signo * monto(d.monto, 0.01), nota: String(d.nota || '').trim().slice(0, 80) }] });
});
function fCerrar() {
  const c = cajaAbierta(); if (!c) return;
  if (ticket.length) return toast('Cobrá o vaciá la venta antes de cerrar.');
  form('Cerrar caja', [{ html: `<p>Debería haber <b>${fmtP(L.cajaResumen(S, c).esperado)}</b> en efectivo.</p>` }, { n: 'contado', l: '¿Cuánto contaste? (ARS)', m: 1, req: 1 }], {}, d => { const c = cajaAbierta(); if (c) upsert(S.cajas, { ...c, cierra: Date.now(), contado: monto(d.contado) }); });
}
const fItem = (it = {}, listo) => form(it.id ? 'Editar producto' : 'Nuevo producto', [{ n: 'name', l: 'Nombre', req: 1 }, { n: 'code', l: 'Código de barras (opcional)' }, { n: 'price', l: 'Precio (ARS)', m: 1, req: 1 }], it, d => {
  const name = String(d.name || '').trim(), code = String(d.code || '').trim(), price = +d.price;
  if (!name || !(price >= 0)) throw Error('Revisá nombre y precio.');
  if (code && S.items.some(x => x.code === code && x.id !== it.id)) throw Error('Ya hay otro producto con ese código.');
  const id = it.id || uid();
  upsert(S.items, { id, name, code, price });
  listo?.(id);
});
function cobrar(pago) {
  const c = cajaAbierta(), ls = ticket.filter(l => byId(S.items, l.id)); if (!c || !ls.length) return;
  const total = totTicket(), busca = n => S.entities.find(e => e.name === n && !e.usd);
  const ent = (pago === 'efectivo' ? busca('Caja') || busca('Efectivo') : busca('Mercado Pago') || busca('Banco')) || S.entities.find(e => !e.usd);
  upsert(S.tx, { id: uid(), type: 'in', amount: total, date: TODAY(), cat: 'in2', entity: ent?.id || '', caja: c.id, pago, note: 'Venta: ' + ls.map(l => l.qty + '× ' + byId(S.items, l.id).name).join(', ').slice(0, 150) });
  if (save() === false) return;
  ticket = []; cobradoEn = Date.now(); toast('Cobrado ' + fmtP(total));
}
function vCuentas() {  const er = S.entities.map(e => `<div class="row"><div class="ic" style="background:${e.color}33">${e.emoji ? ico(e.emoji) : `<i style="width:14px;height:14px;border-radius:50%;background:${e.color}"></i>`}</div><div class="m"><b>${esc(e.name)}</b></div><button class="ib" data-a="eent" data-id="${e.id}" aria-label="Editar">✎</button><button class="ib" data-a="dent" data-id="${e.id}" aria-label="Borrar">✕</button></div>`).join('');
  return `<div class="top"><b style="font-size:18px">Cuentas</b></div><small class="mut">Bancos, billeteras y tarjetas donde tenés la plata. Tocá ✎ para cambiar nombre o color y ✕ para borrar las que no usás.</small><h2>Tus cuentas<button data-a="nent">+ Agregar</button></h2>${er || '<div class="card"><small>No tenés cuentas cargadas.</small></div>'}`;
}
const vMas = () => `<div class="top"><b style="font-size:18px">Más</b></div>` + [['comp', '💳', 'Cuotas y fijos', 'Tarjetas, cuotas, servicios y suscripciones'], ['prest', '🤝', 'Préstamos y fiados', 'Lo que te deben clientes, amigos y familia, y lo que debés'], ['metas', '🎯', 'Metas de ahorro', 'Vacaciones, la moto, el aguinaldo…'], ['inv', '📈', 'Inversiones', 'Acciones, CEDEARs y cripto'], comercio() ? ['caja', '🛒', 'Caja', 'Abrir, vender, cobrar y cerrar la caja'] : ['caja', '🧾', 'Resumen de hoy', 'Lo que entró y salió hoy, para mandar por WhatsApp'], ['cuentas', '🏦', 'Cuentas', 'Bancos, billeteras y tarjetas: editá o borrá'], ['ajustes', '⚙️', 'Ajustes', 'PIN, letra grande, dólar, categorías y copias']].map(([k, e, t, d], i) => `<button class="row fade" style="--i:${i};width:100%;text-align:left" data-a="tab" data-id="${k}"><div class="ic" style="background:#8b5cf633">${ico(e)}</div><div class="m"><b>${t}</b><small>${d}</small></div><span class="mut">›</span></button>`).join('');

const isNew = () => !localStorage.getItem('fin_hello') && !S.tx.length && !S.cards.length && !S.fijos.length && !S.loans.length;
const gNudge = () => TauroSync.state().account || window.tauroStorageError || localStorage.getItem('fin_gnudge') ? '' : `<div class="card fade" style="display:flex;gap:10px;align-items:center"><div style="flex:1"><b>☁️ Guardá tus datos en Google</b><small style="display:block">Así no los perdés y los ves en todos tus equipos.</small></div><button class="btn" data-a="gsync">Conectar</button><button class="ib" data-a="gno" aria-label="No mostrar más">✕</button></div>`;
const vHello = () => gNudge() + `<div class="hello fade"><img class="logo" src="icon.svg" alt=""><h1>Tus finanzas, en orden</h1><p>Cuotas, vencimientos, gastos y préstamos en pesos. Todo en un solo lugar.</p><div class="acts" style="justify-content:center"><button class="btn" data-a="hitx">Cargar mi primer movimiento</button><button class="btn g" data-a="hicard">Tengo cuotas</button></div><p style="margin-top:16px;font-size:13px">Tip: copiá la notificación del banco y tocá “Cargar desde notificación”.</p></div>`;

const VIEWS = { mas: vMas, inicio: vInicio, cal: vCal, stats: vStats, comp: vComp, prest: vPrest, metas: vMetas, inv: vInv, caja: vCaja, cuentas: vCuentas, ajustes: vAjustes };

function render() {
  if (tab !== 'ajustes' && document.documentElement.dataset.t !== (localStorage.getItem('fin_tema') || '')) setTema(localStorage.getItem('fin_tema') || '', false); // fin de la vista previa
  const key = tab + month + filt + book, same = key === lastKey;
  lastKey = key;
  const app = document.getElementById('app');
  app.className = same ? 'noanim' : '';
  app.innerHTML = (tab === 'inicio' && isNew() ? vHello() : VIEWS[tab]()) + '<small class="mia">Made in Argentina</small>';
  document.documentElement.classList.toggle('priv', localStorage.getItem('fin_hide') === '1');
  filtrarMovs();
  sessionStorage.setItem('fin_ticket', JSON.stringify(ticket));
  if (tab === 'caja') document.getElementById('scan')?.focus({ preventScroll: true });
  const on = ['prest', 'ajustes', 'comp', 'metas', 'inv', 'cuentas', ...(comercio() ? [] : ['caja'])].includes(tab) ? 'mas' : tab, nav = TABS.filter(t => t[0] !== 'comp'), btn = ([k, l, p]) => `<button data-a="tab" data-id="${k}" class="${k === on ? 'on' : ''}"><svg viewBox="0 0 24 24">${p}</svg>${l}</button>`;
  document.getElementById('nav').innerHTML = nav.slice(0, 2).map(btn).join('') + `<button class="add" data-a="add" aria-label="Agregar"><svg viewBox="0 0 24 24">${ADD}</svg></button>` + (comercio() ? [...nav.slice(2, -1), ['caja', 'Caja', '<path d="M3 10h18v10H3zM7 10V4h10v6M7 15h10"/>'], nav.at(-1)] : nav.slice(2)).map(btn).join('');
  if (!same && !matchMedia('(prefers-reduced-motion:reduce)').matches) countUp(app);
  banner(!pro());
  window.tauroWebRefresh?.();
}

/* ---------- anuncio chico arriba (solo app Android, sin Pro) ---------- */
const AD_ID = 'ca-app-pub-7237143913002888/1310390155';
let adReady = null, adOn = false;
const AdMob = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.AdMob;
function banner(show) {
  if (!AdMob || show === adOn) return;
  adOn = show;
  if (!show) { hideAd(); return AdMob.hideBanner().catch(() => {}); }
  adInit().then(() => adOn && AdMob.showBanner({ adId: AD_ID, adSize: 'ADAPTIVE_BANNER', position: 'TOP_CENTER', margin: 0 }).then(() => document.body.classList.add('ad')).catch(() => {}));
}
const adInit = () => adReady ||= AdMob.initialize()
  .then(() => AdMob.requestConsentInfo())
  .then(c => c.isConsentFormAvailable && c.status === 'REQUIRED' ? AdMob.showConsentForm() : null)
  .catch(() => {});
const hideAd = () => document.body.classList.remove('ad');
// Anuncio con recompensa: true si lo vio entero. Sin anuncio disponible (web, sin internet, sin inventario) deja pasar.
const AD_RW = 'ca-app-pub-7237143913002888/8997308488';
async function premiado() {
  if (!AdMob) return true;
  try { await adInit(); await AdMob.prepareRewardVideoAd({ adId: AD_RW }); } catch (e) { return true; }
  let cerrar;
  const h = await AdMob.addListener('onRewardedVideoAdDismissed', () => setTimeout(() => cerrar(false), 600)); // en el bridge nativo no es promesa: await sirve igual
  const ok = await new Promise(res => {
    cerrar = res;
    AdMob.showRewardVideoAd().then(() => res(true), () => res(false)); // solo resuelve si ganó la recompensa
  });
  h?.remove();
  return ok;
}
if (AdMob) AdMob.addListener('bannerAdHidden', hideAd);

function countUp(root) {
  const els = [...root.querySelectorAll('[data-n]')], t0 = performance.now();
  const step = t => {
    const p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3);
    els.forEach(el => (el.textContent = fmt(el.dataset.n * e)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- acciones ---------- */
const byId = (arr, id) => arr.find(x => x.id === id);
// botón atrás de Android (lo llama MainActivity): cierra ventana, vuelve a Inicio, si no sale
window.atras = () => { const lock = document.getElementById('lock'); if (lock && !lock.querySelector('[data-k=x]')) return false; const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { d.close(); return true; } if (tab !== 'inicio') { tab = 'inicio'; render(); arriba(); return true; } return false; };
const A = {
  tab: id => { tab = id; verProd = false; },
  eye: () => { localStorage.setItem('fin_hide', localStorage.getItem('fin_hide') === '1' ? '' : '1'); },
  movk: k => { movk = k; },
  comer: () => { comercio() ? localStorage.removeItem('fin_comercio') : localStorage.setItem('fin_comercio', '1'); },
  nitem: () => { fItem(); return 'noren'; }, eitem: id => { fItem(byId(S.items, id)); return 'noren'; }, ditem: id => { ticket = ticket.filter(l => l.id !== id); return remove(S.items, id, '¿Borrar este producto?'); },
  tmas: id => alTicket(id), prods: () => { verProd = !verProd; },
  abrir: () => { fAbrir(); return 'noren'; }, sacar: () => { fMov(-1); return 'noren'; }, poner: () => { fMov(1); return 'noren'; }, cerrar: () => { fCerrar(); return 'noren'; },
  tmenos: id => { const l = ticket.find(x => x.id === id); if (l && --l.qty <= 0) ticket = ticket.filter(x => x !== l); },
  tvaciar: () => { ticket = []; }, cobrar,
  val: id => { toast(id); return 'noren'; },
  mpick: () => { const d = document.getElementById('pick'); d.innerHTML = '<h3>Elegí tu mascota</h3>' + mascGrid(); d.onclick = ev => ev.target === d && d.close(); d.showModal(); return 'noren'; },
  masc: id => { document.getElementById('pick').close(); if (MASC.find(m => m[0] === id)?.[2] && !pro()) { mascVer = id; toast('Vista previa. Con Pro se desbloquean todas las mascotas (en Ajustes).'); } else { mascVer = ''; localStorage.fin_masc = id; } },
  tema: id => {
    const pro = TEMAS.find(t => t[0] === id)[3];
    setTema(id, !pro || temaComprado(id));
    if (pro && !temaComprado(id)) toast('Vista previa. Con Pro se desbloquean todos los temas (en Ajustes).');
    render(); return 'noren';
  },
  gno: () => localStorage.setItem('fin_gnudge', '1'),
  gsync: () => { syncNow(false).then(render); return 'noren'; },
  gout: () => { signOut(); },
  buyM: () => { buyPro('mensual'); return 'noren'; }, buyA: () => { buyPro('anual'); return 'noren'; },
  xlsx: () => { exportXlsx(); return 'noren'; }, pdf: () => { exportPdf(); return 'noren'; }, pin: () => { setPin(); return 'noren'; },
  mm: id => { month = L.addMonths(month, +id); selDay = L.clampDay(month, +selDay.slice(8)); },
  day: id => { selDay = id; },
  cpaid: id => { const [cid, k] = id.split('|'), c = byId(S.cards, cid); if (!c) return; const i = c.paid.indexOf(+k); i < 0 ? c.paid.push(+k) : c.paid.splice(i, 1); c.updatedAt = Date.now(); },
  fpaid: id => { const [fid, m] = id.split('|'), f = byId(S.fijos, fid); if (!f) return; const p = f.paid ||= [], i = p.indexOf(m); i < 0 ? p.push(m) : p.splice(i, 1); f.updatedAt = Date.now(); },
  gcal: id => { open(gcalUrl(JSON.parse(id)), '_blank'); return 'noren'; },
  nrec: () => fRec(), erec: id => fRec(byId(S.recs, id)), drec: id => remove(S.recs, id, '¿Borrar este recordatorio?'),
  aviso: () => fAviso(),
  exact: () => { LN.checkExactNotificationSetting().then(r => r.exact_alarm === 'granted' ? toast('Ya está activado: los avisos llegan a horario.') : LN.changeExactNotificationSetting()).catch(() => toast('Tu Android no necesita este permiso.')); return 'noren'; },
  ics: () => { bajar(`vencimientos-${TODAY()}.ics`, 'text/calendar', icsTxt(), 'Pasar vencimientos a…'); toast('Abrí el archivo para sumarlo a tu calendario.'); return 'noren'; },
  etx: id => fTx(byId(S.tx, id)), dtx: id => { const t = byId(S.tx, id); return t ? delTx(t) : 'noren'; },
  cpay: id => { const c = byId(S.cards, id); if (!c) return; const k = L.cuotas(c).find(x => !c.paid.includes(x.k))?.k; if (k) { c.paid.push(k); c.updatedAt = Date.now(); if (L.cuotas(c).every(x => c.paid.includes(x.k))) festejo(); } },
  cundo: id => { const c = byId(S.cards, id); if (!c) return; c.paid.sort((a, b) => a - b).pop(); c.updatedAt = Date.now(); },
  capture: kind => { const captureBook = book; window.TauroCapture.start({ kind, identity: () => `${window.TauroSync?.identity?.() || 'local'}|${book}`, notify: toast, onDraft: draft => { if (book !== captureBook) return; (kind === 'card' ? fCard : fLoan)(draft); const p = document.createElement('p'); p.textContent = 'Borrador desde captura: corregí los datos. Solo se agrega al tocar Guardar. Los importes son en pesos argentinos.'; document.getElementById('frm').querySelector('h3').after(p); } }); return 'noren'; },
  ncard: () => fCard(), ecard: id => fCard(byId(S.cards, id)), dcard: id => remove(S.cards, id, '¿Borrar esta compra en cuotas?', () => dropTx(t => t.adj && t.id.startsWith(id + '-'))),
  nfijo: () => fFijo(), efijo: id => fFijo(byId(S.fijos, id)), dfijo: delFijo,
  eloan: id => fLoan(byId(S.loans, id)), dloan: id => remove(S.loans, id, '¿Borrar este préstamo?'), pay: id => fPay(byId(S.loans, id)),
  nent: () => fEnt(mon === 'usd' ? { usd: 1 } : {}),
  mon: k => { if (k === 'usd' && !S.entities.some(e => e.usd)) { upsert(S.entities, { id: uid(), name: 'Dólares', color: '#2e9e5b', usd: 1 }); save(); } mon = k; filt = ''; localStorage.setItem('fin_mon', k); }, eent: id => fEnt(byId(S.entities, id)), dent: id => remove(S.entities, id, '¿Borrar la cuenta? Los movimientos ya cargados quedan sin cuenta.'),
  ncat: () => fCat(), ecat: id => fCat(byId(S.cats, id)), dcat: id => remove(S.cats, id, '¿Borrar la categoría? Lo cargado queda sin categoría.'),
  rtx: id => { const { id: _, updatedAt, ...t } = byId(S.tx, id); fTx({ ...t, date: TODAY() }); },
  ngoal: () => { if (V().goals.length >= 1 && !pro()) { toast('La versión gratis tiene 1 meta. Con Pro, todas las que quieras.'); return 'noren'; } fGoal(); },
  ninv: () => { if (S.inv.length >= 3 && !pro()) { toast('La versión gratis tiene 3 activos. Con Pro, sin límite.'); return 'noren'; } fInv(); },
  einv: id => fInv(byId(S.inv, id)), dinv: id => remove(S.inv, id, '¿Borrar este activo?'), pxup: () => { traerPrecios(1); return 'noren'; },
  egoal: id => fGoal(byId(S.goals, id)), dgoal: id => remove(S.goals, id, '¿Borrar esta meta?'), gadd: id => fAporte(byId(S.goals, id)),
  nbook: () => { if (!pro() && S.books.length) { toast('Gratis: 1 cuenta aparte. Con Pro, todas las que quieras.'); return 'noren'; } fBook(); },
  intro: () => { intro(); return 'noren'; },
  waCaja: () => { premiado().then(ok => ok ? open('https://wa.me/?text=' + encodeURIComponent(cajaTxt), '_blank') : toast('Mirá el anuncio completo para mandarlo.')); return 'noren'; },
  dbook: id => { if (book === id) { book = ''; localStorage.removeItem('fin_book'); } return remove(S.books, id, '¿Borrar la cuenta? Lo cargado en ella deja de verse.'); },
  resumen: () => {
    const t = `Mi plata en ${mesN(month)} 💸\n` + resumen(V(), month).map(([x]) => '• ' + x).join('\n') + '\n\nHecho con Tauro Finanzas';
    navigator.share ? navigator.share({ text: t }).catch(() => {}) : open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
    return 'noren';
  },
  dusar: v => { localStorage.setItem('fin_dolar', v); toast(`Guardé ${fmtP(+v)} para tus gastos en dólares.`); return 'noren'; },
  dolar: () => fDolar(),
  dolarapi: () => { traerDolares(true); return 'noren'; },
  big: () => { const on = document.documentElement.classList.toggle('big'); on ? localStorage.setItem('fin_big', 1) : localStorage.removeItem('fin_big'); },
  add: () => ({ prest: fLoan, comp: fCard, metas: A.ngoal, inv: A.ninv }[tab] || fTx)(),
  exp: () => { bajar(`finanzas-${TODAY()}.json`, 'application/json', JSON.stringify(S), 'Guardar copia en…'); return 'noren'; },
  imp: () => { document.getElementById('file').click(); return 'noren'; },
  csv: () => { document.getElementById('csv').click(); return 'noren'; },
  paste: () => fPaste(),
  dayadd: () => fTx({ date: selDay }),
  forgot: () => fForgot(), move: () => fMove(), filtent: id => { filt = filt === id ? '' : id; arriba(); },
  notif: () => { notifOn ? NOTIF.openSettings() : ask(NOTIF_AVISO, 'Acepto, ir a Ajustes', 'Ahora no').then(ok => ok && NOTIF.openSettings()); return 'noren'; },
  nnot: () => localStorage.setItem('fin_notif_no', '1'),
  nrev: () => { const q = notifQ(), t = q.shift(); setNotifQ(q); suggest(t); },
  nskip: () => setNotifQ([]),
  hitx: () => { localStorage.setItem('fin_hello', 1); setTimeout(fTx, 0); },
  hicard: () => { localStorage.setItem('fin_hello', 1); setTimeout(fCard, 0); },
};
document.addEventListener('input', e => { if (!e.target.matches?.('[data-paga]')) return; e.target.value = fmtIn(e.target.value); const v = parseIn(e.target.value) - totTicket(); document.getElementById('vuelto').textContent = !e.target.value ? '' : v >= 0 ? 'Vuelto: ' + fmtP(v) : 'Falta: ' + fmtP(-v); });
addEventListener('storage', e => { // otra pestaña guardó: sin esto, la próxima escritura de ésta le pisa las ventas
  if (e.key !== KEY || !e.newValue) return;
  try { S = migrate(JSON.parse(e.newValue)); } catch { return; }
  render();
});
document.addEventListener('keydown', e => { // el lector de códigos tipea el código y manda Enter
  if (e.key !== 'Enter' || !e.target.matches?.('[data-scan]')) return;
  e.preventDefault(); scan(e.target.value); render();
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.tagName === 'SELECT') return;
  if (Date.now() - cobradoEn < 500) return; // el 2º toque de un doble clic cae en lo que quedó debajo
  if (A[b.dataset.a](b.dataset.id) === 'noren') return;
  save(); render();
});
// En el celu, la lista nativa de los <select> se ve blanca y vieja: se muestra una hoja con el estilo de la app.
document.addEventListener('pointerdown', e => {
  const sel = e.target.closest('select');
  if (!sel || !matchMedia('(pointer:coarse)').matches) return;
  e.preventDefault();
  const d = document.getElementById('pick');
  d.innerHTML = `<h3>${esc(sel.getAttribute('aria-label') || sel.closest('label')?.firstChild?.textContent || 'Elegí')}</h3>` + [...sel.options].map((o, i) => `<button type="button" class="row${o.selected ? ' on' : ''}" data-i="${i}">${esc(o.text)}${o.selected ? '<b style="margin-left:auto">✓</b>' : ''}</button>`).join('');
  const t0 = Date.now(); // el click del mismo toque cae en el fondo: no cerrar por eso
  d.onclick = ev => { const b = ev.target.closest('[data-i]'); if (ev.target === d && Date.now() - t0 < 500) return; if (b) { sel.selectedIndex = +b.dataset.i; sel.dispatchEvent(new Event('change', { bubbles: true })); } if (b || ev.target === d) d.close(); };
  d.showModal();
});
document.addEventListener('change', e => {
  if (e.target.dataset.a === 'filt') { filt = e.target.value; render(); }
  if (e.target.dataset.a === 'book' && e.target.value === '+') { render(); A.nbook(); return; }
  if (e.target.dataset.a === 'book') { book = e.target.value; localStorage.setItem('fin_book', book); render(); }
  if (e.target.id === 'csv') {
    if (!e.target.files?.[0]) return;
    if (e.target.files[0].size > window.TauroGuard.MAX_BYTES) { e.target.value = ''; return toast('El archivo supera 32 MB. No se importó.'); }
    const importOwner = window.TauroSync.identity(), importBook = book;
    const sameImportOwner = () => importOwner === window.TauroSync.identity() && importBook === book;
    const r = new FileReader();
    r.onload = () => { if (!sameImportOwner()) return toast('Cambió la cuenta; se canceló la importación.');
      const rows = L.parseCsv(r.result), key = t => `${t.date}|${t.type === 'in' ? 1 : -1}${t.amount}|${t.note}`, seen = new Set(S.tx.map(key));
      if (rows.invalidRows?.length) return toast('CSV: revisá la fila '+rows.invalidRows[0]+'. No se importó ningún movimiento.');
      if (rows.some(x => !window.TauroGuard.isDate(x.date) || !Number.isFinite(x.amount))) return toast('El CSV contiene fechas o montos inválidos. No se importó.');
      let added = 0;
      for (const x of rows) { const t = { id: uid(), type: x.amount > 0 ? 'in' : 'out', amount: Math.abs(x.amount), date: x.date, cat: '', entity: '', note: x.note, book, updatedAt: Date.now() }; if (!seen.has(key(t))) { seen.add(key(t)); S.tx.push(t); added++; } }
      if (save() === false) return render();
      render();
      toast(rows.length ? `Importados: ${added}. Repetidos (omitidos): ${rows.length - added}.` : 'No pude leer movimientos. Revisá que tenga columnas de fecha y monto.');
    };
    r.readAsText(e.target.files[0]); e.target.value = '';
  }
  if (e.target.id === 'file') {
    if (!e.target.files?.[0]) return;
    if (e.target.files[0].size > window.TauroGuard.MAX_BYTES) { e.target.value = ''; return toast('El archivo supera 32 MB. No se importó.'); }
    const importOwner = window.TauroSync.identity(), importBook = book;
    const sameImportOwner = () => importOwner === window.TauroSync.identity() && importBook === book;
    const r = new FileReader();
    r.onload = () => { if (!sameImportOwner()) return toast('Cambió la cuenta; se canceló la importación.'); let d; try { d = migrate(window.TauroGuard.parse(r.result)); } catch { return toast('Archivo inválido'); } ask('Esto reemplaza todos tus datos por los del archivo. ¿Seguir?', 'Restaurar').then(y => { if (y && sameImportOwner()) { window.tauroStorageError = false; S = d; const saved = save(); render(); if (saved !== false) toast('Copia restaurada ✓'); } }); };
    r.readAsText(e.target.files[0]); e.target.value = '';
  }
});

// Tutorial de primera vez (también desde Ajustes).
const INTRO = [ // [emoji, título, texto, pregunta negocio, pestaña atrás, parte que se encuadra y marca]
  ['👋', '¡Bienvenido!', 'Te muestro la app en un minuto. Si no querés, tocá Omitir: está también en Ajustes.'],
  ['➕', 'Cargar es fácil', `Tocá el + para anotar un gasto o un ingreso. Si es en cuotas, prendé "En cuotas".${NOTIF ? ' En el celu también puede leer tus avisos de pago.' : ''}`, 0, 'inicio'],
  ['🏠', 'Inicio', 'Tu saldo del mes, lo que gastaste y lo que entró. Más abajo: el dólar y tus cuentas.', 0, 'inicio', '.hero'],
  ['📅', 'Calendario', 'Tocá un día para ver qué gastaste, anotar algo o poner un recordatorio.', 0, 'cal', '.cal'],
  ['📊', 'Gráficos', 'En qué se te va la plata y un resumen para mandar por WhatsApp.', 0, 'stats', 'main .card'],
  ['💳', 'Cuotas y fijos', 'Tarjetas, cuotas, alquiler y servicios. Te avisa antes de que venzan.', 0, 'comp', 'main .card'],
  ['🤝', 'Préstamos y fiados', 'Lo que te deben y lo que debés. Anotás cada pago y ves cuánto falta.', 0, 'prest', 'main .grid3'],
  ['🎯', 'Más', 'Metas de ahorro, caja y Ajustes: PIN, letra grande y copia en Drive.', 0, 'mas'],
  ['💼', '¿Tenés un negocio?', 'Va en una cuenta aparte. Arriba elegís "Personal" o "Negocio".', 1, 'inicio', 'main .top'],
  ['⭐', 'Tu espacio web', 'Usá tus cuentas desde el navegador. Conectá Google para sincronizar con Android. Excel y PDF están disponibles; Pro de Android todavía no se vincula con la web.']
];
const GSLIDE = ['☁️', 'Guardá todo en tu Google', 'Conectá tu cuenta y tus datos quedan en tu Drive: si cambiás de celu o usás la web, aparecen solos. Nadie más los ve.'];
const intro = (i = 0) => {
  const d = document.getElementById('intro'), m = document.querySelector('main'), gs = i === 0 && !TauroSync.state().account, [e, t, x, neg, tb, sel] = gs ? GSLIDE : INTRO[i], last = i === INTRO.length - 1;
  if (tb && tab !== tb) { tab = tb; render(); } // la pestaña que se explica queda visible atrás
  document.querySelectorAll('.hl').forEach(x => x.classList.remove('hl'));
  document.querySelector(i === 1 ? '#nav .add' : tb ? `#nav [data-id="${['comp', 'prest'].includes(tb) ? 'mas' : tb}"]` : null)?.classList.add('hl'); // marca dónde se toca
  const el = sel && document.querySelector(sel); el?.classList.add('hl');
  d.onclose = () => { localStorage.setItem('fin_intro', '2'); m.style.paddingBottom = ''; document.querySelectorAll('.hl').forEach(x => x.classList.remove('hl')); if (tab !== 'inicio') { tab = 'inicio'; render(); } arriba(); }; // visto recién al cerrarlo
  d.innerHTML = `<div class="intro"><div class="ih"><span>${e}</span><b>${t}</b><div class="dots">${INTRO.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div></div><p>${x}</p><div class="acts">${gs ? '<button class="btn g" data-i="next">Ahora no</button><button class="btn" data-i="g" autofocus>Conectar con Google</button>' : neg && !S.books.length ? '<button class="btn g" data-i="next">Solo personal</button><button class="btn" data-i="neg">Crear "Negocio"</button>' : `${last ? '' : '<button class="btn g" data-i="end">Omitir</button>'}<button class="btn" data-i="next" autofocus>${last ? 'Empezar' : 'Siguiente'}</button>`}</div></div>`;
  d.onclick = ev => {
    const k = ev.target.dataset?.i; if (!k) return;
    if (k === 'neg') { upsert(S.books, { id: uid(), name: 'Negocio' }); if (save() === false) return render(); render(); toast('Listo: arriba elegís Personal o Negocio.'); }
    if (k === 'g') return syncNow(false).finally(() => d.open && intro(i + 1));
    if (k === 'end' || last) return d.close();
    intro(i + 1);
  };
  const nav = document.getElementById('nav');
  d.style.marginBottom = (innerHeight - nav.getBoundingClientRect().top + 8) + 'px'; // el cartel queda justo arriba de la barra, Siguiente siempre en el mismo lugar
  if (!d.open) d.showModal();
  m.style.paddingBottom = (d.offsetHeight + 140) + 'px'; // deja lugar para subir cualquier parte por encima del cartel
  const top = parseFloat(getComputedStyle(m).paddingTop) - 8, bot = d.getBoundingClientRect().top - 12; // zona libre entre el encabezado y el cartel
  let y = 0;
  if (el) { const r = el.getBoundingClientRect(), a = r.top + scrollY; y = Math.max(0, Math.min(a + r.height - bot, a - top)); } // sube lo justo para que la parte entre completa
  scrollTo({ top: y, behavior: 'smooth' });
};

save();
// Arranca con Pesos | Dólares arriba: "Made in Argentina" queda escondido justo encima y aparece si subís
function arriba() { if (innerWidth >= 1050) return scrollTo(0, 0); const m = document.querySelector('.top .mia'), t = document.querySelector('.top .mon'); scrollTo(0, m && t ? t.getBoundingClientRect().top - m.getBoundingClientRect().top : 0); }
render(); arriba();
if (innerWidth < 1050 && localStorage.getItem('fin_intro') !== '2' && !localStorage.getItem('fin_pin_' + TauroSync.identity())) intro(); // '2': el tour nuevo se ofrece una vez también a quien vio el viejo
// Entra por "Compartir" desde otra app (share_target del manifest).
{ const q = new URLSearchParams(location.search), sh = [q.get('title'), q.get('text')].filter(Boolean).join('\n');
  if (sh) { history.replaceState(null, '', location.pathname); suggest(sh); } }
notifCheck();
// Avisos: días/hora de aviso() (o el mismo día si ya pasó); recordatorios a su hora. Se reprograman al guardar.
const LN = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.LocalNotifications;
let lnT;
const avisos = () => LN && (clearTimeout(lnT), lnT = setTimeout(async () => {
  try {
    if ((await LN.requestPermissions()).display !== 'granted') return;
    const p = await LN.getPending(); if (p.notifications.length) await LN.cancel({ notifications: p.notifications.map(n => ({ id: n.id })) });
    const now = Date.now(), list = [];
    const { d: dd, h } = aviso(), ex = (await LN.checkExactNotificationSetting().catch(() => ({}))).exact_alarm === 'granted'; // sin permiso, el plugin abriría Ajustes en cada guardado
    for (const e of L.upcoming(S, TODAY(), 31)) {
      const day = new Date(e.date + 'T00:00'), at = new Date(day);
      if (e.rec) { const [H, M] = (e.time || '09:00').split(':'); at.setHours(+H, +M); }
      else { at.setDate(at.getDate() - dd); at.setHours(h); if (at <= now) at.setTime(day.setHours(h)); }
      const n = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(e.date + 'T00:00')) / -864e5), when = n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`;
      if (at > now) list.push({ id: list.length + 1, title: e.rec ? '🔔 Recordatorio' : `${when} ${cobro(e) ? 'cobrás' : 'vence'}`, body: e.rec ? e.label : `${e.label} · ${fmtP(e.ars)}`, schedule: { at, allowWhileIdle: true }, isExactNotification: ex });
    }
    if (list.length) await LN.schedule({ notifications: list.slice(0, 60) });
  } catch (e) {}
}, 1500));
window.avisos = avisos; avisos();
document.addEventListener('visibilitychange', () => { if (!document.hidden) notifCheck(); });
// En la app nativa los archivos vienen del APK: un service worker viejo (restaurado por el backup de Android) mostraría la versión anterior.
if (window.Capacitor?.isNativePlatform?.()) navigator.serviceWorker?.getRegistrations().then(rs => Promise.all([...rs.map(r => r.unregister()), caches.keys().then(k => Promise.all(k.map(x => caches.delete(x))))])).then(() => navigator.serviceWorker.controller && location.reload());
else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
