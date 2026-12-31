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

test('revision gates remain discoverable under existing recipe IDs',()=>{
  const expected={
    'serial-story':['next-state'],
    'acting-motion':['revision-triage'],
    'horror-2d':['prop-causality'],
    'hybrid-render':['bounded-waves'],
    'durable-recovery':['reset-reconcile'],
    'dialogue-edit':['meaning-critical','revision-log'],
    'master-delivery':['hold-release'],
    'completion-wake':['film-level-pass']
  };
  for(const [recipeId,ids] of Object.entries(expected)){
    const recipe=selectRecipe(catalog,recipeId).recipe;
    for(const id of ids){
      const check=recipe.checks.find(c=>c.id===id);
      assert.ok(check,recipeId+': '+id);
      assert.ok(check.action.length>0 && check.evidence.length>0);
    }
  }
  assert.match(selectRecipe(catalog,'dialogue-edit').recipe.stopIf.join(' '),/meaning-critical/i);
  assert.match(selectRecipe(catalog,'master-delivery').recipe.stopIf.join(' '),/major or critical/i);
  assert.match(selectRecipe(catalog,'completion-wake').recipe.stopIf.join(' '),/Partial film, unverified master/i);
  assert.match(selectRecipe(catalog,'hybrid-render').recipe.stopIf.join(' '),/Uncertain charges/i);
});
test('skill and operator guide surface the versioned correction playbook',async()=>{
  const skill=await readFile(new URL('../skills/film-production-recipes/SKILL.md',import.meta.url),'utf8');
  const docs=await readFile(new URL('../docs/production-recipes.md',import.meta.url),'utf8');
  const playbook=await readFile(new URL('../docs/production-revision-playbook.md',import.meta.url),'utf8');
  assert.match(skill,/production-revision-playbook\.md/);
  assert.match(docs,/production-revision-playbook\.md/);
  assert.match(playbook,/Film Revision Memory & Playbook \(v1\.0/);
  assert.match(playbook,/OFFICE_FILM_DONE v1 <opaque-32-lowerhex-id> PASS/);
  const example=playbook.match(/\x60\x60\x60json\n([\s\S]*?)\n\x60\x60\x60/);
  assert.ok(example);
  const skeleton=JSON.parse(example[1]);
  assert.equal(skeleton.state,'HOLD');
  assert.equal(skeleton.inputManifestSha256,null);
  assert.equal(skeleton.render.providerJobId,null);
  assert.equal(skeleton.checks.independentFullDecode,'not_measured');
  assert.equal(skeleton.completionEvent.state,'not_registered');
});
