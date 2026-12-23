(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TauroCaptureParser=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function money(value) {
    let s=String(value).trim().replace(/\s/g,'');
    if(!/^\d[\d.,]*$/.test(s)) return null;
    if(s.includes(',')) {
      if(!/^\d+(?:\.\d{3})*(?:,\d{1,2})?$/.test(s)) return null;
      s=s.replace(/\./g,'').replace(',','.');
    } else if(/^\d{1,3}(?:\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
    else if(!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
    const n=Number(s);return Number.isFinite(n)&&n>0&&n<=1e12?n:null;
  }
  const token='(?:ARS\\s*|\\$\\s*)?([0-9][0-9.,]*)';
  function unique(text,pattern){
    const vals=[...text.matchAll(new RegExp(pattern,'gi'))].map(m=>money(m[1])).filter(n=>n!==null);
    const choices=[...new Set(vals)];return choices.length===1?choices[0]:null;
  }
  function dueDate(text){
    const m=text.match(/(?:vencimiento|vence|pagar el)\s*:?\s*(\d{1,2})[/-](\d{1,2})[/-](20\d{2})/i);
    if(!m)return '';
    const [,d,mo,y]=m, date=new Date(Date.UTC(+y,+mo-1,+d));
    return date.getUTCFullYear()===+y&&date.getUTCMonth()===+mo-1&&date.getUTCDate()===+d?`${y}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`:'';
  }
  function parse(input,kind){
    const text=String(input||'').slice(0,60000).normalize('NFKC');
    const foreign=/US\s*\$|U\$S|\bUSD\b|d[oó]lares|\bEUR\b|€|\bBRL\b|R\$/i.test(text);
    const warnings=['Revisá importe, moneda, fechas y cantidad de cuotas. La lectura puede equivocarse.'];
    if(foreign)warnings.push('Se detectó otra moneda: los importes quedan vacíos porque este formulario usa pesos argentinos.');
    const draft={};
    if(kind==='card'){
      const counts=[...text.matchAll(/\b(\d{1,3})\s*cuotas?\b/gi)].map(m=>+m[1]).filter(n=>n>=1&&n<=360);
      const count=[...new Set(counts)];if(count.length===1)draft.n=count[0];
      const each=unique(text,'cuotas?\\s*(?:de|por|:|\\$)\\s*'+token)??unique(text,'(?:valor|importe)\\s+(?:de\\s+)?(?:la\\s+)?cuota\\s*:?\\s*'+token);
      const total=unique(text,'(?:total\\s*(?:a pagar|financiado|del pr[eé]stamo)?|monto financiado)\\s*:?\\s*'+token);
      if(!foreign){
        if(each!==null)draft.cuota=each;
        if(total!==null)draft.total=total;
        if(each!==null&&draft.n&&!draft.total)draft.total=Math.round(each*draft.n*100)/100;
        if(each!==null&&draft.n&&total!==null&&Math.abs(each*draft.n-total)>1)warnings.push('La cuota y el total no coinciden. Corregilos antes de guardar.');
      }
      // Never infer past payments from a screenshot. User must enter pending count.
      draft.pend='';draft.desc='';draft.day='';
      const due=dueDate(text);if(due){draft.day=+due.slice(-2);draft.next=due;}
      if(!draft.n)draft.n='';
    }else{
      const amount=unique(text,'(?:monto\\s*(?:del pr[eé]stamo|otorgado|original)?|capital\\s*(?:original)?|total\\s*(?:del pr[eé]stamo)?)\\s*:?\\s*'+token);
      if(!foreign&&amount!==null)draft.amount=amount;
      draft.person='';draft.dir='owe';draft.date='';draft.due=dueDate(text);draft.note='';
      warnings.push('Confirmá quién debe a quién. No se importan pagos anteriores ni datos bancarios.');
    }
    return {draft,warnings,foreign};
  }
  function amountFirst(fields){
    const priorities=['amount','cuota','total','target','cost','contado'];
    const name=priorities.find(n=>fields.some(f=>f.n===n&&f.m));
    if(!name)return [...fields];
    const at=fields.findIndex(f=>f.n===name);return [fields[at],...fields.slice(0,at),...fields.slice(at+1)];
  }
  return {money,parse,amountFirst};
});
