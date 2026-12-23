// Lógica pura (sin DOM). Todo en pesos argentinos. Se usa en el navegador y en test.js (node).
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dstr(new Date());
const addMonths = (month, d) => { const [y, m] = month.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
// Fecha de un día dentro de un mes; si el día no existe (31 en feb) usa el último.
const clampDay = (month, day) => { const [y, m] = month.split('-').map(Number); return `${month}-${pad(Math.min(day, new Date(y, m, 0).getDate()))}`; };

const cuotas = c => Array.from({ length: c.n }, (_, k) => ({ k: k + 1, date: clampDay(addMonths(c.first, k), c.day), amount: (Math.floor(Math.round(c.total * 100) / c.n) + (k < Math.round(c.total * 100) % c.n ? 1 : 0)) / 100 }));
// Recargo de una compra en cuotas: total vs precio de contado.
const recargo = (contado, total, n) => ({ cuota: total / n, extra: total - contado, pct: contado > 0 ? (total - contado) / contado * 100 : 0 });
const loanBalance = l => l.amount - l.pays.reduce((s, p) => s + p.amount, 0);
const fijoDate = (f, month) => (f.start <= month ? clampDay(month, f.day) : null);
// Meses pagados de un fijo hasta una fecha, como movimientos. Id fijo por mes: si dos dispositivos los separan, la sincronización no los duplica.
const fijoPast = (f, until) => { const r = []; for (let m = f.start; clampDay(m, f.day) <= until; m = addMonths(m, 1)) if (f.paid?.includes(m)) r.push({ id: `${f.id}-${m}`, type: f.type, amount: f.amount, date: clampDay(m, f.day), cat: f.cat || '', entity: f.entity || '', note: f.desc }); return r; };

// Números de cuota pagadas: lista manual c.paid; sin ella (datos viejos) cuentan las vencidas.
const paidKs = (c, today) => c.paid ? c.paid : cuotas(c).filter(q => q.date < today).map(q => q.k);
function monthSummary(S, month) {
  let inc = 0, exp = 0, cuo = 0, fij = 0;
  for (const t of S.tx) if (t.date.startsWith(month) && !t.adj) t.type === 'in' ? (inc += t.amount) : (exp += t.amount);
  for (const c of S.cards) for (const q of cuotas(c)) if (q.date.startsWith(month)) cuo += q.amount;
  for (const f of S.fijos) if (fijoDate(f, month)) f.type === 'in' ? (inc += f.amount) : (fij += f.amount);
  const spent = exp + cuo + fij;
  return { inc, exp, cuo, fij, spent, net: inc - spent };
}

// Deuda de tarjetas pendiente (vencimiento >= hoy), total y por mes.
function debt(S, today) {
  const byMonth = {};
  let total = 0, next = null; // next: la cuota impaga más vieja (atrasada o próxima)
  for (const c of S.cards) for (const q of cuotas(c)) {
    if (paidKs(c, today).includes(q.k)) continue;
    total += q.amount;
    if (!next || q.date < next.date) next = { ...q, desc: c.desc, n: c.n };
    const m = q.date < today ? today.slice(0, 7) : q.date.slice(0, 7); // atrasadas: se pagan este mes
    byMonth[m] = (byMonth[m] || 0) + q.amount;
  }
  return { total, byMonth, next };
}

function loansTotals(S) {
  let owedToMe = 0, iOwe = 0;
  for (const l of S.loans) l.dir === 'me' ? (owedToMe += loanBalance(l)) : (iOwe += loanBalance(l));
  return { owedToMe, iOwe };
}

// Eventos de un día: movimientos, cuotas y gastos fijos.
function dayEvents(S, date) {
  const month = date.slice(0, 7);
  const ev = S.tx.filter(t => t.date === date).map(t => ({ kind: t.type, ars: t.amount, label: t.note || '', cat: t.cat, ent: t.entity, id: t.id }));
  for (const c of S.cards) for (const q of cuotas(c)) if (q.date === date) ev.push({ kind: 'cuota', ars: q.amount, label: `${c.desc} ${q.k}/${c.n}`, cat: 'cuotas', ent: c.entity, card: c.id, k: q.k, paid: !!c.paid?.includes(q.k) });
  for (const f of S.fijos) if (fijoDate(f, month) === date) ev.push({ kind: f.type === 'in' ? 'in' : 'fijo', ars: f.amount, label: f.desc, cat: f.cat, ent: f.entity, fijo: f.id, paid: !!f.paid?.includes(month) });
  for (const l of S.loans || []) { const b = loanBalance(l); if (l.due === date && b > 0) ev.push({ kind: 'prest', ars: b, label: `${l.dir === 'me' ? 'Te paga' : 'Le pagás a'} ${l.person}`, cat: '', loan: l.id, dir: l.dir }); }
  for (const r of S.recs || []) if (r.date === date || (r.rep && r.date < date && clampDay(month, +r.date.slice(8)) === date)) ev.push({ kind: 'rec', ars: 0, label: r.desc, time: r.time, cat: '', rec: r.id });
  return ev;
}

// Gasto del mes por segmento (cuotas van como segmento 'cuotas') y por entidad.
function spendBy(S, month) {
  const cat = {}, ent = {};
  const add = (c, e, a) => { cat[c] = (cat[c] || 0) + a; ent[e] = (ent[e] || 0) + a; };
  for (const t of S.tx) if (t.type === 'out' && !t.adj && t.date.startsWith(month)) add(t.cat || '', t.entity, t.amount);
  for (const c of S.cards) for (const q of cuotas(c)) if (q.date.startsWith(month)) add('cuotas', c.entity, q.amount);
  for (const f of S.fijos) if (fijoDate(f, month) && f.type !== 'in') add(f.cat || '', f.entity, f.amount);
  return { cat, ent };
}

// Ingreso del mes por categoría y por entidad (movimientos y fijos de ingreso).
function incomeBy(S, month) {
  const cat = {}, ent = {};
  const add = (c, e, a) => { cat[c] = (cat[c] || 0) + a; ent[e] = (ent[e] || 0) + a; };
  for (const t of S.tx) if (t.type === 'in' && !t.adj && t.date.startsWith(month)) add(t.cat || '', t.entity, t.amount);
  for (const f of S.fijos) if (fijoDate(f, month) && f.type === 'in') add(f.cat || '', f.entity, f.amount);
  return { cat, ent };
}

// Últimos n meses terminando en endMonth: [{m, inc, spent, incBy}]
const series = (S, endMonth, n) => Array.from({ length: n }, (_, i) => { const m = addMonths(endMonth, i - n + 1); const s = monthSummary(S, m); return { m, inc: s.inc, spent: s.spent, incBy: incomeBy(S, m).cat }; });


// "$ 12.500,50" / "12500" / "12.500" -> número
const parseAmt = value => {
  let t = String(value).trim().replace(/^(-?)\s*(?:ARS|USD|US\$|\$)\s*/i, '$1').replace(/\s/g, '');
  if (!/^-?\d[\d.,]*$/.test(t)) return NaN;
  const dot=t.lastIndexOf('.'), comma=t.lastIndexOf(',');
  if(dot>=0&&comma>=0){
    const dec=dot>comma?'.':',', group=dec==='.'?',':'.';
    const parts=t.split(dec);if(parts.length!==2||!/^\d{1,2}$/.test(parts[1]))return NaN;
    const whole=parts[0].replace(/^-/, '');
    if(!new RegExp('^\\d{1,3}(\\'+group+'\\d{3})+$').test(whole))return NaN;
    t=parts[0].split(group).join('')+'.'+parts[1];
  }else if(/^-?\d{1,3}([.,]\d{3})+$/.test(t))t=t.replace(/[.,]/g,'');
  else if(!/^-?\d+(?:[.,]\d{1,2})?$/.test(t))return NaN;
  return Number(t.replace(',', '.'));
};

// Notificación / mail pegado -> movimiento sugerido, o null si no hay monto.
function parseText(text) {
  const m = String(text).match(/\$\s*(-?[\d.]+(?:,\d{1,2})?)/);
  if (!m) return null;
  const amount = Math.abs(parseAmt(m[1]));
  if (!amount) return null;
  const type = /recibiste|recibid[oa]|acreditad[oa]|te lleg[oó]|te (?:transfirieron|enviaron|depositaron)|cobraste|acreditamos|acreditaci[oó]n|ingres[oó]/i.test(text) ? 'in' : 'out';
  const mm = text.match(/(?:pagaste|compraste|enviaste|transferiste|recibiste|cobraste)[^$]*\$\s*[\d.,]+\s*(?:en|a|de)\s+([^.\n]+)/i);
  const note = (mm ? mm[1] : text.split('\n')[0]).trim().slice(0, 40);
  return { type, amount, note, date: todayStr() };
}

// Extracto CSV (Mercado Pago, bancos) -> [{date, amount (con signo), note}]. Detecta columnas por nombre.
function parseCsv(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0][0].match(/;/g) || []).length > (lines[0][0].match(/,/g) || []).length ? ';' : ',';
  const cut = l => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o.map(x => x.trim()); };
  const h = cut(lines[0][0]).map(x => x.toLowerCase());
  const col = re => h.findIndex(x => re.test(x));
  const [iD, iA, iN] = [col(/fecha|date/), col(/monto|importe|amount|valor|total/), col(/descrip|detalle|concepto|motivo|nombre/)];
  if (iD < 0 || iA < 0) return [];
  const out = [], invalidRows = [];
  Object.defineProperty(out, 'invalidRows', { value: invalidRows });
  for (const [l, row] of lines.slice(1)) {
    const c = cut(l);
    if(c.length !== h.length || (l.match(/"/g)||[]).length % 2){invalidRows.push(row);continue;}
    const d = c[iD].match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})|(\d{4})-(\d{2})-(\d{2})/), amount = parseAmt(c[iA]);
    if (!d || !Number.isFinite(amount)) { invalidRows.push(row); continue; }
    if (!amount) continue;
    const date = d[4] ? `${d[4]}-${d[5]}-${d[6]}` : `${d[3]}-${pad(d[2])}-${pad(d[1])}`, t = new Date(date + 'T00:00:00Z');
    if (isNaN(t) || t.toISOString().slice(0, 10) !== date) { invalidRows.push(row); continue; } // 31/02 no existe
    out.push({ date, amount, note: iN >= 0 ? c[iN].slice(0, 40) : '' });
  }
  return out;
}

// Gasto diario disponible: lo que sobra del mes dividido los días que faltan (hoy incluido).
const dailyBudget = (S, today) => { const m = today.slice(0, 7), [y, mo] = m.split('-').map(Number), left = new Date(y, mo, 0).getDate() - +today.slice(8) + 1; return Math.max(0, monthSummary(S, m).net) / left; };

// Saldo que debería haber hoy (en una entidad o en total): movimientos + fijos y cuotas ya vencidos y marcados como pagados.
function balance(S, today, ent) {
  const ok = x => !ent || x.entity === ent;
  let b = 0;
  for (const t of S.tx) if (t.date <= today && ok(t)) b += t.type === 'in' ? t.amount : -t.amount;
  for (const c of S.cards) if (ok(c)) for (const q of cuotas(c)) if (q.date <= today && paidKs(c, today).includes(q.k)) b -= q.amount;
  for (const f of S.fijos) if (ok(f)) for (let m = f.start; m <= today.slice(0, 7); m = addMonths(m, 1)) if (f.paid?.includes(m) && fijoDate(f, m) <= today) b += f.type === 'in' ? f.amount : -f.amount;
  return b;
}

// Saldo en US$ de una cuenta en dólares: lo cargado en dólares suma su monto en US$; lo cargado en pesos se pasa a su cotización (o a la de hoy).
// shortcut: no cuenta cuotas ni fijos asignados a la cuenta dólar; sumarlos si alguien los usa ahí.
function usdBalance(S, today, ent, rate) {
  let b = 0;
  for (const t of S.tx) if (t.date <= today && t.entity === ent) { const u = t.usd ?? t.amount / (t.rate || rate || Infinity); b += t.type === 'in' ? u : -u; }
  return b;
}

// Cuotas, fijos, préstamos y recordatorios pendientes entre hoy y hoy+days.
function upcoming(S, today, days) {
  const out = [];
  for (let i = 0; i <= days; i++) { const t = new Date(today + 'T00:00'); t.setDate(t.getDate() + i); const d = dstr(t); for (const e of dayEvents(S, d)) if ((e.card || e.fijo || e.loan || e.rec) && !e.paid) out.push({ ...e, date: d }); }
  return out;
}
// Lo que venció y sigue sin saldar: préstamos y fijos sin marcar (no tocan el saldo hasta que se marcan, así que no pueden desaparecer de la lista).
function overdue(S, today) {
  const due = f => { const r = []; for (let m = f.start; m <= today.slice(0, 7); m = addMonths(m, 1)) if (!f.paid?.includes(m)) r.push(fijoDate(f, m)); return r; };
  const dates = new Set([...S.loans.map(l => l.due), ...S.fijos.flatMap(due)].filter(d => d && d < today));
  return [...dates].sort().flatMap(d => dayEvents(S, d).filter(e => !e.paid && (e.loan || e.fijo)).map(e => ({ ...e, date: d })));
}
// Une dos copias (este equipo + la nube): por id gana el registro con updatedAt mayor; una baja
// (tombstone) borra el registro salvo que se haya editado después. Nunca pierde registros nuevos de ninguno.
const COLS = ['entities', 'cats', 'tx', 'cards', 'fijos', 'loans', 'goals', 'books', 'recs', 'inv', 'items', 'cajas'];
function merge(a, b) {
  // Rechazar IDs incompletos evita perder registros al unir copias.
  for(const state of [a,b])for(const k of COLS){const seen=new Set();for(const r of state[k]||[]){if(r.id==null||r.id===''||seen.has(r.id))throw Error('Copia con IDs ausentes o repetidos: '+k+'. No se unieron las copias.');seen.add(r.id);}}

  for(const state of [a,b])for(const r of state.del||[])if(r.id==null||r.id==='')throw Error('Copia con IDs ausentes: del. No se unieron las copias.');
  const del = new Map();
  for (const d of [...(a.del || []), ...(b.del || [])]) if (!(del.get(d.id) >= d.at)) del.set(d.id, d.at);
  const out = { ...a, del: [...del].map(([id, at]) => ({ id, at })) };
  const known = {};
  for (const k of COLS) {
    const m = new Map();
    for (const r of [...(a[k] || []), ...(b[k] || [])]) { const o = m.get(r.id); if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) m.set(r.id, r); }
    known[k] = [...m.values()]; out[k] = known[k].filter(r => !(del.get(r.id) >= (r.updatedAt || 0)));
  }
  const paymentKeys = pays => {
    const counts = new Map();
    return (pays || []).map(p => { const base = `${p.date}|${p.amount}`, n = (counts.get(base) || 0) + 1; counts.set(base, n); return [p.id || `legacy:${base}|${n}`, p]; });
  };
  out.loans = (out.loans || []).map(loan => {
    const left = (a.loans || []).find(x => x.id === loan.id), right = (b.loans || []).find(x => x.id === loan.id);
    return left && right && left.amount === right.amount ? { ...loan, pays: [...new Map([...paymentKeys(left.pays), ...paymentKeys(right.pays)]).values()] } : loan;
  });
  // Dos equipos pueden anotar retiros en la misma caja: se juntan, como los pagos de un préstamo.
  out.cajas = out.cajas.map(c => {
    const l = (a.cajas || []).find(x => x.id === c.id), r = (b.cajas || []).find(x => x.id === c.id);
    return l && r ? { ...c, movs: [...new Map([...(l.movs || []), ...(r.movs || [])].map(m => [m.id, m])).values()] } : c;
  });
  // Cada equipo nuevo creaba "Banco", "Efectivo", etc. con id al azar: al unir quedaban dobles.
  // Se queda la de id menor (igual en todos los equipos), se reapuntan los movimientos y la otra se da de baja.
  for (const [k, ref, flag] of [['entities', 'entity', 'usd'], ['cats', 'cat', 'in']]) {
    const keep = new Map(), map = new Map(), key = r => String(r.name || '').trim().toLowerCase() + '|' + (r[flag] ? 1 : 0);
    for (const r of [...out[k]].sort((x, y) => (x.id < y.id ? -1 : 1))) if (!keep.has(key(r))) keep.set(key(r), r.id);
    // también las ya borradas: otro equipo pudo unirlas antes y acá siguen llegando movimientos con el id viejo
    for (const r of known[k]) { const id = keep.get(key(r)); if (id && id !== r.id) map.set(r.id, id); }
    if (!map.size) continue;
    const gone = out[k].filter(r => map.has(r.id));
    out[k] = out[k].filter(r => !map.has(r.id));
    for (const c of COLS) out[c] = (out[c] || []).map(r => (map.has(r[ref]) ? { ...r, [ref]: map.get(r[ref]), updatedAt: (r.updatedAt || 0) + 1 } : r));
    for (const { id } of gone) out.del.push({ id, at: Date.now() });
  }
  for(const loan of out.loans)if((loan.pays||[]).reduce((sum,p)=>sum+p.amount,0)-loan.amount>0.005)throw Error('Los pagos combinados superan el préstamo. Revisá ambas copias; no se reemplazaron.');
  return out;
}
// "Qué pasó con tu plata": vs mes anterior, categoría que más subió/bajó, gasto más grande, promedio diario y día de la semana que más gastás.
function insights(S, month, today) {
  const prev = addMonths(month, -1), s = monthSummary(S, month), p = monthSummary(S, prev), a = spendBy(S, month).cat, b = spendBy(S, prev).cat;
  const ch = Object.keys(b).filter(k => b[k] > 0).map(k => ({ cat: k, pct: Math.round(((a[k] || 0) - b[k]) / b[k] * 100) })).sort((x, y) => y.pct - x.pct);
  const out = S.tx.filter(t => t.type === 'out' && !t.adj && t.date.startsWith(month)), wd = [0, 0, 0, 0, 0, 0, 0];
  for (const t of out) wd[new Date(t.date + 'T12:00').getDay()] += t.amount; // solo gastos variables: fijos y cuotas caen siempre el mismo día
  const [y, m] = month.split('-').map(Number), days = today.startsWith(month) ? +today.slice(8) : new Date(y, m, 0).getDate();
  return { spent: s.spent, prevSpent: p.spent, diff: s.spent - p.spent, up: ch[0]?.pct > 0 ? ch[0] : null, down: ch.at(-1)?.pct < 0 ? ch.at(-1) : null,
    top: out.reduce((x, t) => !x || t.amount > x.amount ? t : x, null), avg: s.spent / days, wd: out.length ? wd.indexOf(Math.max(...wd)) : -1 };
}

// Caja del comercio: lo vendido por medio de pago y el efectivo que debería haber.
function cajaResumen(S, c) {
  const r = { efectivo: 0, transferencia: 0, tarjeta: 0 };
  for (const t of S.tx) if (t.caja === c.id && t.type === 'in' && t.pago in r) r[t.pago] += t.amount;
  r.movs = (c.movs || []).reduce((a, m) => a + m.monto, 0);
  r.esperado = Math.round((c.inicial + r.efectivo + r.movs) * 100) / 100;
  return r;
}

const API = { cajaResumen, insights, recargo, merge, balance, usdBalance, paidKs, parseAmt, parseText, parseCsv, dailyBudget, upcoming, overdue, cuotas, monthSummary, debt, loansTotals, loanBalance, dayEvents, spendBy, incomeBy, series, fijoDate, fijoPast, addMonths, clampDay, todayStr, dstr, pad };
if (typeof module !== 'undefined') module.exports = API; else var L = API;
