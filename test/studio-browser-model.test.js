import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,freshProject,loadState,saveState,selected,completeStage,invalidate,stageError,makePackage,duration,approved,scenePrompt} from '../public/studio-model.js';
import {renderView,esc} from '../public/studio-views.js';
test('demo projects persist and are isolated from backend data',()=>{
 const m=new Map(), storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const state=initialState();const project=freshProject('Tập 2','Series');
 state.projects.push(project);state.selected=project.id;saveState(storage,state);
 assert.equal(selected(loadState(storage)).title,'Tập 2');assert.equal(duration(state.projects[0]),60);
 assert.ok(!JSON.stringify(state).includes('ownerToken'));
});
test('gates enforce ordering, validation and invalidation',()=>{
 const p=selected(initialState());assert.throws(()=>completeStage(p,'script'),/trước/);
 for(const key of ['research','script','storyboard','handoff'])completeStage(p,key);
 assert.match(stageError(p,'review'),/kiểm định/);
 p.scenes.forEach(s=>s.decision='approved');assert.equal(approved(p),10);
 completeStage(p,'review');completeStage(p,'delivery');
 invalidate(p,'storyboard');assert.deepEqual(p.completed,['research','script']);
 assert.equal(makePackage(p).type,'thuyen-studio-browser-draft');
 assert.match(scenePrompt(p,p.scenes[0]),/Vietnamese dialogue/);
});
test('untrusted project content is HTML escaped, public UI has no token field',()=>{
 const state=initialState(),p=selected(state);p.title='<img src=x onerror=alert(1)>';
 const args={state,p,s:p.scenes[0],local:false,backend:{}};
 assert.ok(renderView({...args,route:'overview'}).includes(esc(p.title)));
 assert.ok(!renderView({...args,route:'connections'}).includes('name="token"'));
 assert.ok(renderView({...args,route:'connections',local:true}).includes('name="token"'));
});
