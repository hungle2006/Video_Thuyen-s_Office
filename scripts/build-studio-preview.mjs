// Static preview only. Does not package or expose the localhost backend.
import {cp,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=resolve(root,'dist-studio');
const assets=[
  'studio.css','studio.js','studio-model.js','studio-views.js',
  'art-assets/v2/miko-luna-hero.jpg','character-assets/character-families-hero.jpg',
  'animation-assets/cinematic/energy-cell-preview.mp4'
];
await mkdir(out,{recursive:true});
await cp(resolve(root,'public/studio.html'),resolve(out,'index.html'));
for(const path of assets){const target=resolve(out,path);await mkdir(dirname(target),{recursive:true});await cp(resolve(root,'public',path),target);}
await writeFile(resolve(out,'vercel.json'),JSON.stringify({cleanUrls:true,headers:[{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}]}]},null,2)+'\n');
console.log('Static studio available in dist-studio/ (no server, tokens, API routes or private assets).');
