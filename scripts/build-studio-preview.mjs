// Static preview only. Never package the local production server or its data.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'dist-studio');
const assets = [
  'studio.css', 'studio.js', 'studio-model.js', 'studio-views.js', 'studio-tasks.js',
  'art-assets/v2/miko-luna-hero.jpg',
  'character-assets/character-families-hero.jpg',
  'animation-assets/cinematic/energy-cell-preview.mp4'
];
const config = JSON.parse(await readFile(resolve(root, 'vercel.json'), 'utf8'));
if (config.outputDirectory !== 'dist-studio') {
  throw new Error('Vercel output must be the isolated dist-studio directory.');
}
// The output is disposable. Never leave an old or private file in a new build.
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(resolve(root, 'public/studio.html'), resolve(out, 'index.html'));
for (const path of assets) {
  const target = resolve(out, path);
  await mkdir(dirname(target), { recursive: true });
  await cp(resolve(root, 'public', path), target);
}
// Standalone uploads of the output use the same routing/security policy,
// without the Git build settings (the output has already been built).
const { cleanUrls, headers } = config;
await writeFile(resolve(out, 'vercel.json'), JSON.stringify({ cleanUrls, headers }, null, 2) + '\n');
console.log('Static studio available in dist-studio/ (no server, tokens, API routes or private assets).');
