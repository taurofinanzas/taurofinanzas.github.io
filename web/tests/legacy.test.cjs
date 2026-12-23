const assert = require('assert');
const L = require('../app/lib.js');

const c = { first: '2026-01', n: 3, day: 31, total: 300 };
const q = L.cuotas(c);
assert.deepStrictEqual(q.map(x => x.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
assert.strictEqual(q[0].amount, 100);
assert.strictEqual(L.addMonths('2026-12', 1), '2027-01');
assert.strictEqual(L.addMonths('2026-01', -1), '2025-12');

const S = {
  tx: [{ date: '2026-02-10', type: 'in', amount: 500, cat: 'k1', entity: 'e1' }, { date: '2026-02-11', type: 'out', amount: 1000, cat: 'k2', entity: 'e1' }],
  cards: [{ ...c, entity: 'e2' }],
  fijos: [{ id: 'f1', desc: 'Alquiler', amount: 50, day: 5, start: '2026-02', cat: 'k2', entity: 'e1' }],
  loans: [{ dir: 'me', amount: 1000, pays: [{ amount: 400 }] }, { dir: 'owe', amount: 2000, pays: [] }],
};
assert.deepStrictEqual(L.monthSummary(S, '2026-02'), { inc: 500, exp: 1000, cuo: 100, fij: 50, spent: 1150, net: -650 });
assert.strictEqual(L.monthSummary(S, '2026-01').fij, 0); // fijo aún no empezó
assert.strictEqual(L.debt(S, '2026-02-01').total, 200);
assert.deepStrictEqual(L.debt(S, '2026-02-01').byMonth, { '2026-02': 100, '2026-03': 100 });
// pagadas a mano: la 1 y la 3 pagadas, la 2 (vencida) queda atrasada y se cuenta este mes
const Sp = { ...S, cards: [{ ...c, paid: [1, 3] }] };
assert.strictEqual(L.debt(Sp, '2026-03-05').total, 100);
assert.deepStrictEqual(L.debt(Sp, '2026-03-05').byMonth, { '2026-03': 100 });
assert.deepStrictEqual(L.paidKs(c, '2026-02-15'), [1]); // sin lista: vencidas
assert.strictEqual(L.dayEvents(Sp, '2026-03-31')[0].paid, true);
// merge: gana el más nuevo, la baja gana si es posterior, lo nuevo de cada lado se conserva
const A1 = { tx: [{ id: 'a', updatedAt: 1, amount: 1 }, { id: 'b', updatedAt: 1 }, { id: 'c', updatedAt: 1 }], del: [] };
const B1 = { tx: [{ id: 'a', updatedAt: 5, amount: 9 }, { id: 'd', updatedAt: 2 }, { id: 'b', updatedAt: 1 }], del: [{ id: 'b', at: 3 }] };
const M1 = L.merge(A1, B1);
assert.deepStrictEqual(M1.tx.map(r => r.id).sort(), ['a', 'c', 'd']);
assert.strictEqual(M1.tx.find(r => r.id === 'a').amount, 9);
assert.deepStrictEqual(L.merge(M1, A1).tx.map(r => r.id).sort(), ['a', 'c', 'd']); // idempotente
assert.deepStrictEqual(L.merge({ tx: [{ id: 'x', updatedAt: 9 }] }, { tx: [], del: [{ id: 'x', at: 4 }] }).tx.length, 1); // editado después de la baja
assert.deepStrictEqual(L.loansTotals(S), { owedToMe: 600, iOwe: 2000 });
assert.deepStrictEqual(L.dayEvents(S, '2026-02-28').map(e => e.kind), ['cuota']);
assert.deepStrictEqual(L.dayEvents(S, '2026-02-05').map(e => e.kind), ['fijo']);
const sb = L.spendBy(S, '2026-02');
assert.deepStrictEqual(sb.cat, { k2: 1050, cuotas: 100 });
assert.deepStrictEqual(sb.ent, { e1: 1050, e2: 100 });
assert.deepStrictEqual(L.incomeBy(S, '2026-02'), { cat: { k1: 500 }, ent: { e1: 500 } });
assert.deepStrictEqual(L.series(S, '2026-02', 2).map(x => x.m), ['2026-01', '2026-02']);
assert.strictEqual(L.parseAmt('$ 12.500,50'), 12500.5);
assert.strictEqual(L.parseAmt('12.500'), 12500);
assert.strictEqual(L.parseAmt('-3500.5'), -3500.5);
const pt = L.parseText('Pagaste $ 12.500,50 en Coto Sucursal 4.');
assert.deepStrictEqual([pt.type, pt.amount, pt.note], ['out', 12500.5, 'Coto Sucursal 4']);
assert.strictEqual(L.parseText('Recibiste $ 80.000 de Juan Perez').type, 'in');
assert.strictEqual(L.parseText('Transferencia recibida: $ 5.000 de Ana').type, 'in');
assert.strictEqual(L.parseText('Pagaste $ 900 en Kiosco').type, 'out');
assert.strictEqual(L.parseText('hola sin monto'), null);
const cs = L.parseCsv(`Fecha;Descripción;Monto
05/03/2026;Super;-1.500,25
06/03/2026;Sueldo;90.000
basura`);
assert.deepStrictEqual(cs, [{ date: '2026-03-05', amount: -1500.25, note: 'Super' }, { date: '2026-03-06', amount: 90000, note: 'Sueldo' }]);
assert.strictEqual(L.dailyBudget({ ...S, tx: [], cards: [], fijos: [] }, '2026-02-28'), 0);
assert.deepStrictEqual(L.upcoming(S, '2026-02-03', 3).map(e => e.kind), ['fijo']);
// fijo pagado este mes: no se avisa; préstamo con fecha y recordatorio mensual aparecen
assert.deepStrictEqual(L.upcoming({ ...S, fijos: [{ ...S.fijos[0], paid: ['2026-02'] }] }, '2026-02-03', 3).length, 0);
const Sl = { tx: [], cards: [], fijos: [], loans: [{ id: 'l1', dir: 'owe', person: 'Ana', amount: 1000, pays: [{ amount: 400 }], due: '2026-02-04' }], recs: [{ id: 'r1', desc: 'Luz', date: '2026-01-31', time: '10:00', rep: 1 }] };
assert.deepStrictEqual(L.upcoming(Sl, '2026-02-03', 30).map(e => [e.kind, e.ars, e.date]), [['prest', 600, '2026-02-04'], ['rec', 0, '2026-02-28']]);
// ajustes de saldo no son ingresos; saldo esperado cuenta fijos y cuotas vencidos y pagados
assert.strictEqual(L.monthSummary({ ...S, tx: [{ date: '2026-02-10', type: 'in', amount: 9, adj: 1 }] }, '2026-02').inc, 0);
assert.strictEqual(L.balance({ tx: [{ date: '2026-02-01', type: 'in', amount: 1000, entity: 'e1' }], cards: [{ ...c, entity: 'e1', paid: [1] }], fijos: [{ ...S.fijos[0], start: '2026-01', paid: ['2026-01', '2026-02'] }] }, '2026-02-10', 'e1'), 1000 - 100 - 50 - 50);
// recargo de cuotas: tele de 100 lucas en 6 de 20
assert.deepStrictEqual(L.recargo(100000, 120000, 6), { cuota: 20000, extra: 20000, pct: 20 });
assert.strictEqual(L.recargo(0, 300, 3).pct, 0);
// próxima cuota impaga: la atrasada antes que la futura
assert.deepStrictEqual(L.debt(Sp, '2026-03-05').next, { k: 2, date: '2026-02-28', amount: 100, desc: undefined, n: 3 });
assert.strictEqual(L.debt({ cards: [] }, '2026-03-05').next, null);
// resumen del mes: feb vs ene (ene solo tiene la cuota 1 de 100)
const ins = L.insights(S, '2026-02', '2026-03-10');
assert.deepStrictEqual([ins.diff, ins.up, ins.down, ins.top.amount, ins.wd], [1050, null, null, 1000, 3]);
assert.strictEqual(Math.round(ins.avg * 28), 1150); // febrero entero: 28 días
assert.strictEqual(L.insights(S, '2026-02', '2026-02-14').avg, 1150 / 14); // mes en curso: días que van
const ins2 = L.insights({ tx: [{ date: '2026-03-02', type: 'out', amount: 130, cat: 'k1' }, { date: '2026-02-02', type: 'out', amount: 100, cat: 'k1' }, { date: '2026-02-03', type: 'out', amount: 50, cat: 'k2' }], cards: [], fijos: [] }, '2026-03', '2026-03-31');
assert.deepStrictEqual([ins2.up, ins2.down], [{ cat: 'k1', pct: 30 }, { cat: 'k2', pct: -100 }]);
// pasar plata entre cuentas: mueve saldos por cuenta, no toca el total ni el resumen del mes
const T = { tx: [{ date: '2026-03-01', type: 'in', amount: 1000, entity: 'ef' }, { date: '2026-03-02', type: 'out', amount: 400, entity: 'ef', adj: 1 }, { date: '2026-03-02', type: 'in', amount: 400, entity: 'mp', adj: 1 }], cards: [], fijos: [] };
assert.deepStrictEqual([L.balance(T, '2026-03-31', 'ef'), L.balance(T, '2026-03-31', 'mp'), L.balance(T, '2026-03-31')], [600, 400, 1000]);
assert.strictEqual(L.monthSummary(T, '2026-03').inc, 1000);
// cuenta dólar: compra de US$ 100 a 1000, gasto de US$ 30, ajuste en pesos de $ 5.000 (a la cotización de hoy 1250 = US$ 4)
const U = { tx: [{ date: '2026-03-01', type: 'in', amount: 100000, usd: 100, rate: 1000, entity: 'us' }, { date: '2026-03-02', type: 'out', amount: 36000, usd: 30, rate: 1200, entity: 'us' }, { date: '2026-03-03', type: 'in', amount: 5000, entity: 'us' }, { date: '2026-03-03', type: 'in', amount: 9, entity: 'ef' }], cards: [], fijos: [] };
assert.strictEqual(L.usdBalance(U, '2026-03-31', 'us', 1250), 74);
assert.strictEqual(L.usdBalance(U, '2026-03-02', 'us', 0), 70);
console.log('OK');

