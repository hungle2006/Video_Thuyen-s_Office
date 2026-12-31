// Static recipe metadata for humans and alternate AI clients; no dispatch.
const stages = new Set(['specify', 'storyboard', 'produce', 'edit', 'review', 'handoff']);
const key = value => typeof value === 'string' && /^[a-z][a-z0-9-]{1,63}$/.test(value);
const boundedText = value => typeof value === 'string' && value.trim().length > 0 &&
  value.length <= 500 && !/[\u0000-\u001f\u007f]/u.test(value);
const exactKeys = (object, keys) => !!object && typeof object === 'object' &&
  !Array.isArray(object) && JSON.stringify(Object.keys(object).sort()) === JSON.stringify([...keys].sort());
function insist(value, message) { if (!value) throw new Error(message); }

export function validateRecipeCatalog(catalog) {
  insist(exactKeys(catalog,['schemaVersion','purpose','recipes']) &&
    catalog.schemaVersion === 1 && boundedText(catalog.purpose) &&
    Array.isArray(catalog.recipes) && catalog.recipes.length > 0 &&
    catalog.recipes.length <= 64,'Invalid recipe catalog');
  const ids = new Set();
  for (const r of catalog.recipes) {
    insist(exactKeys(r,['id','stage','objective','checks','stopIf']) && key(r.id) &&
      !ids.has(r.id) && stages.has(r.stage) && boundedText(r.objective),
      'Invalid or duplicate recipe');
    ids.add(r.id);
    insist(Array.isArray(r.checks) && r.checks.length > 0 && r.checks.length <= 32 &&
      Array.isArray(r.stopIf) && r.stopIf.length > 0 && r.stopIf.length <= 32 &&
      r.stopIf.every(boundedText),'Invalid recipe checklist');
    const checks = new Set();
    for (const c of r.checks) {
      insist(exactKeys(c,['id','action','evidence']) && key(c.id) && !checks.has(c.id) &&
        boundedText(c.action) && boundedText(c.evidence),'Invalid or duplicate recipe check');
      checks.add(c.id);
    }
  }
  return catalog;
}

export function selectRecipe(catalog, selector) {
  validateRecipeCatalog(catalog);
  if (selector === '--list') return {schemaVersion:catalog.schemaVersion,
    recipes:catalog.recipes.map(({id,stage,objective})=>({id,stage,objective}))};
  if (selector === undefined) return catalog;
  insist(key(selector),'Invalid recipe selector');
  const found = catalog.recipes.find(r=>r.id===selector);
  insist(found,'Unknown recipe');
  return {schemaVersion:catalog.schemaVersion,purpose:catalog.purpose,recipe:found};
}
