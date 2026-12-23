const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('../app/capture-parser.js'),L=require('../app/lib.js');
const source=fs.readFileSync(path.join(__dirname,'../app/app.js'),'utf8');
const clone=x=>JSON.parse(JSON.stringify(x));
test('Importes argentinos y decimales sin confundir fechas ni caracteres OCR',()=>{
  for(const [input,want] of [['12.500,50',12500.5],['12500.50',12500.5],['1.234',1234],['1,5',1.5],['1.234.567',1234567],['12.50.00',null],['I2500',null],['13/12/2026',null],['-200',null]])assert.equal(P.money(input),want,input);
});
test('Cuotas generan solo un borrador y no inventan pagos, persona o entidad',()=>{
  const {draft}=P.parse('Compra en 12 cuotas de $ 12.500,50\nTotal a pagar: $150.006\nVencimiento: 15/01/2027\nCBU 12345678901234567890','card');
  assert.equal(draft.cuota,12500.5);assert.equal(draft.total,150006);assert.equal(draft.n,12);assert.equal(draft.day,15);assert.equal(draft.next,'2027-01-15');assert.equal(draft.pend,'');assert.equal(draft.desc,'');assert.equal(draft.id,undefined);assert.equal(draft.paid,undefined);assert.equal(draft.entity,undefined);
});
test('Importes ambiguos, cuentas, cuotas parciales y fechas inválidas quedan para revisar',()=>{
  const {draft}=P.parse('CBU 12345678901234567890\nCuota 3/12\nTotal: $ 200\nTotal: $ 400\nVence: 31/02/2027','card');
  assert.equal(draft.total,undefined);assert.equal(draft.n,'');assert.equal(draft.day,'');assert.equal(draft.pend,'');
});
test('No convierte USD o EUR en pesos por error',()=>{
  for(const text of ['12 cuotas de US$ 10','Monto: USD 1000','Total: € 200']){
    for(const kind of ['card','loan']){const r=P.parse(text,kind);assert.equal(r.foreign,true);for(const k of ['amount','total','cuota'])assert.equal(r.draft[k],undefined);}
  }
});
test('Préstamo no importa nombres, números bancarios ni supuestos pagos',()=>{
  const {draft}=P.parse('Monto del préstamo: $ 230.000\nVencimiento 20/12/2026\nTitular: Ejemplo\nPago realizado $4000\nCBU 1234567890','loan');
  assert.equal(draft.amount,230000);assert.equal(draft.due,'2026-12-20');assert.equal(draft.person,'');assert.equal(draft.date,'');assert.equal(draft.note,'');assert.equal(draft.pays,undefined);
});
test('El importe queda primero sin mutar la definición de campos',()=>{
  const a=[{n:'desc'},{n:'contado',m:1},{n:'n'},{n:'cuota',m:1},{n:'total',m:1}];const before=clone(a);
  assert.equal(P.amountFirst(a)[0].n,'cuota');assert.deepEqual(a,before);
  assert.equal(P.amountFirst([{n:'person'},{n:'amount',m:1}])[0].n,'amount');
});
test('Abrir el borrador de cuotas no crea registros; conservar pendientes exige revisión',()=>{
  let values,submit;const state={cards:[]};
  const form={n:{value:'12'},cuota:{value:'12500'},total:{value:'150000'},contado:{value:''},pend:{value:''},addEventListener(){},oninput(){}};
  const ctx=vm.createContext({ent:()=>undefined,L,TODAY:()=> '2026-12-13',form:(_t,_f,v,cb)=>{values=v;submit=cb;},entField:()=>({}),S:state,upsert:(a,o)=>a.push(o),uid:()=> 'new',toast(){},fmt:String,fmtP:String,fmtIn:String,parseIn:Number,document:{getElementById:id=>id==='frm'?form:{}}});
  vm.runInContext(source.slice(source.indexOf('const fCard ='),source.indexOf('const fFijo ='))+'\nthis.open=fCard;',ctx);
  ctx.open(P.parse('12 cuotas de $12500\nVencimiento:15/01/2027','card').draft);
  assert.equal(state.cards.length,0);assert.equal(values.cuota,12500);assert.equal(values.pend,'');
  submit({...values,desc:'Revisada',pend:12,day:15});assert.equal(state.cards.length,1);assert.deepEqual(clone(state.cards[0].paid),[]);assert.equal(state.cards[0].first,'2027-01');
});
test('Cambiar de identidad o cuenta contable bloquea Guardar de un formulario anterior',()=>{
  for(const change of ['owner','book']){
    let writes=0,closed=false;const f={innerHTML:'',onsubmit:null,querySelectorAll:()=>[]},dlg={showModal(){},close(){closed=true;}};
    const ctx=vm.createContext({window:{TauroCaptureParser:P,TauroSync:{identity:()=>ctx.owner}},owner:'A',book:'personal',document:{getElementById:id=>id==='dlg'?dlg:f},esc:String,save(){writes++;},render(){},toast(){},fmtIn:String,parseIn:Number});
    vm.runInContext(source.slice(source.indexOf('function labelForm('),source.indexOf('function fTx(')),ctx);
    ctx.form('Borrador',[{n:'amount',m:1}],{amount:100},()=>writes++);ctx[change]=change==='owner'?'B':'comercio';let prevented=false;
    f.onsubmit({submitter:{value:'ok'},preventDefault(){prevented=true;}});assert.equal(writes,0);assert.equal(closed,true);assert.equal(prevented,true);
  }
});
function runner({cancel=false,changeOwner=false,native=false}={}){
  let owner='A',drafts=[],messages=[],terminated=0,dialog,input,workerOptions,resolveRecognition;
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.style={};this.open=false;this.nodes={};}
    append(...els){this.children.push(...els);}remove(){this.removed=true;}
    querySelector(q){return this.nodes[q]??=new Element(q);}
    addEventListener(e,cb){this.listeners[e]=cb;}showModal(){this.open=true;}
    close(){this.open=false;this.listeners.close?.();}
    click(){if(this.tag==='input'){input=this;this.files=[{size:5000,type:'image/png'}];this.onchange();}else this.onclick?.();}
    getContext(){return{fillRect(){},drawImage(){}};}
  }
  const document={baseURI:'https://private.example/',head:new Element('head'),body:new Element('body'),createElement(tag){const el=new Element(tag);if(tag==='dialog')dialog=el;return el;}};
  const ctx=vm.createContext({window:{TauroCaptureParser:P,Tesseract:{createWorker:async(_lang,_mode,options)=>{workerOptions=options;return{setParameters:async()=>{},recognize:()=>new Promise(resolve=>resolveRecognition=resolve),terminate:async()=>{terminated++;}};}}},document,URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}},Image:class{naturalWidth=100;naturalHeight=100;decode(){return Promise.resolve();}},setTimeout,clearTimeout,Promise,Error});
  ctx.URL=class extends URL{static createObjectURL(){return'blob:local';}static revokeObjectURL(){}};
  if(native)ctx.window.Capacitor={isNativePlatform:()=>true};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../app/capture.js'),'utf8'),ctx);
  return{async run(){ctx.window.TauroCapture.start({kind:'card',identity:()=>owner,onDraft:d=>drafts.push(d),notify:m=>messages.push(m)});
    for(let i=0;!resolveRecognition&&i<20;i++)await new Promise(setImmediate);
    assert.ok(resolveRecognition);if(cancel)dialog.querySelector('[data-cancel]').onclick();if(changeOwner)owner='B';
    resolveRecognition({data:{text:'12 cuotas de $ 12500'}});
    for(let i=0;i<20;i++)await new Promise(setImmediate);
    if(!cancel&&!changeOwner){assert.equal(drafts.length,0);const review=dialog.querySelector('[data-result]').children.find(e=>e.textContent==='Revisar borrador');assert.ok(review);review.onclick();await new Promise(r=>setTimeout(r,10));}
    return{drafts,messages,terminated,workerOptions};}};
}
test('OCR usa solo recursos del mismo origen y espera Revisar borrador',async()=>{
  const r=await runner().run();assert.equal(r.drafts.length,1);assert.equal(r.terminated,1);assert.equal(r.workerOptions.workerBlobURL,false);
  assert.equal(r.workerOptions.gzip,true);
  for(const k of ['workerPath','corePath','langPath'])assert.ok(r.workerOptions[k].startsWith('https://private.example/vendor/ocr/'));
});
test('Android carga el modelo que AAPT ya descomprimió en el APK',async()=>{
  const r=await runner({native:true}).run();assert.equal(r.workerOptions.gzip,false);assert.equal(r.drafts.length,1);
});
test('Cancelar o cambiar de cuenta durante OCR descarta el resultado',async()=>{
  for(const options of [{cancel:true},{changeOwner:true}]){const r=await runner(options).run();assert.equal(r.drafts.length,0);assert.ok(r.terminated>=1);}
});
