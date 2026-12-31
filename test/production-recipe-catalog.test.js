import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRecipeCatalog, selectRecipe } from '../src/v3/production-recipes/catalog.js';

const catalog = JSON.parse(await readFile(new URL('../skills/film-production-recipes/recipes.json',import.meta.url),'utf8'));
test('published catalog validates and indexes eight distinct production recipes',()=>{
  assert.equal(validateRecipeCatalog(catalog),catalog);
  assert.deepEqual(selectRecipe(catalog,'--list').recipes.map(r=>r.id),[
    'serial-story','acting-motion','horror-2d','hybrid-render','durable-recovery',
    'dialogue-edit','master-delivery','completion-wake'
  ]);
  assert.equal(selectRecipe(catalog,'dialogue-edit').recipe.checks.find(c=>c.id==='waveform').id,'waveform');
  assert.equal(selectRecipe(catalog),catalog);
  assert.throws(()=>selectRecipe(catalog,'unknown'));
  assert.throws(()=>selectRecipe(catalog,'../path'));
});
test('catalog rejects duplicate IDs, missing evidence and unknown fields',()=>{
  const mutate = fn=>{const x=structuredClone(catalog);fn(x);return x;};
  for(const bad of [
    x=>x.schemaVersion=2,
    x=>x.recipes.push(x.recipes[0]),
    x=>x.recipes[0].checks.push(x.recipes[0].checks[0]),
    x=>delete x.recipes[0].checks[0].evidence,
    x=>x.recipes[0].stage='unspecified',
    x=>x.recipes[0].credentials='no',
    x=>x.recipes[0].stopIf=[],
    x=>x.recipes[0].checks[0].evidence='\u0000'
  ]) assert.throws(()=>validateRecipeCatalog(mutate(bad)));
});
