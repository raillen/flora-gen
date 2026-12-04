import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
const dist=resolve('dist-standalone');
let html=readFileSync(resolve(dist,'index.html'),'utf8');
const icon='data:image/svg+xml;base64,'+readFileSync(resolve('public','favicon.svg')).toString('base64');
const readAsset=(path:string)=>readFileSync(resolve(dist,path.replace(/^\//,'')),'utf8');
let scripts=0;
html=html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g,(_match:string,path:string)=>{
  scripts++;const code=readAsset(path).replaceAll('"/favicon.svg"','"'+icon+'"').replaceAll('</script','<\\/script');
  return '<script type="module">'+code+'</script>';
});
html=html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,(_match:string,path:string)=>'<style>'+readAsset(path).replaceAll('</style','<\\/style')+'</style>');
html=html.replace(/(<link\b[^>]*rel="icon"[^>]*href=")[^"]+(")/g,'$1'+icon+'$2');
if(scripts!==1||/<script\b[^>]*src=|<link\b[^>]*rel="stylesheet"/.test(html))throw new Error('Prévia não autônoma.');
mkdirSync('preview',{recursive:true});writeFileSync('preview/aquatic-preview.html',html);console.log('HTML standalone: '+Buffer.byteLength(html)+' bytes');
