// Explicit one-tick CLI; no auto-start, continuous polling or provider spending.
import {createQueueTransport,createQueueStore,dispatchTick,consumeTick} from './queue.js';
import {createR2Transport} from './r2.js';
import {createAssetVerifier} from './verify-asset.js';

try {
  if(process.env.THUYEN_CLOUD_TICK!=='enabled')throw Error('cloud_tick_disabled');
  const mode=process.argv[2];
  if(!['dispatch','consume'].includes(mode))throw Error('cloud_tick_mode_required');
  const {SUPABASE_URL,SUPABASE_SECRET_KEY,CF_ACCOUNT_ID,CF_QUEUE_ID,CF_QUEUE_TOKEN,THUYEN_WORKER_ID,R2_BUCKET,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY}=process.env;
  const queue=createQueueTransport({accountId:CF_ACCOUNT_ID,queueId:CF_QUEUE_ID,token:CF_QUEUE_TOKEN});
  const store=createQueueStore({supabaseUrl:SUPABASE_URL,serviceKey:SUPABASE_SECRET_KEY});
  let result;
  if(mode==='dispatch')result=await dispatchTick({store,queue,dispatcher:THUYEN_WORKER_ID,limit:4});
  else {
    const transport=createR2Transport({accountId:CF_ACCOUNT_ID,bucket:R2_BUCKET,accessKeyId:R2_ACCESS_KEY_ID,secretAccessKey:R2_SECRET_ACCESS_KEY});
    const handler=createAssetVerifier({store,transport,worker:THUYEN_WORKER_ID});
    result=await consumeTick({store,queue,worker:THUYEN_WORKER_ID,handlers:{verify_asset:handler}});
  }
  console.log(JSON.stringify(result));
} catch {
  // Do not log provider URL, credentials, media, or response bodies.
  console.error(JSON.stringify({status:'cloud_tick_failed'}));process.exitCode=1;
}
