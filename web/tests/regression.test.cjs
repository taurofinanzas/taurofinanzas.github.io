const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),L=require('../app/lib.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const fresh=()=>({v:2,entities:[],cats:[],tx:[],cards:[],fijos:[],loans:[],goals:[],books:[],recs:[],inv:[],del:[],inCats:1});

test('La edición de descripción conserva cuotas pagadas y calendario',()=>{
  const source=read('app/app.js'),original={id:'card',first:'2026-12',day:20,n:3,total:300,desc:'Tele',entity:'',paid:[2]};let submit;
  const form={n:{value:'3'},cuota:{value:''},total:{value:''},contado:{value:''},addEventListener(){}};
  const ctx=vm.createContext({ent:()=>undefined,L,TODAY:()=> '2026-12-13',form:(_t,_f,_v,cb)=>submit=cb,entField:()=>({}),S:{cards:[]},byId:()=>undefined,upsert:(a,o)=>a.push(o),uid:()=> 'new',toast(){},fmt:String,fmtP:String,fmtIn:String,parseIn:Number,document:{getElementById:id=>id==='frm'?form:{}}});
  vm.runInContext(source.slice(source.indexOf('const fCard ='),source.indexOf('const fFijo ='))+'\nthis.open=fCard;',ctx);
  ctx.open(original);submit({...original,pend:2,desc:'Tele editada'});
  assert.equal(ctx.S.cards[0].first,'2026-12');assert.deepEqual(clone(ctx.S.cards[0].paid),[2]);
});
test('La combinación conserva pagos independientes y no modifica sus entradas',()=>{
  const a={loans:[{id:'loan',amount:1000,pays:[{id:'p1',amount:100,date:'2026-12-13'}],updatedAt:1}]};
  const b={loans:[{id:'loan',amount:1000,pays:[{id:'p2',amount:200,date:'2026-12-13'}],updatedAt:2}]};
  const before=clone([a,b]),m=L.merge(a,b);assert.equal(L.loanBalance(m.loans[0]),700);assert.deepEqual([a,b],before);assert.equal(L.merge(m,a).loans[0].pays.length,2);
});
test('Los pagos heredados no se duplican y las bajas de préstamos se respetan',()=>{
  const pays=[{amount:50,date:'2026-12-13'},{amount:50,date:'2026-12-13'}],a={loans:[{id:'x',amount:500,pays,updatedAt:1}]};
  assert.equal(L.merge(a,clone(a)).loans[0].pays.length,2);assert.equal(L.merge(a,{del:[{id:'x',at:2}]}).loans.length,0);
});
test('AdSense no carga en local, sin habilitación, con panel compartido o con datos heredados',()=>{
  for(const settings of [{enabled:false,origin:'https://public.example',app:'https://private.example/'},{enabled:true,origin:'https://public.example',app:'https://public.example/app/'},{enabled:true,origin:'http://localhost:8765',app:'http://localhost:8766'},...['tauro_user_a','finanzas_v1_anterior','fin_ult'].map(storedKey=>({enabled:true,origin:'https://public.example',app:'https://private.example/',storedKey}))]){
    let calls=0;const loc=new URL(settings.origin);
    vm.runInNewContext(read('sitio/ads.js'),{URL,location:loc,localStorage:settings.storedKey?{[settings.storedKey]:'datos heredados'}:{},window:{TAURO_CONFIG:{workspaceUrl:settings.app,ads:{enabled:settings.enabled,allowedOrigins:[settings.origin],client:'ca-pub-0000000000000000',slots:{home:'123'},certifiedCmpConfigured:true}},__tcfapi(){calls++}},document:{querySelectorAll(){throw Error('No debe iniciar anuncios')},head:{appendChild(){calls++}}}});
    assert.equal(calls,0);
  }
});
function storage(seed={}){const map=new Map(Object.entries(seed));return{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),map};}
test('Los bloques se muestran al cargar la etiqueta de Google, sin exigir __tcfapi',()=>{
  const scripts=[],slot={dataset:{adSlot:'home'},hidden:true,children:[],replaceChildren(...children){this.children=children;}};
  const window={TAURO_CONFIG:{workspaceUrl:'https://private.example/',ads:{enabled:true,allowedOrigins:['https://public.example'],client:'ca-pub-0000000000000000',slots:{home:'123'},certifiedCmpConfigured:true}}};
  const document={querySelectorAll:()=>[slot],createElement:tag=>({tag,dataset:{},style:{}}),head:{appendChild:script=>scripts.push(script)}};
  vm.runInNewContext(read('sitio/ads.js'),{window,document,URL,location:new URL('https://public.example/'),localStorage:{}});
  assert.equal(scripts.length,1);assert.equal(slot.hidden,true);assert.equal(window.adsbygoogle,undefined);
  scripts[0].onload();assert.equal(slot.hidden,false);assert.equal(window.adsbygoogle.length,1);assert.equal(slot.children.length,2);
});
function syncHarness({state=fresh(),remote=fresh(),account='a',userinfo='a',answer=false,onUpload}={}){
  const local=storage({[account?'tauro_user_'+account:'tauro_guest_v1']:JSON.stringify(state)}),session=storage(account?{tauro_account:JSON.stringify({sub:account,email:account+'@example.test'})}:{});
  const uploads=[],messages=[];let cloud=clone(remote);
  const ctx=vm.createContext({URLSearchParams,URL,crypto,Date,console,CustomEvent:class{},window:{TauroGuard:require('../app/state-guard.js'),addEventListener(){},dispatchEvent(){}},document:{addEventListener(){},getElementById:()=>null},navigator:{onLine:true},localStorage:local,sessionStorage:session,setInterval(){},setTimeout(){return 1},clearTimeout(){},S:clone(state),KEY:account?'tauro_user_'+account:'tauro_guest_v1',book:'',filt:'',tab:'inicio',L,migrate:d=>clone(d||fresh()),ask:async()=>answer,render(){},toast:m=>messages.push(m),save(){},fetch:async(url,opt={})=>{
    if(url.includes('userinfo'))return{ok:true,json:async()=>({sub:userinfo,email:userinfo+'@example.test'})};
    if(url.includes('/upload/')){const data=JSON.parse(opt.body.split('Content-Type: application/json\r\n\r\n')[2].split('\r\n--')[0]);uploads.push(data);if(onUpload)await onUpload(uploads.length,ctx);cloud=clone(data);return{ok:true};}
    if(url.includes('alt=media'))return{ok:true,json:async()=>clone(cloud)};
    if(url.includes('/drive/v3/files?'))return{ok:true,json:async()=>({files:[{id:'file1',modifiedTime:'2026-12-13'}]})};
    throw Error('Unexpected URL '+url);
  }});
  vm.runInContext(read('app/sync.js'),ctx);
  vm.runInContext("token='mock';tokenExp=Date.now()+3600000;authorize=async()=>({access_token:'mock',expires_in:3600});",ctx);
  return{ctx,local,session,uploads,messages};
}
test('Un movimiento agregado durante la subida se envía en la siguiente vuelta',async()=>{
  let release,reached;const started=new Promise(r=>reached=r),blocked=new Promise(r=>release=r);
  const state=fresh();state.tx.push({id:'t1',type:'in',amount:100,date:'2026-12-13',updatedAt:1});
  const h=syncHarness({state,onUpload:async n=>{if(n===1){reached();await blocked;}}});
  const done=vm.runInContext('syncNow(true)',h.ctx);await started;
  vm.runInContext("S.tx.push({id:'t2',type:'out',amount:20,date:'2026-12-13',updatedAt:2});syncSoon();",h.ctx);release();await done;
  assert.equal(h.uploads.length,2);assert.equal(h.uploads[1].tx.length,2);assert.equal(h.ctx.window.TauroSync.state().pending,false);
});
test('Reconectar con una cuenta distinta no mezcla datos',async()=>{
  const state=fresh();state.tx.push({id:'private-a',amount:42,type:'in',date:'2026-12-13'});
  const h=syncHarness({state,account:'a',userinfo:'b'});await vm.runInContext('connectGoogle()',h.ctx);
  assert.equal(h.ctx.window.TauroSync.state().account.sub,'a');assert.equal(h.ctx.S.tx[0].id,'private-a');assert.equal(h.uploads.length,0);assert.match(h.messages[0],/otra cuenta/);
});
test('Al conservar los datos sin cuenta no se suben a la cuenta Google',async()=>{
  const state=fresh();state.tx.push({id:'guest',type:'out',amount:15,date:'2026-12-13'});
  const remote=fresh();remote.tx.push({id:'google',type:'in',amount:200,date:'2026-12-13'});
  const h=syncHarness({state,remote,account:null,answer:false});await vm.runInContext('connectGoogle()',h.ctx);
  assert.equal(h.ctx.S.tx.length,1);assert.equal(h.ctx.S.tx[0].id,'google');assert.equal(JSON.parse(h.local.getItem('tauro_guest_v1')).tx[0].id,'guest');assert.equal(h.uploads[0].tx.some(t=>t.id==='guest'),false);
});
test('Si falla el almacenamiento al conectar, la copia sin cuenta se conserva',async()=>{
  const state=fresh();state.tx.push({id:'guest',type:'out',amount:15,date:'2026-12-13'});
  const h=syncHarness({state,account:null,answer:true});const set=h.local.setItem;h.local.setItem=(key,value)=>{if(key.startsWith('tauro_user_'))throw Error('QuotaExceededError');set(key,value)};
  await vm.runInContext('connectGoogle()',h.ctx);assert.equal(JSON.parse(h.local.getItem('tauro_guest_v1')).tx[0].id,'guest');assert.equal(h.ctx.window.TauroSync.state().account,null);
});
test('Una fecha inválida de fijo no llega al cálculo de saldos',()=>{
  const h=syncHarness(),bad=fresh();bad.fijos.push({amount:100,start:'invalid',day:1});h.ctx.bad=bad;assert.throws(()=>vm.runInContext('validateState(bad)',h.ctx),/fechas/);
});
test('Cambiar la cantidad de cuotas respeta el último monto escrito',()=>{
  for(const file of ['app/app.js']){
    const source=read(file);
    const form={n:{value:'12'},cuota:{value:''},total:{value:''},contado:{value:''},pend:{value:''},oninput(){}};
    const ctx=vm.createContext({ent:()=>undefined,L,TODAY:()=>'2026-12-13',form(){},entField:()=>({}),document:{getElementById:id=>id==='frm'?form:{}},fmt:String,fmtP:String,fmtIn:String,parseIn:v=>Number(String(v).replace(',','.'))});
    vm.runInContext(source.slice(source.indexOf('const fCard ='),source.indexOf('const fFijo ='))+'\nfCard();',ctx);
    const type=(k,v)=>{form[k].value=v;form.oninput({target:form[k]});};
    type('cuota','1000');type('n','3');assert.equal(form.cuota.value,'1000',file);assert.equal(form.total.value,'3000',file);
    type('total','6000');type('n','6');assert.equal(form.total.value,'6000',file);assert.equal(form.cuota.value,'1000',file);
  }
});
