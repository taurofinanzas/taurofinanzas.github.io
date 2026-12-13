// Build-time only: pinned, verified packages. Images never enter this module.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const variants = ['','-simd','-lstm','-simd-lstm','-relaxedsimd','-relaxedsimd-lstm'];
const packages = [
  {name:'tesseract.js', version:'7.0.0', integrity:'exPBkd+z+wM1BuMkx/Bjv43OeLBxhL5kKWsz/9JY+DXcXdiBjiAch0V49QR3oAJqCaL5qURE0vx9Eo+G5YE7mA==', files:{'dist/tesseract.min.js':'tesseract.min.js','dist/worker.min.js':'worker.min.js','LICENSE.md':'LICENSE-TESSERACT.txt'}},
  {name:'tesseract.js-core', version:'7.0.0', integrity:'WnNH518NzmbSq9zgTPeoF8c+xmilS8rFIl1YKbk/ptuuc7p6cLNELNuPAzcmsYw450ca6bLa8j3t0VAtq435Vw==', files:Object.fromEntries([['LICENSE','LICENSE-CORE.txt'],...variants.flatMap(v=>['.wasm.js','.wasm'].map(e=>[`tesseract-core${v}${e}`,`core/tesseract-core${v}${e}`]))])},
  {name:'@tesseract.js-data/spa',version:'1.0.0',integrity:'9Ln+QKq/TNu4Hy4aOp5b4nXo9U0C6IqJMzNDpAJZe/fNtz6jXG9G/hQgR/Irxj+RGf0M7Xy1MNx1yl4wQUIfeg==',files:{'4.0.0_best_int/spa.traineddata.gz':'lang/spa.traineddata.gz','package.json':'SPA-PACKAGE.json','README.md':'SPA-README.md'}}
];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
function extract(archive, expected) {
  const tar = zlib.gunzipSync(archive), out = new Map();
  for (let at=0; at+512<=tar.length;) {
    const h=tar.subarray(at,at+512); if(h.every(b=>b===0)) break;
    const str=(a,b)=>h.subarray(a,b).toString('utf8').replace(/\0.*$/s,'');
    const name=str(0,100), size=parseInt(str(124,136).trim()||'0',8), type=str(156,157);
    if(!Number.isSafeInteger(size)||size<0||at+512+size>tar.length) throw Error('TAR inválido');
    if(expected.has(name)) {
      if(type && type!=='0') throw Error('Solo archivos regulares');
      if(out.has(name)) throw Error('Entrada duplicada');
      out.set(name,tar.subarray(at+512,at+512+size));
    }
    at+=512+Math.ceil(size/512)*512;
  }
  for(const name of expected) if(!out.has(name)) throw Error(`Falta ${name}`);
  return out;
}
async function prepare({cacheDir}={}) {
  const root=path.resolve(__dirname,'app/vendor/ocr');
  const manifestPath=path.join(root,'manifest.json');
  const signature=sha(JSON.stringify(packages));
  try {
    const old=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
    if(old.signature===signature && Object.entries(old.files).every(([n,h])=>sha(fs.readFileSync(path.join(root,n)))===h)) return old;
  } catch {}
  const files={};
  for(const pkg of packages) {
    const basename=pkg.name.split('/').pop();
    const url=`https://registry.npmjs.org/${pkg.name}/-/${basename}-${pkg.version}.tgz`;
    const cached=cacheDir&&path.join(cacheDir,pkg.name.replace(/[^a-z0-9.-]/gi,'_')+'.tgz');
    let archive;
    if(cached&&fs.existsSync(cached)) archive=fs.readFileSync(cached);
    else { const res=await fetch(url); if(!res.ok) throw Error(`Descarga OCR: ${res.status}`); archive=Buffer.from(await res.arrayBuffer()); }
    if(crypto.createHash('sha512').update(archive).digest('base64')!==pkg.integrity) throw Error(`Integridad incorrecta: ${pkg.name}`);
    const entries=extract(archive,new Set(Object.keys(pkg.files).map(n=>'package/'+n)));
    for(const [source,dest] of Object.entries(pkg.files)) {
      const target=path.resolve(root,dest);
      if(!target.startsWith(root+path.sep)) throw Error('Destino inválido');
      const data=entries.get('package/'+source);
      fs.mkdirSync(path.dirname(target),{recursive:true}); fs.writeFileSync(target,data); files[dest]=sha(data);
    }
  }
  // The upstream Spanish trained data is Apache-2.0; retain a copy with the model.
  const license=fs.readFileSync(path.join(root,'LICENSE-TESSERACT.txt'));
  fs.writeFileSync(path.join(root,'LICENSE-SPA-APACHE.txt'),license); files['LICENSE-SPA-APACHE.txt']=sha(license);
  const manifest={signature,packages:packages.map(({name,version})=>({name,version})),files};
  fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={prepare,extract,packages};
if(require.main===module) prepare({cacheDir:process.argv[2]}).then(m=>console.log(`OCR local preparado: ${Object.keys(m.files).length} archivos verificados.`)).catch(e=>{console.error(e.message);process.exitCode=1;});
