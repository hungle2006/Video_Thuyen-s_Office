/** Cloudflare Queue REST transport, with Postgres as the single source of truth.
 * No remote work starts unless an explicitly configured scheduler calls a tick.
 * Queue messages contain only immutable identifiers. Never include user media,
 * credentials, presigned URLs or production payloads.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{64}$/;
const ID = /^[0-9a-f]{32}$/i;
const SAFE_WORKER = /^[a-zA-Z0-9_.-]{1,64}$/;
const terminal = new Set(['succeeded', 'failed', 'cancelled']);
const cleanError = code => Object.assign(new Error(code), { code });
function validMessage(body) {
  return body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).length === 3 && ['job_id','project_id','input_sha256'].every(k=>typeof body[k]==='string') && UUID.test(body.job_id)
    && UUID.test(body.project_id) && SHA.test(body.input_sha256);
}
function messageFor(row) {
  const msg = { job_id: row.job_id, project_id: row.project_id, input_sha256: row.input_sha256 };
  if (!validMessage(msg)) throw cleanError('invalid_dispatch_record');
  return msg;
}
async function jsonResponse(response, maxBytes = 1024 * 1024) {
  if (!response.ok || !response.body) throw cleanError('remote_request_failed');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw cleanError('remote_response_too_large');
      text += decoder.decode(value,{stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch { throw cleanError('remote_invalid_response'); }
  finally { await reader.cancel().catch(()=>{}); }
}

export function createQueueTransport({accountId, queueId, token, fetchImpl=fetch}) {
  if (!ID.test(accountId) || !ID.test(queueId) || typeof token !== 'string' || !token || /[\r\n]/.test(token))
    throw cleanError('queue_configuration_invalid');
  const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}/queues/${queueId}/messages`;
  async function request(suffix, body) {
    try {
      const response = await fetchImpl(base+suffix,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body)
      });
      const data=await jsonResponse(response);
      if (data?.success!==true) throw cleanError('queue_api_refused');
      return data.result;
    } catch { throw cleanError('queue_request_failed'); }
  }
  return Object.freeze({
    async publish(body) {
      if (!validMessage(body)) throw cleanError('invalid_dispatch_message');
      await request('',{body,content_type:'json'});
    },
    async pull(visibilityMs=120000) {
      if (!Number.isInteger(visibilityMs)||visibilityMs<10000||visibilityMs>600000) throw cleanError('queue_visibility_invalid');
      const result=await request('/pull',{batch_size:1,visibility_timeout_ms:visibilityMs});
      if(!Array.isArray(result?.messages)||result.messages.length>1) throw cleanError('queue_invalid_batch');
      const item=result.messages[0];
      if (!item) return null;
      if (typeof item.lease_id!=='string'||!item.lease_id||item.lease_id.length>4096) throw cleanError('queue_invalid_lease');
      return {lease:item.lease_id,body:item.body};
    },
    async settle(lease,ack) {
      if(typeof lease!=='string'||!lease||lease.length>4096) throw cleanError('queue_invalid_lease');
      const result=await request('/ack',{acks:ack?[{lease_id:lease}]:[],retries:ack?[]:[{lease_id:lease,delay_seconds:30}]});
      if(result?.ackCount!==(ack?1:0)||result?.retryCount!==(ack?0:1)||Object.keys(result.warnings||{}).length)throw cleanError('queue_ack_unconfirmed');
    }
  });
}

/** RPC service key is server-side only. Must never be handed to OAuth clients.
 * No arbitrary procedure names or host supplied by a queue message.
 */
export function createQueueStore({supabaseUrl,serviceKey,fetchImpl=fetch}) {
  let url;
  try { url=new URL(supabaseUrl); } catch { throw cleanError('db_configuration_invalid'); }
  if(url.protocol!=='https:'||!/^([a-z0-9]+)\.supabase\.co$/.test(url.hostname)||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash
     ||typeof serviceKey!=='string'||!/^sb_secret_[A-Za-z0-9_-]+$/.test(serviceKey)) throw cleanError('db_configuration_invalid');
  async function rpc(name,args) {
    try {
      const res=await fetchImpl(new URL('/rest/v1/rpc/'+name,url),{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{apikey:serviceKey,'content-type':'application/json','Accept-Profile':'thuyen','Content-Profile':'thuyen'},body:JSON.stringify(args)
      });
      return await jsonResponse(res);
    } catch { throw cleanError('db_rpc_failed'); }
  }
  const fields=m=>({p_job_id:m.job_id,p_project_id:m.project_id,p_input_sha256:m.input_sha256});
  return Object.freeze({
    claimOutbox:(id,limit,seconds)=>rpc('claim_outbox',{p_dispatcher:id,p_limit:limit,p_lease_seconds:seconds}),
    ackOutbox:(row,id)=>rpc('ack_outbox',{p_id:row.id,p_dispatcher:id,p_fence:row.fence}),
    claimJob:async(message,id,seconds)=>{const r=await rpc('claim_job',{...fields(message),p_worker_id:id,p_lease_seconds:seconds});if(Array.isArray(r)){if(r.length>1)throw cleanError('invalid_claim_result');return r[0]||null;}return r;},
    state:message=>rpc('get_job_dispatch_state',fields(message)),
    getJobAsset:(row,id,assetId)=>rpc('get_job_asset',{p_job_id:row.id,p_worker_id:id,p_fence:row.fence,p_asset_id:assetId}),
    heartbeat:(row,id,seconds)=>rpc('heartbeat_job',{p_job_id:row.id,p_worker_id:id,p_fence:row.fence,p_lease_seconds:seconds}),
    complete:(row,id,output)=>rpc('complete_job',{p_job_id:row.id,p_worker_id:id,p_fence:row.fence,p_output_sha256:output.sha256,p_result:output.result}),
    fail:(row,id,retryable,code)=>rpc('fail_job',{p_job_id:row.id,p_worker_id:id,p_fence:row.fence,p_retryable:retryable,p_error_code:code})
  });
}

export async function dispatchTick({store,queue,dispatcher,limit=4}) {
  if (typeof dispatcher!=='string'||!SAFE_WORKER.test(dispatcher)||!Number.isInteger(limit)||limit<1||limit>10) throw cleanError('dispatch_configuration_invalid');
  const rows=await store.claimOutbox(dispatcher,limit,120);
  if(!Array.isArray(rows)||rows.length>limit) throw cleanError('invalid_outbox_result');
  let sent=0, pending=0;
  for(const row of rows) {
    try {
      await queue.publish(messageFor(row));
      if (await store.ackOutbox(row,dispatcher)===true) sent++;
      else pending++;
    } catch { pending++; } // retry from durable outbox lease; duplicates safe by job fence
  }
  return {sent,pending};
}

/** One message / bounded CPU work, no arbitrary command execution.
 * Worker supplied by deployment must honor AbortSignal and persist outputs
 * provisionally under fence-specific immutable keys before returning a digest.
 * A result becomes visible only via successful database completion.
 */
export async function consumeTick({store,queue,worker,handlers,leaseSeconds=60,runMs=90000}) {
  if(typeof worker!=='string'||!SAFE_WORKER.test(worker)||!Number.isInteger(leaseSeconds)||leaseSeconds<15||leaseSeconds>120||
     !Number.isInteger(runMs)||runMs<1000||runMs>180000)throw cleanError('worker_configuration_invalid');
  const delivery=await queue.pull(Math.max(10000,runMs+30000));
  if(!delivery) return {status:'idle'};
  const message=delivery.body;
  if(!validMessage(message)) {
    // Do not acknowledge invalid untrusted dispatches: DLQ captures them.
    await queue.settle(delivery.lease,false);
    return {status:'invalid_message'};
  }
  const row=await store.claimJob(message,worker,leaseSeconds);
  if(!row||!row.id) {
    const state=await store.state(message);
    const ack=terminal.has(state);
    await queue.settle(delivery.lease,ack);
    return {status:ack?'duplicate_terminal':'not_claimed'};
  }
  if(row.id!==message.job_id||row.project_id!==message.project_id||row.input_sha256!==message.input_sha256)
    throw cleanError('invalid_claim_result');
  const ctrl=new AbortController();
  let leaseLost=false, runningHeartbeat=null;
  const interval=setInterval(()=>{
    if(runningHeartbeat||ctrl.signal.aborted)return;
    runningHeartbeat=Promise.resolve().then(()=>store.heartbeat(row,worker,leaseSeconds)).then(ok=>{
      if(ok!==true) {leaseLost=true;ctrl.abort();}
    }).catch(()=>{leaseLost=true;ctrl.abort();}).finally(()=>{runningHeartbeat=null;});
  },Math.floor(leaseSeconds*1000/3));
  interval.unref?.();
  const timeout=setTimeout(()=>ctrl.abort(),runMs);
  let output, errorCode, stopWaiting;
  const handler=Object.hasOwn(handlers||{},row.kind)?handlers[row.kind]:null;
  try {
    if(typeof handler!=='function') errorCode='unsupported_job_kind';
    else {
      const cancelled=new Promise((_,reject)=>{
        stopWaiting=()=>reject(cleanError('job_aborted'));
        if(ctrl.signal.aborted)stopWaiting();
        else ctrl.signal.addEventListener('abort',stopWaiting,{once:true});
      });
      // The handler must actually cooperate with AbortSignal. Racing prevents
      // a hanging handler from recording completion; its local process still
      // requires supervision. No production provider side effects in handlers.
      output=await Promise.race([Promise.resolve().then(()=>handler(row,{signal:ctrl.signal})),cancelled]);
      if(!output||!SHA.test(output.sha256)||!output.result||typeof output.result!=='object'||Array.isArray(output.result)) errorCode='invalid_job_result';
      else if(Buffer.byteLength(JSON.stringify(output.result),'utf8')>65536) errorCode='job_result_too_large';
    }
  } catch {errorCode='job_processing_failed';}
  finally {clearInterval(interval);clearTimeout(timeout);if(stopWaiting)ctrl.signal.removeEventListener('abort',stopWaiting);if(runningHeartbeat)await runningHeartbeat;}
  if(leaseLost){await queue.settle(delivery.lease,false);return {status:'lease_lost'};}
  if(ctrl.signal.aborted)errorCode='job_processing_timeout';
  let committed;
  if(errorCode) {
    const retryable=errorCode==='job_processing_failed'||errorCode==='job_processing_timeout';
    committed=await store.fail(row,worker,retryable,errorCode);
  } else committed=await store.complete(row,worker,output);
  // fail_job writes transactional retry outbox when needed. Never ACK before
  // the successful durable transition; failure/expiry leaves redelivery safe.
  await queue.settle(delivery.lease,committed===true);
  return {status:committed===true?(errorCode?'failure_recorded':'completed'):'lease_lost'};
}
