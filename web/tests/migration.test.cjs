const test=require('node:test'),assert=require('node:assert/strict'),M=require('../legacy-app/migration-lib.js');
function storage(values){return Object.assign(Object.create({getItem(key){return Object.hasOwn(this,key)?this[key]:null;}}),values);}
test('La recuperación conserva separadas cuentas, invitado y copia anterior sin modificar originales',()=>{
  const s=storage({tauro_guest_v1:'{"tx":[{"id":"guest"}]}',tauro_user_123:'{"tx":[{"id":"user"}]}',tauro_user_123_anterior:'{original dañado',tauro_user_123_last:'123',fin_tema:'noche',otro:'privado'});
  const before=JSON.stringify(s),copies=M.copies(s);assert.equal(copies.length,3);assert.equal(M.rawCopy(s,'tauro_guest_v1'),s.tauro_guest_v1);assert.equal(M.rawCopy(s,'tauro_user_123_anterior'),'{original dañado');assert.equal(JSON.stringify(s),before);assert.throws(()=>M.rawCopy(s,'otro'));
});
test('La descarga usa la copia más reciente y detecta una copia eliminada en otra pestaña',()=>{
  const s=storage({finanzas_v1:'{"v":1}'});M.copies(s);s.finanzas_v1='{"v":2}';assert.equal(M.rawCopy(s,'finanzas_v1'),'{"v":2}');delete s.finanzas_v1;assert.throws(()=>M.rawCopy(s,'finanzas_v1'));assert.equal(M.copies(s).length,0);
});
