import {createHash} from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const ETAG=/^"[a-f0-9]{32}(?:-\d+)?"$/i;
const MAX=100*1024*1024;
const MIME=new Set(['image/jpeg','video/mp4']);
const invalid=()=>new Error('asset_integrity_validation_failed');

/** First bounded cloud worker handler: re-hash already verified private media.
 * No FFmpeg/ASR/provider execution, signed URL exposure or mutation.
 */
export function createAssetVerifier({store,transport,worker}) {
  return async (row,{signal})=>{
    const id=row.payload?.asset_id;
    if(typeof id!=='string'||!UUID.test(id)||!SHA.test(row.input_sha256)||signal.aborted)throw invalid();
    const a=await store.getJobAsset(row,worker,id);
    if(!a||a.id!==id||a.project_id!==row.project_id||a.object_key!==`projects/${row.project_id}/uploads/${id}`
      ||!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>MAX||a.sha256!==row.input_sha256||
      !ETAG.test(a.etag)||!MIME.has(a.mime)||signal.aborted)throw invalid();
    const response=await transport.read(a.object_key,a.etag);
    if(!response.ok||!response.body||response.headers.get('etag')!==a.etag||response.headers.get('content-type')!==a.mime||
      Number(response.headers.get('content-length'))!==a.bytes) {await response.body?.cancel().catch(()=>{});throw invalid();}
    const reader=response.body.getReader(),hash=createHash('sha256');
    const cancel=()=>reader.cancel().catch(()=>{});
    signal.addEventListener('abort',cancel,{once:true});
    if(signal.aborted)await cancel();
    let bytes=0;
    try {
      while(true){
        if(signal.aborted)throw invalid();
        const {done,value}=await reader.read();if(done)break;
        bytes+=value.byteLength;
        if(bytes>a.bytes||bytes>MAX)throw invalid();
        hash.update(value);
      }
    } finally {signal.removeEventListener('abort',cancel);await cancel();}
    const digest=hash.digest('hex');
    if(signal.aborted||bytes!==a.bytes||digest!==a.sha256)throw invalid();
    // Deterministic evidence contains no bucket URL, media content, or token.
    return {sha256:digest,result:{asset_id:id,verified_bytes:bytes,verified_sha256:digest,integrity:'sha256_recomputed'}};
  };
}
