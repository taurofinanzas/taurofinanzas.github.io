(() => {
  const paths = { inicio:['Mi resumen','⌂'],cal:['Calendario','▦'],stats:['Gráficos','▥'],comp:['Cuotas y fijos','▤'],prest:['Préstamos y fiados','♡'],metas:['Metas de ahorro','◎'],inv:['Inversiones','↗'],caja:['Caja','≡'],cuentas:['Cuentas','◈'],ajustes:['Ajustes','⚙'] };
  const menu = document.getElementById('web-menu');
  menu.innerHTML = Object.entries(paths).map(([key,[label,icon]]) => `<button class="web-menu-item" data-web-tab="${key}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('') + '<button class="btn" id="web-add">＋ Nuevo movimiento</button>';
  const publicUrl = new URL(window.TAURO_CONFIG?.publicUrl || 'https://taurofinanzas.github.io/');
  if (['https:','http:'].includes(publicUrl.protocol)) { document.getElementById('public-home').href=publicUrl.href; document.getElementById('public-guides').href=new URL('guias/',publicUrl).href; }
  document.getElementById('web-date').textContent=new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'});
  function accountStatus() {
    const state=TauroSync.state(), status=document.getElementById('sync-status');
    status.textContent=!navigator.onLine?'Sin conexión · guardado en este navegador':state.message||(state.account?'Copia local de '+state.account.email:'Guardado en este navegador');
    status.classList.toggle('web-offline',!navigator.onLine); status.title=state.lastSync?'Última sincronización: '+new Date(state.lastSync).toLocaleString('es-AR'):status.textContent;
    const connect=document.getElementById('web-connect'); connect.hidden=!!state.account&&!state.needsLogin; connect.textContent=state.account?'Reconectar Google':'Conectar Google'; connect.disabled=state.syncing;
    for(const id of ['web-sync','web-signout']){document.getElementById(id).hidden=!state.account;document.getElementById(id).disabled=state.syncing;}
    const cloud=[...document.querySelectorAll('#app h2')].find(h=>h.textContent==='Cuenta de Google');
    if(cloud?.nextElementSibling)cloud.nextElementSibling.innerHTML=`<small>${state.account?'Cuenta: '+esc(state.account.email)+'. '+esc(status.textContent):'Conectá la misma cuenta Google de Android para recuperar y sincronizar tus datos de Drive. Podés usar este navegador sin cuenta.'}</small><div class="acts"><button class="btn" data-web-google>${state.account?'Sincronizar con Drive':'Conectar Google'}</button></div>`;
  }
  window.tauroWebRefresh=()=>{paths.caja[0]=comercio()?'Caja':'Resumen de hoy';menu.querySelector('[data-web-tab=caja]').lastChild.textContent=paths.caja[0];document.getElementById('web-title').textContent=(paths[tab]||['Mis finanzas'])[0];for(const b of menu.querySelectorAll('[data-web-tab]'))b.setAttribute('aria-current',b.dataset.webTab===tab?'page':'false');accountStatus();};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-web-tab],#web-add,[data-web-google]');if(!b)return;if(b.dataset.webTab){tab=b.dataset.webTab;render();scrollTo({top:0,behavior:'smooth'});}else if(b.id==='web-add')fTx();else syncNow(false);});
  document.getElementById('web-connect').onclick=connectGoogle;document.getElementById('web-sync').onclick=()=>syncNow(false);document.getElementById('web-signout').onclick=signOut;
  window.addEventListener('tauro:sync',accountStatus);window.addEventListener('online',accountStatus);window.addEventListener('offline',accountStatus);
  const notice=document.getElementById('web-notice');
  if(window.tauroStorageError){notice.hidden=false;notice.textContent='La copia local no se pudo abrir. Conservamos el original y detuvimos el guardado para no sobrescribirlo. Contactanos antes de volver a cargar datos.';}
  else if(!sessionStorage.getItem('tauro_web_notice')){notice.hidden=false;notice.innerHTML='La versión web está en prueba. Antes de sincronizar con Android, exportá una copia JSON de tus datos. Usá un dispositivo por vez y esperá a que termine la sincronización. Los avisos automáticos y la lectura de notificaciones se usan desde Android. <button id="web-notice-close">Entendido</button>';document.getElementById('web-notice-close').onclick=()=>{notice.hidden=true;sessionStorage.setItem('tauro_web_notice','1');};}
  if(innerWidth>=1050&&document.getElementById('intro').open)document.getElementById('intro').close();
  loadGis().catch(()=>{});tauroWebRefresh();
})();
