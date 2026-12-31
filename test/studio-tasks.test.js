import test from 'node:test';
import assert from 'node:assert/strict';
import {TASKS,defaultTask,parseRoute,taskHash,taskLabel} from '../public/studio-tasks.js';
import {TITLES,initialState,selected,freshProject,STAGES} from '../public/studio-model.js';
import {renderView} from '../public/studio-views.js';

const state=initialState(),p=selected(state);
const render=(route,task,extra={})=>renderView({route,task,state,p,s:p.scenes[0],local:false,backend:{},...extra});

test('legacy page hashes resolve to the first task and every task round-trips',()=>{
  assert.deepEqual(Object.keys(TASKS),Object.keys(TITLES).filter(x=>x!=='overview'));
  for(const [route,tasks] of Object.entries(TASKS)){
    assert.deepEqual(parseRoute('#'+route),{route,task:defaultTask(route)});
    assert.deepEqual(parseRoute('#'+route+'/unknown'),{route,task:defaultTask(route)});
    for(const [task,label] of tasks){
      assert.deepEqual(parseRoute(taskHash(route,task)),{route,task});
      assert.equal(taskLabel(route,task),label);
    }
  }
  for(const hash of ['','#bad','#__proto__','#constructor','#%3Cscript%3E']){
    assert.deepEqual(parseRoute(hash),{route:'overview',task:''});
  }
  assert.deepEqual(parseRoute('#research/confirm/bad'),{route:'research',task:'brief'});
});

test('task pages render only their own content and exactly one selected task link',()=>{
  for(const [route,tasks] of Object.entries(TASKS)){
    for(const [task] of tasks){
      const html=render(route,task);
      assert.match(html,new RegExp('data-task-panel="'+task+'"'));
      assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
      assert.equal((html.match(/data-task-panel=/g)||[]).length,1);
      for(const [id] of tasks)assert.ok(html.includes('href="'+taskHash(route,id)+'"'));
    }
  }
  assert.match(render('research','brief'),/data-form="research"/);
  assert.doesNotMatch(render('research','agent'),/data-form="research"/);
  assert.match(render('research','agent'),/data-action="copy-research"/);
  assert.match(render('agents','assign'),/data-agent="Director"/);
  assert.doesNotMatch(render('agents','assign'),/data-action="agent-brief"/);
  assert.match(render('agents','briefs'),/data-action="agent-brief"/);
  assert.match(render('assets','videos'),/<video controls/);
  assert.doesNotMatch(render('assets','images'),/<video/);
  assert.match(render('assets','images'),/data-index="1"/);
  assert.match(render('delivery','timeline'),/data-action="export-srt"/);
  assert.match(render('delivery','export'),/connections\/owner/);
  assert.match(render('settings','backup'),/data-action="export-workspace"/);
  assert.doesNotMatch(render('settings','backup'),/data-action="reset"/);
});

test('review gates remain explicit; task navigation never mutates projects',()=>{
  const snapshot=JSON.stringify(state);
  for(const {id} of STAGES){
    assert.match(render(id,'confirm'),new RegExp('data-stage="'+id+'"'));
    assert.doesNotMatch(render(id,defaultTask(id)),/data-action="complete"/);
  }
  assert.match(render('review','confirm'),/data-action="complete"[^>]+disabled/);
  assert.equal(JSON.stringify(state),snapshot);
});

test('overview links each actual stage; custom projects have no misleading sample cover',()=>{
  const html=render('overview');
  for(const {id} of STAGES)assert.ok(html.includes('href="'+taskHash(id)+'"'));
  assert.match(html,/id="task-rail"/);
  assert.match(html,/data-action="scroll-tasks"/);
  const custom=freshProject('Phim mới','');
  assert.doesNotMatch(render('overview','',{p:custom}),/class="project-cover"/);
});
