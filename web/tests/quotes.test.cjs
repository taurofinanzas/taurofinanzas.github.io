const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {create}=require('../app/quotes.js'),root=path.join(__dirname,'..');
const epoch=Date.parse('2026-12-13T10:00:00Z'),asset={id:'a',kind:'cri',coinloreId:'90',sym:'BTC',qty:2,cost:100,px:0};
function setup() {
  const data=new Map(),calls=[],delays=[];let clock=epoch,reply={data:{bitcoin:{id:'90',prices:{ARS:'80',USD:'0.05'}}},meta:{synced_at:new Date(epoch).toISOString()}},status=200;
  const q=create({storage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},now:()=>clock,delay:async ms=>{delays.push(ms);clock+=ms;},
    fetch:async(url,opts)=>{calls.push({url,opts});return{ok:status===200,status,json:async()=>reply};}});
  return{q,calls,data,delays,setReply:r=>reply=r,setStatus:n=>status=n,tick:n=>clock+=n};
}
test('CoinLore usa ARS para valorar y conserva fecha de fuente y USD de referencia',async()=>{
  const h=setup();const r=await h.q.refresh([asset]);assert.equal(r.updated,1);
  const q=h.q.quote(asset);assert.equal(q.value,80);assert.equal(q.currency,'ARS');assert.equal(q.usd,.05);assert.equal(q.sourceAt,epoch);
  assert.equal(h.q.summary([asset]).value,160);assert.equal(h.q.summary([asset]).gain,60);
  assert(h.calls[0].url.endsWith('ids=90&vs=ars,usd'));assert(!h.calls[0].url.includes('qty'));assert(!h.calls[0].url.includes('cost'));
  assert.equal(h.calls[0].opts.credentials,'omit');
});
test('Un error no convierte una cotización anterior en recién actualizada',async()=>{
  const h=setup();await h.q.refresh([asset]);h.tick(20*60000);h.setStatus(503);
  const r=await h.q.refresh([asset],true);assert(r.failed);const q=h.q.quote(asset);
  assert.equal(q.sourceAt,epoch);assert.equal(q.value,80);assert.equal(q.stale,true);
});
test('Sin cotización no se fabrica una pérdida con el costo del activo faltante',()=>{
  const h=setup(),s=h.q.summary([{...asset,coinloreId:'',px:10},{...asset,id:'b',coinloreId:'',cost:1000,px:0}]);
  assert.equal(s.value,20);assert.equal(s.cost,100);assert.equal(s.gain,-80);assert.equal(s.missing,1);
});
test('Acciones y CEDEARs conservan precio manual y no consultan APIs pendientes de licencia',async()=>{
  const h=setup();const r=await h.q.refresh([{...asset,kind:'acc',px:123},{...asset,kind:'ced',px:456}],true);
  assert.equal(h.calls.length,0);assert.equal(r.requested,0);assert.equal(h.q.quote({...asset,kind:'acc',px:123}).value,123);
  assert.equal(h.q.quote({...asset,kind:'ced',px:456}).source,'manual');
});
test('Búsqueda conserva monedas de ticker repetido para que la persona elija',async()=>{
  const h=setup();h.setReply({data:[{id:'90',symbol:'BTC',name:'Bitcoin'},{id:'999',symbol:'BTC',name:'Otra moneda'}]});
  assert.equal((await h.q.search('BTC')).length,2);await h.q.search('BTC');assert.equal(h.calls.length,1);
});
test('Precios nulos, negativos, sin ARS o con fecha futura no reemplazan uno válido',async()=>{
  const h=setup();await h.q.refresh([asset]);
  for(const row of [{ARS:null,USD:'50'},{ARS:'-1'},{ARS:'Infinity'},{USD:'50'}]){
    h.setReply({data:{x:{id:'90',prices:row}},meta:{synced_at:new Date(epoch).toISOString()}});await h.q.refresh([asset],true);
    assert.equal(h.q.quote(asset).value,80);
  }
  h.setReply({data:{x:{id:'90',prices:{ARS:'500'}}},meta:{synced_at:'2099-01-01T00:00:00Z'}});await h.q.refresh([asset],true);
  assert.equal(h.q.quote(asset).sourceAt,epoch);
});
test('Cotizaciones y búsquedas se serializan con pausa y se respeta HTTP 429',async()=>{
  const h=setup();h.setReply({data:[]});await h.q.search('btc');await h.q.search('eth');assert(h.delays[0]>=1000);
  h.setStatus(429);await assert.rejects(h.q.search('sol'));const count=h.calls.length;
  await assert.rejects(h.q.search('ada'));assert.equal(h.calls.length,count);
});
test('Actualizar por render no genera consultas continuas',async()=>{
  const h=setup();await h.q.refresh([asset]);assert((await h.q.refresh([asset])).skipped);assert.equal(h.calls.length,1);
});
test('No se reutilizan valores viejos de CoinGecko/data912 como precios nuevos',()=>{
  const q=create({storage:{getItem:k=>k==='fin_px'?JSON.stringify({'cri:bitcoin':999999,t:epoch}):null,setItem(){}},now:()=>epoch,fetch:async()=>{throw Error('No debe consultar');}});
  assert.equal(q.quote({...asset,coin:'bitcoin',coinloreId:''}).value,null);
});
test('La pantalla escapa nombres externos y atribuye la fuente sin mostrar Valor hoy',async()=>{
  const h=setup();await h.q.refresh([asset]);
  const s=fs.readFileSync(path.join(root,'app/app.js'),'utf8'),a=s.indexOf('// Seguimiento de cartera.'),b=s.indexOf('// Cierre de caja',a);
  const ctx=vm.createContext({window:{},TauroQuotes:h.q,S:{inv:[{...asset,name:'<img src=x onerror=alert(1)>'}]},Date,Number,String,form(){},save(){},render(){},toast(){},setTimeout(){},pro:()=>false,
    fmtP:n=>'$ '+n,esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))});
  vm.runInContext(s.slice(a,b)+'\nthis.screen=vInv;',ctx);const html=ctx.screen();
  assert(html.includes('CoinLore'));assert(html.includes('ARS'));assert(!html.includes('Valor hoy'));assert(!html.includes('<img src=x'));assert(html.includes('&lt;img'));
});
test('La selección pendiente no guarda un activo en otra cuenta',async()=>{
  let owner='A',submit,picker,resolveSearch;const q={search:()=>new Promise(r=>resolveSearch=r),refresh:async()=>({skipped:true})};
  const s=fs.readFileSync(path.join(root,'app/app.js'),'utf8'),a=s.indexOf('// Seguimiento de cartera.'),b=s.indexOf('// Cierre de caja',a),S={inv:[]};
  const ctx=vm.createContext({window:{TauroSync:{identity:()=>owner}},TauroQuotes:q,S,Date,Number,String,setTimeout:fn=>{picker=fn;},
    form:(_t,_f,_v,cb)=>submit=cb,save(){},render(){},toast(){},upsert:(arr,x)=>arr.push(x),uid:()=> 'new'});
  vm.runInContext(s.slice(a,b)+'\nthis.open=fInv;',ctx);ctx.open();submit({kind:'cri',sym:'BTC',qty:'1',cost:'10',px:'0'});
  owner='B';resolveSearch([{id:'90',symbol:'BTC',name:'Bitcoin'}]);await new Promise(r=>setImmediate(r));
  if(picker)picker();assert.equal(S.inv.length,0);
});
