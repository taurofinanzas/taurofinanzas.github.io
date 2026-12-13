document.getElementById('cuota-tool').addEventListener('submit',event=>{
  event.preventDefault();
  const f=event.currentTarget,parse=s=>{s=s.trim();return Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,''):s)},cash=parse(f.cash.value),amount=parse(f.amount.value),n=Number(f.count.value),out=document.getElementById('tool-result');
  if(!(Number.isFinite(cash)&&Number.isFinite(amount)&&cash>0&&amount>0&&Number.isInteger(n)&&n>0&&n<=1200)){out.textContent='Revisá los importes y la cantidad de cuotas.';return}
  const money=v=>v.toLocaleString('es-AR',{style:'currency',currency:'ARS'}),total=amount*n,diff=total-cash;out.replaceChildren();
  for(const text of ['Total en cuotas: '+money(total),'Diferencia: '+money(diff)+' ('+(diff/cash*100).toLocaleString('es-AR',{maximumFractionDigits:2})+'%)']){const p=document.createElement('p');p.className='tool-output';p.textContent=text;out.appendChild(p)}
});
