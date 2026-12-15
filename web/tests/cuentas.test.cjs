const test = require('node:test'), assert = require('node:assert'), L = require('../app/lib.js');
test('merge une cuentas y categorías duplicadas por nombre y reapunta movimientos', () => {
  const a = { del: [], entities: [{ id: 'b2', name: 'Banco' }, { id: 'e1', name: 'Efectivo' }], cats: [{ id: 'c9', name: 'Súper' }], tx: [{ id: 't1', entity: 'b2', cat: 'c9' }], fijos: [{ id: 'f1', entity: 'b2' }] };
  const b = { del: [], entities: [{ id: 'b1', name: ' banco ' }, { id: 'u1', name: 'Banco', usd: 1 }], cats: [{ id: 'c1', name: 'súper' }], tx: [{ id: 't2', entity: 'b1', cat: 'c1' }] };
  const m = L.merge(a, b);
  assert.deepEqual(m.entities.map(e => e.id).sort(), ['b1', 'e1', 'u1']);
  assert.deepEqual(m.cats.map(c => c.id), ['c1']);
  assert.ok(m.tx.every(t => t.entity === 'b1' && t.cat === 'c1'));
  assert.equal(m.fijos[0].entity, 'b1');
  const again = L.merge(m, b); // idempotente: no vuelve el duplicado
  assert.deepEqual(again.entities.map(e => e.id).sort(), ['b1', 'e1', 'u1']);
});
