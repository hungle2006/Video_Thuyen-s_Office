// Explicit allowlists are the security boundary. Never serve arbitrary publicDir paths.
import { packFiles } from '../v3/art/pack.js';
import { characterFiles } from '../v3/characters/pack.js';

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const pages = [
  ['/', 'index.html', ['app.js', 'styles.css']],
  ['/studio', 'studio.html', ['studio.css', 'studio.js', 'studio-model.js', 'studio-views.js', 'studio-tasks.js']],
  ['/v3', 'v3.html', ['v3.js', 'studio-actions.js']],
  ...['factory', 'archive', 'series', 'art', 'animation', 'characters'].map(name => [
    '/' + name, name + '.html', [name + '.js']
  ])
];
export const localPages = Object.freeze(pages.map(([route, file, dependencies]) =>
  Object.freeze({ route, file, dependencies: Object.freeze(dependencies) })));

const routes = new Map();
const add = (url, file, contentType, options = {}) => {
  if (routes.has(url)) throw new Error('Duplicate static route: ' + url);
  routes.set(url, Object.freeze({ file, contentType, ...options }));
};
for (const {route, file, dependencies} of localPages) {
  add(route, file, types.html, { security: true });
  for (const dep of dependencies) {
    if (!routes.has('/' + dep)) add('/' + dep, dep, types[dep.split('.').at(-1)], { security: true });
  }
}
for (const prefix of ['art-assets/', 'art-assets/v2/']) {
  add('/' + prefix + 'miko-luna-rig.glb', prefix + 'miko-luna-rig.glb.gz', 'model/gltf-binary', { gzip: true });
  for (const name of packFiles.filter(name => !name.endsWith('.gz'))) {
    add('/' + prefix + name, prefix + name, name.endsWith('.jpg') ? 'image/jpeg' : 'application/json');
  }
}
for (const prefix of ['animation-assets/', 'animation-assets/cinematic/']) {
  add('/' + prefix + 'energy-cell-preview.mp4', prefix + 'energy-cell-preview.mp4', 'video/mp4', { length: true });
}
add('/character-assets/character-families.glb', 'character-assets/character-families.glb.gz', 'model/gltf-binary', { gzip: true });
for (const name of characterFiles.filter(name => !name.endsWith('.gz'))) {
  add('/character-assets/' + name, 'character-assets/' + name, name.endsWith('.jpg') ? 'image/jpeg' : 'application/json');
}
export const publicRoutes = Object.freeze(Object.fromEntries(routes));

// Public preview narrowly exports the synthetic Studio sample, never the owner
// console, API routes, archive, or private data.
const studio = localPages.find(p => p.route === '/studio');
export const previewFiles = Object.freeze([
  Object.freeze({ source: studio.file, target: 'index.html' }),
  ...studio.dependencies.map(file => Object.freeze({ source: file, target: file })),
  ...[
    'art-assets/v2/miko-luna-hero.jpg',
    'character-assets/character-families-hero.jpg',
    'animation-assets/cinematic/energy-cell-preview.mp4'
  ].map(file => Object.freeze({ source: file, target: file }))
]);
