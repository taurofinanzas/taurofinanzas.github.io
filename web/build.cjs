const fs=require('node:fs'),path=require('node:path');
const dist=path.resolve(__dirname,'dist');
for(const [source,target] of [['sitio','sitio'],['app','app']]){
  const dest=path.resolve(dist,target);
  if(!dest.startsWith(dist+path.sep)||!['sitio','app'].includes(path.basename(dest)))throw Error('Destino de build inválido');
  fs.rmSync(dest,{recursive:true,force:true});fs.mkdirSync(dest,{recursive:true});fs.cpSync(path.join(__dirname,source),dest,{recursive:true});
}
// Conservar la app anterior y sus datos locales durante la transición a Cloudflare.
// Cambiar el enlace principal nunca debe publicar la propuesta de recuperación cancelada.
fs.cpSync(path.join(__dirname,'app'),path.join(dist,'sitio','app'),{recursive:true});
console.log('Preparado: dist/sitio y dist/app. La publicidad conserva su configuración explícita.');
