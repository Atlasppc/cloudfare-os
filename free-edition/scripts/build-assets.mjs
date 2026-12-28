// Self-host the pinned PDF.js build; no third-party CDN at runtime.
import fs from 'node:fs';
const root=new URL('../',import.meta.url),from=new URL('node_modules/pdfjs-dist/',root),to=new URL('public/vendor/pdf/',root);
fs.rmSync(to,{recursive:true,force:true});fs.mkdirSync(to,{recursive:true});
for(const file of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(new URL('build/'+file,from),new URL(file,to));
for(const dir of ['cmaps','standard_fonts','wasm','iccs'])if(fs.existsSync(new URL(dir+'/',from)))fs.cpSync(new URL(dir+'/',from),new URL(dir+'/',to),{recursive:true});
if(fs.existsSync(new URL('LICENSE',from)))fs.copyFileSync(new URL('LICENSE',from),new URL('LICENSE',to));
console.log('Self-hosted PDF parser ready.');
const {build}=await import('esbuild');
await build({entryPoints:['scripts/workbook.js'],bundle:true,platform:'browser',outfile:'public/workbook.js',legalComments:'inline'});
