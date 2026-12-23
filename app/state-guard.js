(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TauroGuard=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_BYTES=32*1024*1024,MAX_ITEMS=100000,MAX_STRING=100000;
  const cols=['entities','cats','tx','cards','fijos','loans','goals','books','recs','inv','items','cajas','del'];
  const present=v=>v!==undefined&&v!==null&&v!=='';
  const fail=field=>{throw Error('La copia contiene datos o fechas inválidas: '+field+'. No se reemplazó tu copia.');};
  const isMonth=s=>typeof s==='string'&&/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(s);
  function isDate(s){
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!isMonth(s.slice(0,7)))return false;
    const [y,m,d]=s.split('-').map(Number),date=new Date(Date.UTC(y,m-1,d));
    return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;
  }
  function walk(value,depth=0,budget={n:0}){
    if(depth>16||++budget.n>MAX_ITEMS*16)fail('tamaño');
    if(typeof value==='string'){if(value.length>MAX_STRING)fail('texto demasiado largo');return;}
    if(typeof value==='number'){if(!Number.isFinite(value))fail('número');return;}
    if(value===null||typeof value!=='object')return;
    if(Array.isArray(value)&&value.length>MAX_ITEMS)fail('cantidad de registros');
    for(const key of Object.keys(value)){
      if(['__proto__','prototype','constructor'].includes(key))fail('estructura');
      walk(value[key],depth+1,budget);
    }
  }
  function object(v,label){if(!v||typeof v!=='object'||Array.isArray(v))fail(label);}
  function text(v,label){if(present(v)&&typeof v!=='string')fail(label);}
  function id(v,label){if(present(v)&&(['__proto__','prototype','constructor'].includes(v)||(!(typeof v==='number'&&Number.isSafeInteger(v))&&!(typeof v==='string'&&/^[\w.-]{1,160}$/.test(v)))))fail(label);}
  function number(v,label,{min=-1e15,max=1e15,required=false,integer=false}={}){
    if(!present(v)){if(required)fail(label);return;}
    if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))fail(label);
  }
  function date(v,label,required=false){if(!present(v)){if(required)fail(label);}else if(!isDate(v))fail(label);}
  function month(v,label,required=false){if(!present(v)){if(required)fail(label);}else if(!isMonth(v))fail(label);}
  function oneOf(v,values,label){if(present(v)&&!values.includes(v))fail(label);}
  function validate(data,{allowLegacy=true}={}){
    object(data,'archivo');walk(data);
    const legacy=data.v!==2;
    if(legacy&&(!allowLegacy||!(data.v===1||(data.v==null&&['tx','cards','loans'].some(k=>Array.isArray(data[k]))))))fail('versión');
    for(const k of cols){
      if(data[k]!=null&&!Array.isArray(data[k]))fail(k);
      if(!legacy&&['entities','cats','tx','cards','fijos','loans'].includes(k)&&!Array.isArray(data[k]))fail(k+' incompleto');
      for(const o of data[k]||[]){
        object(o,k);id(o.id,k+'.id');
        for(const f of ['desc','name','person','note','emoji','color','sym','coinloreId','code'])text(o[f],k+'.'+f);
        for(const f of ['entity','book'])id(o[f],k+'.'+f);
        if(!legacy)id(o.cat,k+'.cat');else text(o.cat,k+'.cat');
        number(o.updatedAt,k+'.updatedAt',{min:0});
        for(const f of ['in','adj'])oneOf(o[f],[true,false,0,1],k+'.'+f);
        if(k==='entities')oneOf(o.usd,[true,false,0,1],'entidad.usd');
        if(k==='tx'){
          number(o.amount,'movimiento.amount',{min:0,required:true});date(o.date,'movimiento.date',true);oneOf(o.type,['in','out'],'movimiento.type');
          number(o.usd,'movimiento.usd',{min:0});number(o.rate,'movimiento.rate',{min:0});
          id(o.caja,'movimiento.caja');oneOf(o.pago,['efectivo','transferencia','tarjeta'],'movimiento.pago');
        }
        if(k==='cards'){
          number(o.total,'cuotas.total',{min:0,required:true});number(o.contado,'cuotas.contado',{min:0});
          number(o.n,'cuotas.n',{min:1,max:1200,integer:true,required:true});number(o.day,'cuotas.day',{min:1,max:31,integer:true});month(o.first,'cuotas.first',true);
          if(o.paid!=null){if(!Array.isArray(o.paid))fail('cuotas.paid');for(const n of o.paid)number(n,'cuotas.paid',{min:1,max:o.n,integer:true,required:true});}
        }
        if(k==='fijos'){
          number(o.amount,'fijo.amount',{min:0,required:true});number(o.day,'fijo.day',{min:1,max:31,integer:true,required:true});month(o.start,'fijo.start',true);oneOf(o.type,['in','out'],'fijo.type');
          if(o.paid!=null){if(!Array.isArray(o.paid))fail('fijo.paid');for(const m of o.paid)month(m,'fijo.paid',true);}
        }
        if(k==='loans'){
          number(o.amount,'préstamo.amount',{min:0,required:true});date(o.date,'préstamo.date');date(o.due,'préstamo.due');oneOf(o.dir,['me','owe'],'préstamo.dir');
          if(o.pays==null&&legacy)continue;
          if(!Array.isArray(o.pays))fail('préstamo.pays');
          for(const p of o.pays){object(p,'pago');id(p.id,'pago.id');number(p.amount,'pago.amount',{min:0,required:true});date(p.date,'pago.date');}
          if(o.pays.reduce((sum,p)=>sum+p.amount,0)-o.amount>0.005)fail('pagos superiores al préstamo');
          const payIds=o.pays.filter(p=>present(p.id)).map(p=>p.id);if(new Set(payIds).size!==payIds.length)fail('pago.id repetido');
        }
        if(k==='goals'){number(o.target,'meta.target',{min:0});number(o.saved,'meta.saved',{min:0});date(o.due,'meta.due');}
        if(k==='cats')number(o.budget,'categoría.budget',{min:0});
        if(k==='recs'){date(o.date,'recordatorio.date',true);if(present(o.time)&&!(typeof o.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(o.time)))fail('recordatorio.time');oneOf(o.rep,['m',true,false,0,1],'recordatorio.rep');}
        if(k==='inv'){
          oneOf(o.kind,['acc','ced','cri'],'inversión.kind');for(const f of ['qty','cost','px'])number(o[f],'inversión.'+f,{min:0});
        }
        if(k==='items')number(o.price,'artículo.price',{min:0});
        if(k==='cajas'){
          number(o.inicial,'caja.inicial',{min:0,required:true});number(o.contado,'caja.contado',{min:0});number(o.abre,'caja.abre',{min:0,required:true});number(o.cierra,'caja.cierra',{min:0});
          if(!Array.isArray(o.movs))fail('caja.movs');for(const m of o.movs){object(m,'caja.mov');id(m.id,'caja.mov.id');number(m.monto,'caja.mov.monto',{required:true});text(m.nota,'caja.mov.nota');}
        }
        if(k==='del')number(o.at,'baja.at',{min:0});
      }
    }
    // Los pagos históricos pueden no tener id; los registros v2 principales sí deben tenerlo.
    if(!legacy)for(const k of cols){const seen=new Set();for(const o of data[k]||[]){if(!present(o.id)||(k!=='del'&&seen.has(o.id)))fail(k+'.id ausente o repetido');seen.add(o.id);}}
    number(data.rate,'cotización',{min:0});return data;
  }
  function parse(raw,options){if(typeof raw!=='string'||raw.length>MAX_BYTES||new TextEncoder().encode(raw).byteLength>MAX_BYTES)fail('tamaño del archivo');return validate(JSON.parse(raw),options);}
  function displayDate(value){return isDate(value)||isMonth(value)?value.split('-').reverse().join('/'):'Sin fecha';}
  return {validate,parse,isDate,isMonth,displayDate,MAX_BYTES};
});
