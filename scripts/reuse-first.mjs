import { readFile } from 'node:fs/promises';
import { planReuseFirst } from '../src/v3/production-recipes/coverage.js';

try {
  if (process.argv.length!==3) throw new Error('Usage: node scripts/reuse-first.mjs PRIVATE_PLAN.json');
  const json=JSON.parse(await readFile(process.argv[2],'utf8'));
  console.log(JSON.stringify(planReuseFirst(json),null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
