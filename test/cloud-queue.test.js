import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createQueueTransport,createQueueStore,dispatchTick,consumeTick} from '../src/cloud/queue.js';
const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222',H='a'.repeat(64),OUT='b'.repeat(64);
const msg={job_id:A,project_id:B,input_sha256:H};
const row={id:A,project_id:B,input_sha256:H,fence:7,kind:'inspect'};
const sendResult=(res,result)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));};

test('Cloudflare HTTP and Supabase RPC contracts; ack only after fenced commit',async t=>{
  const calls=[], deliveries=[msg,msg,{...msg,secret:'invalid'}]; let committed=false;
  const server=http.createServer(async(req,res)=>{
    let body='';for await(const c of req)body+=c;
    const input=JSON.parse(body);const path=req.url;
    calls.push({path,input});
    if(path.startsWith('/rest/v1/rpc/')){
      assert.equal(req.headers.apikey,'sb_secret_fixture_only');
      assert.equal(req.headers.authorization,undefined);
      assert.equal(req.headers['content-profile'],'thuyen');
      const name=path.split('/').at(-1);
      if(name==='claim_outbox')return sendResult(res,[{...msg,id:3,fence:2}]);
      if(name==='ack_outbox')return sendResult(res,true);
      if(name==='claim_job') {
        assert.equal(input.p_project_id,B);assert.equal(input.p_input_sha256,H);
        return sendResult(res,committed?[]:[row]);
      }
      if(name==='get_job_dispatch_state')return sendResult(res,'succeeded');
      if(name==='complete_job'){
        assert.equal(input.p_fence,7);assert.equal(input.p_output_sha256,OUT);
        committed=true;return sendResult(res,true);
      }
      throw Error('unexpected RPC');
    }
    assert.equal(req.headers.authorization,'Bearer test-queue-secret');
    if(path.endsWith('/messages'))return sendResult(res,{success:true,result:{}});
    if(path.endsWith('/pull'))return sendResult(res,{success:true,result:{messages:deliveries.length?[{body:deliveries.shift(),lease_id:'opaque'}]:[]}});
    if(path.endsWith('/ack')){
      if(input.acks.length)assert.equal(committed,true);
      return sendResult(res,{success:true,result:{ackCount:input.acks.length,retryCount:input.retries.length,warnings:{}}});
    }
    throw Error('unexpected endpoint');
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
  // Redirect only inside this fixture, transport itself hard-codes provider HTTPS.
  const mockHttps=async(url,options)=>fetch('http://127.0.0.1:'+server.address().port+new URL(url).pathname,options);
  const queue=createQueueTransport({accountId:'a'.repeat(32),queueId:'b'.repeat(32),token:'test-queue-secret',fetchImpl:mockHttps});
  const store=createQueueStore({supabaseUrl:'https://sample.supabase.co',serviceKey:'sb_secret_fixture_only',fetchImpl:mockHttps});
  assert.deepEqual(await dispatchTick({store,queue,dispatcher:'dispatch'}),{sent:1,pending:0});
  const run={store,queue,worker:'worker',handlers:{inspect:async()=>({sha256:OUT,result:{frames:1}})}};
  assert.equal((await consumeTick(run)).status,'completed');
  assert.equal((await consumeTick(run)).status,'duplicate_terminal');
  assert.equal((await consumeTick(run)).status,'invalid_message');
  assert.equal((await consumeTick(run)).status,'idle');
  assert.equal(calls.filter(c=>c.path.endsWith('/complete_job')).length,1);
  assert.equal(calls.filter(c=>c.path.endsWith('/claim_job')).length,2);
  assert.ok(calls.findIndex(c=>c.path.endsWith('/messages'))<calls.findIndex(c=>c.path.endsWith('/ack_outbox')));
  assert.equal(calls.find(c=>c.path.endsWith('/messages')).input.body.project_id,B);
});

test('outbox failed send retains pending; stale fencing, failure and no premature ACK',async()=>{
  const calls=[];
  const queue={publish:async()=>{throw Error('secret')},pull:async()=>({lease:'x',body:msg}),settle:async(_,ack)=>calls.push(ack)};
  const store={claimOutbox:async()=>[{...msg,id:1,fence:2}],ackOutbox:async()=>{assert.fail('must not ack failed send')},claimJob:async()=>row,complete:async()=>false,fail:async(r,w,retryable,code)=>{assert.equal(r.fence,7);assert.equal(retryable,true);assert.equal(code,'job_processing_failed');return true}};
  assert.deepEqual(await dispatchTick({store,queue,dispatcher:'d'}),{sent:0,pending:1});
  const base={store,queue,worker:'w'};
  assert.equal((await consumeTick({...base,handlers:{inspect:async()=>({sha256:OUT,result:{ok:true}})}})).status,'lease_lost');
  assert.equal((await consumeTick({...base,handlers:{inspect:async()=>{throw Error('private-provider-text')}}})).status,'failure_recorded');
  assert.deepEqual(calls,[false,true]);
});
test('strict origin, message, response and error redaction',async()=>{
  assert.throws(()=>createQueueStore({supabaseUrl:'https://bad.example',serviceKey:'secret'}),/db_configuration_invalid/);
  const queue=createQueueTransport({accountId:'a'.repeat(32),queueId:'b'.repeat(32),token:'test-secret',fetchImpl:async()=>new Response(JSON.stringify({success:false,errors:['test-secret']}),{status:200})});
  await assert.rejects(queue.publish({...msg,payload:'secret'}),/invalid_dispatch_message/);
  await assert.rejects(queue.publish(msg),e=>e.message==='queue_request_failed');
  const unack=createQueueTransport({accountId:'a'.repeat(32),queueId:'b'.repeat(32),token:'test-secret',fetchImpl:async()=>new Response(JSON.stringify({success:true,result:{ackCount:0,retryCount:0}}),{status:200})});
  await assert.rejects(unack.settle('opaque',true),/queue_ack_unconfirmed/);
});

import {createAssetVerifier} from '../src/cloud/verify-asset.js';
import {createHash} from 'node:crypto';
test('real streamed asset hash evidence and tamper rejection, no public URL', async()=>{
  const data=Buffer.from('synthetic private test fixture (not a movie)');
  const hash=createHash('sha256').update(data).digest('hex'),etag='"'+'a'.repeat(32)+'"';
  const a={id:A,project_id:B,object_key:`projects/${B}/uploads/${A}`,bytes:data.length,sha256:hash,mime:'video/mp4',etag};
  let payload=data;
  const transport={read:async(key,tag)=>{
    assert.equal(key,a.object_key);assert.equal(tag,etag);
    return new Response(new ReadableStream({start(c){c.enqueue(payload.subarray(0,5));c.enqueue(payload.subarray(5));c.close();}}),{headers:{etag,'content-type':a.mime,'content-length':String(data.length)}});
  }};
  const store={getJobAsset:async(r,w,id)=>{assert.equal(w,'w');assert.equal(id,A);return a;}};
  const job={...row,input_sha256:hash,payload:{asset_id:A}};
  const verify=createAssetVerifier({store,transport,worker:'w'});
  const result=await verify(job,{signal:new AbortController().signal});
  assert.deepEqual(result,{sha256:hash,result:{asset_id:A,verified_bytes:data.length,verified_sha256:hash,integrity:'sha256_recomputed'}});
  payload=Buffer.from(data);payload[1]^=1;
  await assert.rejects(verify(job,{signal:new AbortController().signal}),/asset_integrity_validation_failed/);
  a.project_id=A;
  await assert.rejects(verify(job,{signal:new AbortController().signal}),/asset_integrity_validation_failed/);
});
test('timed out worker does not commit late output',async()=>{
  const calls=[];
  const queue={pull:async()=>({lease:'x',body:msg}),settle:async(_,ack)=>calls.push(ack)};
  const store={claimJob:async()=>row,complete:async()=>assert.fail('timed-out handler must not commit'),fail:async(r,w,retryable,code)=>{assert.equal(code,'job_processing_timeout');assert.equal(retryable,true);return true;}};
  const result=await consumeTick({store,queue,worker:'w',runMs:1000,handlers:{inspect:async(_,opts)=>new Promise(resolve=>opts.signal.addEventListener('abort',()=>resolve({sha256:OUT,result:{late:true}}),{once:true}))}});
  assert.equal(result.status,'failure_recorded');assert.deepEqual(calls,[true]);
});
