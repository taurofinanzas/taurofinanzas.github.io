// All OCR assets are same-origin. No image/text upload, storage or telemetry.
(function(){
  'use strict';
  let active=false,scriptPromise;
  const local=relative=>new URL(relative,document.baseURI).href;
  function library(){
    if(window.Tesseract)return Promise.resolve(window.Tesseract);
    if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=local('vendor/ocr/tesseract.min.js');
      s.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error('No se pudo iniciar el lector.'));
      s.onerror=()=>{s.remove();scriptPromise=null;reject(Error('No se pudo descargar el lector. Conectate a Internet e intentá de nuevo.'));};
      document.head.append(s);
    });return scriptPromise;
  }
  async function canvasFor(file){
    if(file.size>12*1024*1024)throw Error('La imagen supera 12 MB. Recortala e intentá de nuevo.');
    if(!/^image\/(png|jpeg|webp)$/i.test(file.type))throw Error('Usá una captura PNG, JPG o WebP.');
    const url=URL.createObjectURL(file),image=new Image();
    try{
      image.src=url;await image.decode();
      const w=image.naturalWidth,h=image.naturalHeight;
      if(!w||!h||w*h>60000000)throw Error('La imagen es demasiado grande. Recortá la parte con los importes.');
      const ratio=Math.min(1,2400/Math.max(w,h),Math.sqrt(4000000/(w*h)));
      const canvas=document.createElement('canvas');canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
    }catch(e){throw Error(e.message.startsWith('La imagen')?e.message:'No se pudo abrir la imagen. Probá con una captura PNG o JPG.');}
    finally{URL.revokeObjectURL(url);image.src='';}
  }
  function start({kind,identity,onDraft,notify}){
    if(active){notify('Ya hay una lectura en curso. Esperá a que termine.');return;}
    const owner=identity(),input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;
    document.body.append(input);
    input.addEventListener('cancel',()=>input.remove(),{once:true});
    input.onchange=()=>{const file=input.files?.[0];input.value='';input.remove();if(file)read(file);};input.click();
    async function read(file){
      if(active)return;active=true;
      let worker,canvas,cancelled=false,timer;
      const d=document.createElement('dialog');
      d.innerHTML='<h3>Leer captura</h3><p>La imagen se procesa en este dispositivo. No se sube ni se guarda.</p><p>La primera lectura descarga el lector gratuito y puede tardar. Después se abrirá un borrador para corregir.</p><p role="status" data-status>Preparando lector…</p><progress max="1" value="0" style="width:100%"></progress><div data-result></div><p><a href="ocr-licencias.html" target="_blank" rel="noopener">Lector y licencias</a></p><button type="button" class="btn g" data-cancel>Cancelar</button>';
      document.body.append(d);d.showModal();
      const status=d.querySelector('[data-status]'),progress=d.querySelector('progress');
      const cancel=()=>{cancelled=true;worker?.terminate().catch(()=>{});if(d.open)d.close();};
      d.querySelector('[data-cancel]').onclick=cancel;d.addEventListener('cancel',e=>{e.preventDefault();cancel();});
      const valid=()=>!cancelled&&owner===identity();
      try{
        canvas=await canvasFor(file);if(!valid())return;
        const T=await library();if(!valid())return;
        timer=setTimeout(()=>{cancel();notify('La lectura tardó demasiado. Probá recortar la imagen o cargarla manualmente.');},120000);
        // AAPT expands *.gz assets and removes that suffix inside Android APKs.
        worker=await T.createWorker('spa',1,{workerPath:local('vendor/ocr/worker.min.js'),corePath:local('vendor/ocr/core'),langPath:local('vendor/ocr/lang'),gzip:!window.Capacitor?.isNativePlatform?.(),workerBlobURL:false,logger:m=>{
          if(!valid())return;status.textContent=m.status==='recognizing text'?'Leyendo texto…':'Preparando lector local…';progress.value=Number(m.progress)||0;
        }});
        if(!valid())return;
        await worker.setParameters({preserve_interword_spaces:'1'});
        const {data}=await worker.recognize(canvas);if(!valid())return;
        await worker.terminate();worker=null;
        canvas.width=0;canvas.height=0;canvas=null;
        const parsed=window.TauroCaptureParser.parse(data.text,kind);
        clearTimeout(timer);status.textContent='Lectura terminada. Todavía no se guardó ningún registro.';progress.value=1;
        const result=d.querySelector('[data-result]');
        for(const warning of parsed.warnings){const p=document.createElement('p');p.textContent=warning;result.append(p);}
        const details=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('pre');
        summary.textContent='Ver texto detectado (temporal)';text.textContent=data.text.slice(0,12000);text.style.cssText='white-space:pre-wrap;max-height:180px;overflow:auto;font-size:12px';details.append(summary,text);result.append(details);
        const review=document.createElement('button');review.type='button';review.className='btn';review.textContent='Revisar borrador';result.append(review);
        await new Promise(resolve=>{
          review.onclick=()=>{if(valid()){const draft=parsed.draft;d.close();resolve();setTimeout(()=>{if(owner===identity())onDraft(draft);},0);}else{notify('Cambió la cuenta. Volvé a seleccionar la captura.');cancel();resolve();}};
          d.addEventListener('close',resolve,{once:true});
        });
      }catch(e){if(!cancelled)notify('No se pudo leer la captura. Podés cargarla manualmente o probar una imagen más nítida.');}
      finally{clearTimeout(timer);if(worker)await worker.terminate().catch(()=>{});if(canvas){canvas.width=0;canvas.height=0;}d.remove();active=false;if(!cancelled&&owner!==identity())notify('Cambió la cuenta. La lectura se descartó.');}
    }
  }
  window.TauroCapture={start};
})();
