// Read-only code inventory. Never reads data/, .env, private archives or credentials.
import { readFile, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defs } from '../src/v3/tool-catalog.js';
import { catalog as pipelines } from '../src/v3/planning/catalog.js';
import { providers } from '../src/v3/factory/registry.js';
import { validateRecipeCatalog } from '../src/v3/production-recipes/catalog.js';
import { localPages, previewFiles, publicRoutes } from '../src/local/public-routes.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async file => JSON.parse(await readFile(resolve(root, file), 'utf8'));
const recipes = validateRecipeCatalog(await readJson('skills/film-production-recipes/recipes.json'));
for (const entry of Object.values(publicRoutes)) await access(resolve(root, 'public', entry.file));
for (const entry of previewFiles) await access(resolve(root, 'public', entry.source));
const previewConfig = await readJson('vercel.json');
if (previewConfig.outputDirectory !== 'dist-studio') throw new Error('Unsafe preview output directory');
const skills = ['skills/film-production-recipes/SKILL.md', 'skills/horror-reuse-first/SKILL.md', 'skills/film-production-oss/SKILL.md'];
for (const skill of skills) await access(resolve(root, skill));
const counts = {
  localPages: localPages.length,
  staticRoutes: Object.keys(publicRoutes).length,
  previewFiles: previewFiles.length,
  localMcpTools: Object.keys(defs).length,
  offlinePlanningProfiles: pipelines.length,
  researchProviderReferences: providers.length,
  enabledProviderExecutions: providers.filter(p => p.executionEnabled).length,
  filmRecipes: recipes.recipes.length,
  skillEntrypoints: skills.length
};
console.log(JSON.stringify({
  counts,
  localPages: localPages.map(({route, file}) => ({route, file})),
  localMcpScopes: Object.fromEntries(Object.entries(defs).map(([name, [, scope]]) => [name, scope])),
  planningProfiles: pipelines.map(p => p.id),
  providerResearch: providers.map(({id, status, executionEnabled}) => ({id, status, executionEnabled})),
  recipes: recipes.recipes.map(r => r.id),
  skills,
  previewFiles: previewFiles.map(f => f.target),
  note: 'Static source inventory only; no live cloud, provider, credentials or private production state was queried.'
}, null, 2));
