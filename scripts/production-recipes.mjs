import { readFile } from 'node:fs/promises';
import { selectRecipe } from '../src/v3/production-recipes/catalog.js';

try {
  if (process.argv.length > 3) throw new Error('Usage: node scripts/production-recipes.mjs [--list|recipe-id]');
  const source = new URL('../skills/film-production-recipes/recipes.json', import.meta.url);
  const catalog = JSON.parse(await readFile(source,'utf8'));
  console.log(JSON.stringify(selectRecipe(catalog,process.argv[2]),null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
