import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
async function modules(dir) {
  const children = await readdir(dir, {withFileTypes:true});
  const paths = await Promise.all(children.map(entry => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? modules(path) : /\.m?js$/.test(entry.name) ? [path] : [];
  }));
  return paths.flat();
}
const within = (file, directory) => file.startsWith(resolve(root,directory)+sep);

test('static relative module graph is complete, acyclic and respects runtime boundaries', async () => {
  const paths = (await Promise.all(['src','public','scripts'].map(dir=>modules(resolve(root,dir))))).flat();
  const graph = new Map();
  for (const path of paths) {
    const text = await readFile(path,'utf8');
    const edges = [...text.matchAll(/(?:\bfrom\s*|\bimport\s*)['"]([.][^'"]+)['"]/g)]
      .map(([,requested]) => resolve(dirname(path), requested));
    for (const target of edges) {
      assert.ok(paths.includes(target), 'Missing module: '+relative(root,target));
      if (within(path,'public')) assert.ok(within(target,'public'),'Browser imports server code');
      if (within(path,'src/cloud')) assert.ok(within(target,'src/cloud'),'Cloud imports local runtime');
    }
    graph.set(path,edges);
  }
  const done=new Set(), active=new Set();
  function visit(path) {
    assert.ok(!active.has(path),'Circular static dependency: '+relative(root,path));
    if(done.has(path)) return;
    active.add(path);
    for(const target of graph.get(path))visit(target);
    active.delete(path);done.add(path);
  }
  for(const path of graph.keys())visit(path);
  assert.equal(done.size,paths.length);
});
