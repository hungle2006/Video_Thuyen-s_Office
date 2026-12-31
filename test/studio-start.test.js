import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolveStudioLocation,parseRoute,taskHash,TASKS} from '../public/studio-tasks.js';
import {renderView} from '../public/studio-views.js';
import {initialState,selected,REFS} from '../public/studio-model.js';

const start={route:'overview',task:'',hash:'#start',atStart:true};
test('root and Start open the introduction; overview and old task links remain direct',()=>{
  assert.deepEqual(resolveStudioLocation(''),start);
  assert.deepEqual(resolveStudioLocation('#start'),start);
  assert.deepEqual(resolveStudioLocation('#overview'),{route:'overview',task:'',hash:'#overview',atStart:false});
  assert.deepEqual(resolveStudioLocation('#unknown'),{route:'overview',task:'',hash:'#overview',atStart:false});
  for(const [route,tasks] of Object.entries(TASKS)){
    for(const [task] of tasks){
      const hash=taskHash(route,task);
      assert.deepEqual(resolveStudioLocation(hash),{route,task,hash,atStart:false});
    }
    const direct=resolveStudioLocation('#'+route);
    assert.deepEqual(parseRoute('#'+route),{route:direct.route,task:direct.task});
    assert.equal(direct.atStart,false);
  }
});
test('Start is ahead of the existing workspace and uses only real bundled media',async()=>{
  const html=await readFile(new URL('../public/studio.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('id="start"')>=0 && html.indexOf('id="start"')<html.indexOf('id="overview"'));
  assert.match(html,/href="#overview" data-enter-studio/);
  assert.match(html,/id="start-video"[^>]*controls muted loop playsinline/);
  assert.match(html,/Cuộn xuống Tổng quan/);
  for(const asset of REFS)assert.ok(html.includes(asset.url));
  const source=await readFile(new URL('../public/studio.js',import.meta.url),'utf8');
  assert.match(source,/\$\('start'\)\.hidden=route!=='overview'/);
  assert.match(source,/scrollIntoView\(/);
  assert.match(source,/prefers-reduced-motion: reduce/);
  assert.match(source,/history\.pushState\(null,'','#overview'\)/);
  assert.match(source,/startVideo\.pause\(\)/);
  const state=initialState(),p=selected(state);
  const view=renderView({route:'overview',state,p,local:false,backend:{}});
  assert.match(view,/workspace-project/);
  assert.doesNotMatch(view,/Từ ý tưởng<br>đến video/);
  assert.match(view,/id="task-rail"/);
});
