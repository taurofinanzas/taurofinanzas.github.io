(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.TauroMigration=api;})(typeof window==='object'?window:this,function(){
  function copies(storage){
    const keys=Object.keys(storage).sort().filter(key=>/^(finanzas_v1|tauro_guest_v1)(?:_anterior)?$/.test(key)||(key.startsWith('tauro_user_')&&!key.endsWith('_last')));
    return keys.map((key,index)=>({key,label:(key.includes('_anterior')?'Copia anterior de recuperación':'Copia guardada')+' '+(index+1),filename:'tauro-copia-local-'+(index+1)+'.json'})).filter(item=>typeof storage.getItem(item.key)==='string');
  }
  function rawCopy(storage,key){const allowed=copies(storage).some(item=>item.key===key);if(!allowed)throw Error('La copia seleccionada ya no está disponible. Volvé a buscar.');return storage.getItem(key);}
  return Object.freeze({copies,rawCopy});
});
