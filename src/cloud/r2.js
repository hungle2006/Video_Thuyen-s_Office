/**
 * Private R2 transport and upload service. No routes are registered by this module.
 * Use a durable, transactional repository + an authenticated identity from the
 * gateway. No credentials or presigned URLs are included in errors.
 */
import {createHash,createHmac,randomUUID} from 'node:crypto';
import {mkdtemp,open,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const sha = x => createHash('sha256').update(x).digest('hex');
const mac = (key,data,format) => createHmac('sha256',key).update(data).digest(format);
const awsEncode = value => encodeURIComponent(String(value)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const fail = (code,status=400) => Object.assign(new Error(code),{code,status});
const requireThat = (ok,code,status) => {if(!ok)throw fail(code,status)};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HASH=/^[0-9a-f]{64}$/;
const OBJECT=new RegExp('^projects/'+UUID.source.slice(1,-1)+'/uploads/'+UUID.source.slice(1,-1)+'$');
const ETAG=/^"[0-9a-f]{32}(-[0-9]+)?"$/i;
const MIMES=new Set(['image/jpeg','video/mp4']);
const MiB=1024*1024;
const MAX=100*MiB;
const PART=5*MiB;
const MAX_AGE=15*60;
const URL_TTL=120;
const MAX_XML=128*1024;

function canonicalQuery(entries){
 return [...entries].map(([k,v])=>[awsEncode(k),awsEncode(v)]).sort(([a,b],[c,d])=>a<c?-1:a>c?1:b<d?-1:b>d?1:0).map(([a,b])=>a+'='+b).join('&');
}
function stamp(date){return date.toISOString().replace(/[:-]|\.\d{3}/g,'');}
function signingKey(secret,date){return mac(mac(mac(mac('AWS4'+secret,date),'auto'),'s3'),'aws4_request');}
function xmlDecode(s){
 requireThat(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(s),'r2_invalid_xml',502);
 return s.replace(/&(?:amp|lt|gt|quot|apos);/g,e=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[e]));
}
const xmlTag=(xml,tag)=>{
 const result=xml.match(new RegExp('<'+tag+'>([^<]*)</'+tag+'>'));
 requireThat(result,'r2_invalid_xml',502);return xmlDecode(result[1]);
};
function checkedXml(xml,root){
 requireThat(!/<!DOCTYPE|<!ENTITY|<(?:\w+:)?Error(?:\s|>)/i.test(xml)&&new RegExp('<'+root+'(?:\s[^>]*)?>').test(xml),'r2_operation_failed',502);
 return xml;
}

export function createR2Transport({accountId,bucket,accessKeyId,secretAccessKey,fetchImpl=fetch,now=()=>new Date(),testEndpoint}){
 requireThat(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket||''),'r2_configuration_invalid',500);
 requireThat(/^[a-f0-9]{32}$/.test(accountId||'')&&typeof accessKeyId==='string'&&accessKeyId.length>=8&&/^[A-Za-z0-9]+$/.test(accessKeyId)&&typeof secretAccessKey==='string'&&secretAccessKey.length>=16,'r2_configuration_invalid',500);
 // Loopback test override is explicitly restricted; never read a client-supplied endpoint.
 const origin=new URL(testEndpoint||'https://'+accountId+'.r2.cloudflarestorage.com');
 requireThat(!testEndpoint||((origin.hostname==='127.0.0.1'||origin.hostname==='[::1]')&&origin.protocol==='http:'&&origin.pathname==='/'&&!origin.search&&!origin.hash&&!origin.username&&!origin.password),'r2_configuration_invalid',500);
 const pathFor=key=>{requireThat(OBJECT.test(key),'r2_invalid_key');return '/'+bucket+'/'+key;};
 function sign(method,key,query={},headers={},body='',expires=null){
  if(expires!==null)requireThat(Number.isSafeInteger(expires)&&expires>0&&expires<=URL_TTL,'r2_invalid_expiry');
  const path=pathFor(key),time=stamp(now()),date=time.slice(0,8),scope=date+'/auto/s3/aws4_request';
  const payload=expires?'UNSIGNED-PAYLOAD':sha(body);
  const hs={...headers,host:origin.host};
  if(!expires){hs['x-amz-date']=time;hs['x-amz-content-sha256']=payload;}
  const pairs=Object.entries(hs).sort(([a],[b])=>a<b?-1:a>b?1:0),signedHeaders=pairs.map(([k])=>k).join(';');
  const canonicalHeaders=pairs.map(([k,v])=>k+':'+String(v).trim().replace(/\s+/g,' ')).join('\n')+'\n';
  const q=Object.entries(query);
  if(expires)q.push(['X-Amz-Algorithm','AWS4-HMAC-SHA256'],['X-Amz-Credential',accessKeyId+'/'+scope],['X-Amz-Date',time],['X-Amz-Expires',expires],['X-Amz-SignedHeaders',signedHeaders]);
  const canonical=[method,path,canonicalQuery(q),canonicalHeaders,signedHeaders,payload].join('\n');
  const signature=mac(signingKey(secretAccessKey,date),['AWS4-HMAC-SHA256',time,scope,sha(canonical)].join('\n'),'hex');
  if(expires)q.push(['X-Amz-Signature',signature]);
  const url=origin.origin+path+(q.length?'?'+canonicalQuery(q):'');
  delete hs.host;
  if(!expires)hs.authorization='AWS4-HMAC-SHA256 Credential='+accessKeyId+'/'+scope+', SignedHeaders='+signedHeaders+', Signature='+signature;
  return {url,headers:hs};
 }
 async function request(method,key,{query={},headers={},body='',statuses=[200],stream=false,timeout=30000}={}){
  const signed=sign(method,key,query,headers,body);
  let response;
  try{response=await fetchImpl(signed.url,{method,headers:signed.headers,body:method==='POST'?body:undefined,redirect:'error',signal:AbortSignal.timeout(timeout)});}
  catch{throw fail('r2_request_failed',502);}
  if(!statuses.includes(response.status)){await response.body?.cancel().catch(()=>{});throw fail('r2_http_'+response.status,502);}
  if(stream||method==='HEAD')return response;
  let n=0;const chunks=[];
  for await(const chunk of response.body||[]){n+=chunk.length;requireThat(n<=MAX_XML,'r2_response_too_large',502);chunks.push(chunk);}
  return Buffer.concat(chunks).toString('utf8');
 }
 return {
  presignPut(key,{bytes,mime,writeId,expires}){return sign('PUT',key,{}, {'content-length':String(bytes),'content-type':mime,'if-none-match':'*','x-amz-meta-write-id':writeId},'',expires);},
  presignPart(key,{uploadId,partNumber,bytes,expires}){return sign('PUT',key,{partNumber,uploadId},{'content-length':String(bytes)},'',expires);},
  presignGet(key,{etag,expires}){return sign('GET',key,{}, {'if-match':etag},'',expires);},
  async createMultipart(key,{mime,writeId}){
   const xml=checkedXml(await request('POST',key,{query:{uploads:''},headers:{'content-type':mime,'x-amz-meta-write-id':writeId,'if-none-match':'*'}}),'InitiateMultipartUploadResult');
   const uploadId=xmlTag(xml,'UploadId');requireThat(uploadId.length>0&&uploadId.length<=1024&&!/[\u0000-\u001f]/.test(uploadId),'r2_invalid_upload_id',502);return uploadId;
  },
  async listParts(key,uploadId){
   const xml=checkedXml(await request('GET',key,{query:{uploadId,'max-parts':1000}}),'ListPartsResult');
   requireThat(xmlTag(xml,'IsTruncated')==='false','r2_too_many_parts',502);
   return Array.from(xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g),m=>({partNumber:Number(xmlTag(m[1],'PartNumber')),bytes:Number(xmlTag(m[1],'Size')),etag:xmlTag(m[1],'ETag')}));
  },
  async completeMultipart(key,uploadId,parts){
   requireThat(parts.every(p=>Number.isSafeInteger(p.partNumber)&&p.partNumber>0&&ETAG.test(p.etag)),'r2_invalid_parts');
   const body='<CompleteMultipartUpload>'+parts.map(p=>'<Part><PartNumber>'+p.partNumber+'</PartNumber><ETag>'+p.etag+'</ETag></Part>').join('')+'</CompleteMultipartUpload>';
   checkedXml(await request('POST',key,{query:{uploadId},headers:{'if-none-match':'*','content-type':'application/xml'},body,timeout:120000}),'CompleteMultipartUploadResult');
  },
  async abortMultipart(key,uploadId){await request('DELETE',key,{query:{uploadId},statuses:[200,204,404]});},
  async head(key){const r=await request('HEAD',key,{statuses:[200,404]});return r.status===404?null:{etag:r.headers.get('etag'),bytes:Number(r.headers.get('content-length')),mime:r.headers.get('content-type'),writeId:r.headers.get('x-amz-meta-write-id')};},
  async read(key,etag){return request('GET',key,{headers:{'if-match':etag},stream:true,timeout:120000});}
 };
}

const partBytes=(s,n)=>Math.min(PART,s.bytes-(n-1)*PART);
function sameSession(s,actor,project,id){
 // IDs, key, and expected state come from durable storage, never from client input.
 requireThat(s&&s.actorId===actor&&s.projectId===project&&s.id===id&&s.key==='projects/'+project+'/uploads/'+id&&Number.isSafeInteger(s.version)&&Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=MAX&&HASH.test(s.sha256)&&MIMES.has(s.mime)&&['single','multipart'].includes(s.mode),'upload_not_found',404);
 return s;
}
function publicSession(s){return {id:s.id,projectId:s.projectId,bytes:s.bytes,mime:s.mime,sha256:s.sha256,mode:s.mode,status:s.state,expiresAt:s.expiresAt,partSize:s.mode==='multipart'?PART:null,partCount:s.mode==='multipart'?Math.ceil(s.bytes/PART):1};}

/**
 * Repository contract is documented in docs/r2-storage.md. It MUST implement
 * durable reservation/quota enforcement, membership checks, fenced transitions,
 * and atomic completion+asset publication. Do not use an in-memory repository
 * for deployment. verifyMedia MUST validate the actual private tempfile bytes
 * in an isolated processor (a metadata-only check is insufficient).
 */
export function createPrivateUploadService({transport,repository,authorize,verifyMedia,now=()=>Date.now()}){
 requireThat(transport&&repository&&typeof authorize==='function'&&typeof verifyMedia==='function','r2_configuration_invalid',500);
 const validId=id=>requireThat(typeof id==='string'&&UUID.test(id),'invalid_id');
 const access=async(actor,project,permission)=>{requireThat(typeof actor==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(actor),'invalid_id');validId(project);requireThat(await authorize({actorId:actor,projectId:project,permission}),'project_access_denied',403);};
 const load=async(actor,project,id)=>{validId(id);return sameSession(await repository.get({actorId:actor,projectId:project,id}),actor,project,id);};
 const ttl=s=>{const n=Math.floor((Date.parse(s.expiresAt)-now())/1000);requireThat(n>0,'upload_expired',409);return Math.min(URL_TTL,n);};
 async function getUpload(actor,project,id){await access(actor,project,'write');return publicSession(await load(actor,project,id));}
 async function begin(actor,project,{bytes,mime,sha256,mode='single'}={}){
  await access(actor,project,'write');
  requireThat(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=MAX&&MIMES.has(mime)&&HASH.test(sha256)&&['single','multipart'].includes(mode),'invalid_upload');
  requireThat(mode==='single'?bytes<=10*MiB:bytes>PART,'invalid_upload_mode');
  const id=randomUUID(),key='projects/'+project+'/uploads/'+id;
  let s=sameSession(await repository.reserve({id,actorId:actor,projectId:project,key,bytes,mime,sha256,mode,partSize:mode==='multipart'?PART:null,expiresAt:new Date(now()+MAX_AGE*1000).toISOString()}),actor,project,id);
  requireThat(s.state==='reserved'&&s.bytes===bytes&&s.mime===mime&&s.sha256===sha256&&s.mode===mode,'upload_reservation_conflict',409);
  if(mode==='multipart'){
   const uploadId=await transport.createMultipart(key,{mime,writeId:id});
   // If the DB response is lost, persist may have committed: do not abort
   // that potentially active session. Durable reconciliation/lifecycle handles
   // orphaned uploads. Only an explicit null CAS refusal permits abort.
   const updated=await repository.setUploadId({...s,uploadId});
   if(!updated){await transport.abortMultipart(key,uploadId).catch(()=>{});throw fail('upload_reservation_conflict',409);}
   s=sameSession(updated,actor,project,id);requireThat(s.uploadId===uploadId&&s.state==='uploading','upload_reservation_conflict',409);
  }
  return publicSession(s);
 }
 async function uploadUrl(actor,project,id,number=1){
  await access(actor,project,'write');const s=await load(actor,project,id),expires=ttl(s);
  requireThat(s.state==='reserved'||s.state==='uploading','upload_not_open',409);
  if(s.mode==='single'){
   requireThat(number===1,'invalid_part_number');
   return {...transport.presignPut(s.key,{bytes:s.bytes,mime:s.mime,writeId:id,expires}),expiresIn:expires,bytes:s.bytes,partNumber:1};
  }
  requireThat(s.state==='uploading'&&typeof s.uploadId==='string'&&s.uploadId&&Number.isSafeInteger(number)&&number>=1&&number<=Math.ceil(s.bytes/PART),'invalid_part_number');
  const bytes=partBytes(s,number);
  return {...transport.presignPart(s.key,{uploadId:s.uploadId,partNumber:number,bytes,expires}),expiresIn:expires,bytes,partNumber:number};
 }
 async function complete(actor,project,id){
  await access(actor,project,'write');let s=await load(actor,project,id);
  if(s.state==='verified')return repository.getAsset({actorId:actor,projectId:project,id});
  ttl(s);
  requireThat(['reserved','uploading'].includes(s.state),'upload_not_open',409);
  // CAS prevents same-session competing finalizations; unknown transport failure
  // must be reconciled using durable state, not by silently releasing quota.
  s=sameSession(await repository.claimVerification(s),actor,project,id);
  requireThat(s.state==='verifying','upload_verification_conflict',409);
  let workDir,handle,response;
  try{
   let head=await transport.head(s.key);
   if(!head&&s.mode==='multipart'){
    const parts=await transport.listParts(s.key,s.uploadId);
    requireThat(parts.length===Math.ceil(s.bytes/PART)&&parts.every((p,i)=>p.partNumber===i+1&&p.bytes===partBytes(s,i+1)&&ETAG.test(p.etag)),'upload_incomplete',409);
    await transport.completeMultipart(s.key,s.uploadId,parts);
    head=await transport.head(s.key);
   }
   requireThat(head&&head.writeId===s.id&&head.bytes===s.bytes&&head.mime===s.mime&&ETAG.test(head.etag),'upload_metadata_mismatch',409);
   response=await transport.read(s.key,head.etag);
   requireThat(response.headers.get('etag')===head.etag&&response.headers.get('content-type')===s.mime&&Number(response.headers.get('content-length'))===s.bytes&&response.headers.get('x-amz-meta-write-id')===s.id,'upload_metadata_mismatch',409);
   workDir=await mkdtemp(join(tmpdir(),'thuyen-media-'));const path=join(workDir,s.mime==='image/jpeg'?'asset.jpg':'asset.mp4');
   handle=await open(path,'wx',0o600);const digest=createHash('sha256');let bytes=0;
   for await(const chunk of response.body){bytes+=chunk.length;requireThat(bytes<=s.bytes&&bytes<=MAX,'upload_size_mismatch',409);digest.update(chunk);await handle.writeFile(chunk);}
   await handle.sync();await handle.close();handle=null;
   requireThat(bytes===s.bytes&&digest.digest('hex')===s.sha256,'upload_digest_mismatch',409);
   const media=await verifyMedia({path,mime:s.mime,bytes,sha256:s.sha256});
   requireThat(media&&media.valid===true,'upload_media_invalid',409);
   // Only immutable create-once object is exposed. Condition headers are signed
   // for single PUT; multipart Complete is server-only and conditional.
   await access(actor,project,'write');
   const asset=await repository.finalize({...s,verifiedBytes:bytes,verifiedSha256:s.sha256,verifiedMime:s.mime,etag:head.etag,media});
   requireThat(asset&&asset.id===s.id&&asset.projectId===s.projectId&&asset.key===s.key&&asset.sha256===s.sha256&&asset.etag===head.etag&&asset.bytes===s.bytes&&asset.mime===s.mime&&asset.state==='verified','upload_finalize_conflict',409);return asset;
  }catch(error){
   // A transport error may mean an operation committed. Preserve reservation.
   // Verifier errors and incomplete uploading can be retried using durable CAS.
   await repository.releaseVerification(s).catch(()=>{});
   if(error?.code&&/^(?:upload_|r2_|project_access_denied)/.test(error.code))throw error;
   throw fail('upload_verification_failed',409);
  }finally{await response?.body?.cancel().catch(()=>{});await handle?.close().catch(()=>{});if(workDir)await rm(workDir,{recursive:true,force:true});}
 }
 async function downloadUrl(actor,project,id){
  await access(actor,project,'read');validId(id);
  const a=await repository.getAsset({actorId:actor,projectId:project,id});
  requireThat(a&&a.projectId===project&&a.id===id&&a.key==='projects/'+project+'/uploads/'+id&&a.state==='verified'&&ETAG.test(a.etag),'asset_not_found',404);
  return {...transport.presignGet(a.key,{etag:a.etag,expires:URL_TTL}),expiresIn:URL_TTL,mime:a.mime,bytes:a.bytes,sha256:a.sha256};
 }
 async function abort(actor,project,id){
  await access(actor,project,'write');const s=await load(actor,project,id);
  requireThat(['reserved','uploading','aborted'].includes(s.state),'upload_not_open',409);
  if(s.state!=='aborted')await repository.abort(s);
  if(s.mode==='multipart'&&s.uploadId)await transport.abortMultipart(s.key,s.uploadId);
  // Do not delete a committed object while a previous signed PUT can replay.
  // Retain quota until expiration+cleanup reconciliation confirms it is safe.
  return {id,status:'aborted'};
 }
 return {begin,getUpload,uploadUrl,complete,downloadUrl,abort};
}
