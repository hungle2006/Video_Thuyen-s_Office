import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const y=readFileSync(new URL('../.github/workflows/ci.yml',import.meta.url),'utf8');
const block=y.split('// OFFICE_SIGNAL_SCRIPT_BEGIN\n')[1]?.split('// OFFICE_SIGNAL_SCRIPT_END')[0];
assert.ok(block,'Expected exact inline workflow script');
const fn=new (Object.getPrototypeOf(async function(){}).constructor)('github','context','core','process',block);
const sha='a'.repeat(40),repo='Video_Thuyen-s_Office',owner='hungle2006';
async function simulate({result='success',attempt='1',head=sha,currentHead=sha,fork=false,closed=false,comments=[],event='pull_request',run=12345}={}){
 const posted=[],reads=[];
 const full=fork?'external/fork':owner+'/'+repo;
 const github={rest:{pulls:{get:async x=>{reads.push(x);return {data:{state:closed?'closed':'open',head:{sha:currentHead,repo:{full_name:owner+'/'+repo}}}};}},issues:{listComments:async()=>{},createComment:async x=>{posted.push(x);return {data:{id:987}};}}},paginate:async()=>comments};
 const context={repo:{owner,repo},eventName:event,payload:{pull_request:{number:7,head:{sha:head,repo:{full_name:full}}}},runId:run};
 await fn(github,context,{info:()=>{}},{env:{OFFICE_TEST_RESULT:result,OFFICE_RUN_ATTEMPT:attempt}});
 return {posted,reads};
}
test('CI bridge emits only exact minimal approved PASS/FAIL markers',async()=>{
 for(const [result,label] of [['success','PASS'],['failure','FAIL']]){
  const {posted}=await simulate({result});
  assert.equal(posted.length,1);
  assert.deepEqual(posted[0],{owner,repo,issue_number:7,body:'OFFICE_CI_DONE v1 '+sha+' 12345 1\nTest result: '+label+'\nCI: https://github.com/'+owner+'/'+repo+'/actions/runs/12345'});
 }
});
test('CI bridge refuses fork, stale/closed PR, non-PR event, invalid identity and skipped test',async()=>{
 for(const config of [{fork:true},{currentHead:'b'.repeat(40)},{closed:true},{event:'push'},{head:'not-sha'},{result:'skipped'},{attempt:'abc'},{run:'not-run'}])assert.equal((await simulate(config)).posted.length,0);
});
test('CI bridge deduplicates only authentic same run attempt bot comment; forged marker cannot suppress signal',async()=>{
 const marker='OFFICE_CI_DONE v1 '+sha+' 12345 1';
 assert.equal((await simulate({comments:[{user:{login:'github-actions[bot]'},body:marker+'\nTest result: PASS'}]})).posted.length,0);
 assert.equal((await simulate({comments:[{user:{login:'outsider'},body:marker}]})).posted.length,1);
 assert.equal((await simulate({attempt:'2',comments:[{user:{login:'github-actions[bot]'},body:marker}]})).posted.length,1);
});
