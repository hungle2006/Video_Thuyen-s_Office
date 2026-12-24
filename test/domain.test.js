import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreTrend,weights,newTrend,newProject,advanceProject,stages,agentStatus} from '../src/domain.js';
const metrics=Object.fromEntries(Object.keys(weights).map(k=>[k,80]));
test('weighted score is normalized and validates input',()=>{
  assert.equal(scoreTrend(metrics),80);
  assert.throws(()=>scoreTrend({...metrics,velocity:101}));
  assert.throws(()=>scoreTrend({}));
});
test('trend requires evidence and URL',()=>{
  assert.throws(()=>newTrend({title:'a',source:'javascript:alert(1)',evidence:'b',metrics}));
  assert.equal(newTrend({title:'a',source:'https://example.com',evidence:'b',metrics}).type,'manual');
});
test('project stages are ordered; QA and approval gates cannot be skipped',()=>{
  let p=newProject({title:'Test',channel:'Xóm AI'});
  assert.throws(()=>advanceProject(p,{expectedStage:'script',evidence:'done'}));
  for(const stage of stages.slice(0,-1)){
    assert.equal(p.stage,stage.id);
    if(['qa','approval'].includes(p.stage)) assert.throws(()=>advanceProject(p,{expectedStage:p.stage,evidence:'done'}));
    p=advanceProject(p,{expectedStage:p.stage,evidence:'done',checks:{quality:true,rights:true,aiLabel:true,humanApproved:true}});
  }
  assert.equal(p.status,'ready');
  assert.equal(p.history.length,10);
  assert.throws(()=>advanceProject(p,{expectedStage:'ready',evidence:'done'}));
});
test('assigned agent status tracks tasks rather than simulating AI',()=>{
  const p=newProject({title:'Test',channel:'Xóm AI'});
  assert.equal(agentStatus([p]).find(a=>a.id==='trend').tasks.length,1);
  assert.equal(agentStatus([p]).find(a=>a.id==='video').tasks.length,0);
  assert.throws(()=>newProject({title:'Test',channel:'X',trendId:'missing'}));
});
