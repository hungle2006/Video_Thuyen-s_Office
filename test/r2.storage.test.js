import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,createHmac,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createPrivateUploadService,createR2Transport} from '../src/cloud/r2.js';
import {probeImage,probe} from '../src/v3/media.js';

const sha=x=>createHash('sha256').update(x).digest('hex');
const md5=x=>createHash('md5').update(x).digest('hex');
const secret='test-only-private-signing-secret';
const keyId='TESTKEY000001';
const mimeJPEG='image/jpeg',mimeMP4='video/mp4',MiB=1024*1024;
const owner=randomUUID(),reader=randomUUID(),other=randomUUID(),project=randomUUID(),otherProject=randomUUID();

// A local S3-compatible HTTP fixture, not a Cloudflare account. Verifies SigV4
// independently of transport, exercises actual HTTP byte transfers and conditions.
async function fixture(t){
 const objects=new Map,uploads=new Map;
 let now=Date.now(),calls=0;
 const digest=(k,v)=>createHmac('sha256',k).update(v).digest();
 const enc=x=>encodeURIComponent(x).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 const server=createServer(async(req,res)=>{
  calls++;
  const u=new URL(req.url,'http://localhost'),query=u.searchParams,h=req.headers,body=[];
  for await(const b of req)body.push(b);const bytes=Buffer.concat(body);
  try{
   const isURL=query.has('X-Amz-Signature');let time,scope,signed,signature;
   if(isURL){
    assert.equal(query.get('X-Amz-Algorithm'),'AWS4-HMAC-SHA256');
    const c=query.get('X-Amz-Credential');assert.equal(c.split('/')[0],keyId);scope=c.slice(c.indexOf('/')+1);
    time=query.get('X-Amz-Date');signed=query.get('X-Amz-SignedHeaders');signature=query.get('X-Amz-Signature');
    const timestamp=Date.parse(time.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,'$1-$2-$3T$4:$5:$6Z'));
    assert(now-timestamp<=Number(query.get('X-Amz-Expires'))*1000);assert(now>=timestamp-1000);
   }else{
    const match=h.authorization.match(/^AWS4-HMAC-SHA256 Credential=([^/]+)\/([^,]+), SignedHeaders=([^,]+), Signature=([a-f0-9]+)$/);
    assert.equal(match[1],keyId);[, ,scope,signed,signature]=match;time=h['x-amz-date'];assert.equal(h['x-amz-content-sha256'],sha(bytes));
   }
   const names=signed.split(';');assert.deepEqual(names,[...names].sort());
   const canonicalHeaders=names.map(name=>{assert(h[name]!==undefined);return name+':'+String(h[name]).trim().replace(/\s+/g,' ');}).join('\n')+'\n';
   const canonicalQuery=[...query].filter(([k])=>k!=='X-Amz-Signature').map(([k,v])=>enc(k)+'='+enc(v)).sort().join('&');
   const canon=req.method+'\n'+u.pathname+'\n'+canonicalQuery+'\n'+canonicalHeaders+'\n'+signed+'\n'+(isURL?'UNSIGNED-PAYLOAD':sha(bytes));
   const date=time.slice(0,8);assert.equal(scope,date+'/auto/s3/aws4_request');
   const derived=['auto','s3','aws4_request'].reduce((k,v)=>digest(k,v),digest('AWS4'+secret,date));
   assert.equal(digest(derived,'AWS4-HMAC-SHA256\n'+time+'\n'+scope+'\n'+sha(canon)).toString('hex'),signature);
  }catch{res.writeHead(403);res.end();return;}
  const objectKey=u.pathname;const existing=objects.get(objectKey);
  const store=(bytes,mime,writeId)=>{const obj={bytes,mime,writeId,etag:'"'+md5(bytes)+'"'};objects.set(objectKey,obj);return obj;};
  const xml=(body,status=200)=>{res.writeHead(status,{'content-type':'application/xml'});res.end(body);};
  const done=status=>{res.writeHead(status);res.end();};
  if(req.method==='PUT'&&!query.has('uploadId')){
   if(h['if-none-match']!=='*')return done(403);
   if(existing)return done(412);
   store(bytes,h['content-type'],h['x-amz-meta-write-id']);return done(200);
  }
  if(req.method==='POST'&&query.has('uploads')){
   if(existing)return done(412);
   const id='fixture+/='+randomUUID();uploads.set(id,{objectKey,mime:h['content-type'],writeId:h['x-amz-meta-write-id'],parts:new Map()});
   return xml('<InitiateMultipartUploadResult><UploadId>'+id+'</UploadId></InitiateMultipartUploadResult>');
  }
  if(query.has('uploadId')){
   const id=query.get('uploadId'),up=uploads.get(id);if(!up||up.objectKey!==objectKey)return done(404);
   if(req.method==='PUT'){up.parts.set(Number(query.get('partNumber')),{bytes,etag:'"'+md5(bytes)+'"'});return done(200);}
   const parts=[...up.parts].sort(([a],[b])=>a-b);
   if(req.method==='GET')return xml('<ListPartsResult><IsTruncated>false</IsTruncated>'+parts.map(([n,p])=>'<Part><PartNumber>'+n+'</PartNumber><Size>'+p.bytes.length+'</Size><ETag>'+p.etag+'</ETag></Part>').join('')+'</ListPartsResult>');
   if(req.method==='POST'){
    if(existing||h['if-none-match']!=='*')return done(412);
    const expected='<CompleteMultipartUpload>'+parts.map(([n,p])=>'<Part><PartNumber>'+n+'</PartNumber><ETag>'+p.etag+'</ETag></Part>').join('')+'</CompleteMultipartUpload>';
    if(bytes.toString()!==expected)return xml('<Error><Code>InvalidPart</Code></Error>');
    const obj=store(Buffer.concat(parts.map(([,p])=>p.bytes)),up.mime,up.writeId);uploads.delete(id);
    return xml('<CompleteMultipartUploadResult><ETag>'+obj.etag+'</ETag></CompleteMultipartUploadResult>');
   }
   if(req.method==='DELETE'){uploads.delete(id);return done(204);}
  }
  if(!existing)return done(404);
  if(h['if-match']&&h['if-match']!==existing.etag)return done(412);
  res.writeHead(200,{'content-type':existing.mime,'content-length':String(existing.bytes.length),'etag':existing.etag,'x-amz-meta-write-id':existing.writeId});
  res.end(req.method==='HEAD'?'':existing.bytes);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const transport=createR2Transport({accountId:'a'.repeat(32),bucket:'private-fixture',accessKeyId:keyId,secretAccessKey:secret,testEndpoint:'http://127.0.0.1:'+server.address().port,now:()=>new Date(now)});
 let reserved=0,denyReserve=false;const sessions=new Map,assets=new Map;
 const copy=s=>structuredClone(s);
 function get({actorId,projectId,id}){const s=sessions.get(id);return s?.actorId===actorId&&s?.projectId===projectId?copy(s):null;}
 function change(s,patch){const old=sessions.get(s.id);if(!old||old.version!==s.version)throw new Error('conflict');const next={...old,...patch,version:old.version+1};sessions.set(s.id,next);return copy(next);}
 const repository={
  async reserve(s){if(denyReserve||reserved+s.bytes>20*MiB)throw Object.assign(new Error('quota'),{code:'quota_exceeded'});reserved+=s.bytes;const row={...s,state:'reserved',version:1};sessions.set(s.id,row);return copy(row);},
  async get(s){return get(s);},
  async setUploadId(s){return change(s,{uploadId:s.uploadId,state:'uploading'});},
  async claimVerification(s){return change(s,{state:'verifying'});},
  async releaseVerification(s){return change(s,{state:s.mode==='single'?'reserved':'uploading'});},
  async finalize(s){change(s,{state:'verified'});const a={id:s.id,projectId:s.projectId,key:s.key,etag:s.etag,bytes:s.verifiedBytes,mime:s.verifiedMime,sha256:s.verifiedSha256,state:'verified',media:s.media};assets.set(s.id,a);return copy(a);},
  async getAsset({projectId,id}){const a=assets.get(id);return a?.projectId===projectId?copy(a):null;},
  async abort(s){return change(s,{state:'aborted'});}
 };
 const service=createPrivateUploadService({transport,repository,now:()=>now,authorize:async({actorId,projectId,permission})=>projectId===project&&(actorId===owner||actorId===reader&&permission==='read')||projectId===otherProject&&actorId===other,verifyMedia:async ({path,mime})=>({valid:true,...await (mime===mimeJPEG?probeImage(path):probe(path))})});
 return {service,transport,objects,uploads,assets,sessions,clock:n=>now+=n,deny:()=>denyReserve=true,calls:()=>calls};
}
async function put(url,data,override={}){return fetch(url.url,{method:'PUT',headers:{...url.headers,...override},body:data});}
function jpeg(){
 return execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=size=64x64:color=blue','-frames:v','1','-threads','1','-c:v','mjpeg','-f','image2pipe','pipe:1']);
}
function largeVideo(){
 const base=execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=size=64x64:color=blue:rate=5','-t','1','-threads','1','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
 // Legal MP4 free box makes a small synthetic video cross the multipart boundary.
 const padding=Buffer.alloc(5*MiB+123);padding.writeUInt32BE(padding.length,0);padding.write('free',4);
 return Buffer.concat([base,padding]);
}
test('private single PUT, actual JPEG validation, digest, create-only replay and scoped GET',async t=>{
 const f=await fixture(t),{service}=f,data=jpeg();
 const s=await service.begin(owner,project,{bytes:data.length,mime:mimeJPEG,sha256:sha(data)});
 assert(!('key'in s));assert(!('uploadId'in s));assert.equal(s.status,'reserved');
 await assert.rejects(service.downloadUrl(owner,project,s.id),/asset_not_found/);
 await assert.rejects(service.uploadUrl(other,otherProject,s.id),/upload_not_found/);
 await assert.rejects(service.uploadUrl(reader,project,s.id),/project_access_denied/);
 const url=await service.uploadUrl(owner,project,s.id);
 assert.equal(url.expiresIn,120);assert(!url.url.includes(secret));assert.equal(url.headers['if-none-match'],'*');
 assert.equal((await put(url,data,{'content-type':mimeMP4})).status,403);
 assert.equal((await put(url,data)).status,200);
 assert.equal((await put(url,data)).status,412);
 const a=await service.complete(owner,project,s.id);assert.equal(a.sha256,sha(data));assert.equal(a.media.codec,'mjpeg');
 assert.deepEqual(await service.complete(owner,project,s.id),a);
 await assert.rejects(service.uploadUrl(owner,project,s.id),/upload_not_open/);
 await assert.rejects(service.downloadUrl(other,otherProject,s.id),/asset_not_found/);
 const read=await service.downloadUrl(reader,project,s.id);
 assert.deepEqual(Buffer.from(await (await fetch(read.url,{headers:read.headers})).arrayBuffer()),data);
 assert.equal((await fetch(read.url)).status,403);
 f.clock(121000);assert.equal((await fetch(read.url,{headers:read.headers})).status,403);
});
test('multipart enforces exact parts and final checksum, real FFprobe; abort and wrong project denial',async t=>{
 const f=await fixture(t),{service}=f,data=largeVideo();
 const s=await service.begin(owner,project,{mode:'multipart',bytes:data.length,mime:mimeMP4,sha256:sha(data)});
 assert.equal(s.partCount,2);assert.equal(s.partSize,5*MiB);
 await assert.rejects(service.uploadUrl(owner,project,s.id,3),/invalid_part_number/);
 await assert.rejects(service.complete(other,otherProject,s.id),/upload_not_found/);
 const u1=await service.uploadUrl(owner,project,s.id,1),u2=await service.uploadUrl(owner,project,s.id,2);
 assert.equal((await put(u1,data.subarray(0,u1.bytes))).status,200);
 await assert.rejects(service.complete(owner,project,s.id),/upload_incomplete/);
 assert.equal(f.sessions.get(s.id).state,'uploading');
 assert.equal((await put(u2,data.subarray(u1.bytes))).status,200);
 const a=await service.complete(owner,project,s.id);
 assert.equal(a.sha256,sha(data));assert.equal(a.bytes,data.length);assert.equal(a.media.codec,'h264');assert.equal(f.uploads.size,0);
 const pending=await service.begin(owner,project,{mode:'multipart',bytes:data.length,mime:mimeMP4,sha256:sha(data)});
 const presigned=await service.uploadUrl(owner,project,pending.id,1);
 assert.equal((await service.abort(owner,project,pending.id)).status,'aborted');assert.equal(f.uploads.size,0);
 assert.equal((await put(presigned,data.subarray(0,5*MiB))).status,404);
 await assert.rejects(service.complete(owner,project,pending.id),/upload_not_open/);
});
test('digest mismatch, fake JPEG, rollback reservation, validation and expired links fail closed',async t=>{
 const f=await fixture(t),{service}=f,data=jpeg();
 const s=await service.begin(owner,project,{bytes:data.length,mime:mimeJPEG,sha256:'f'.repeat(64)});
 assert.equal((await put(await service.uploadUrl(owner,project,s.id),data)).status,200);
 await assert.rejects(service.complete(owner,project,s.id),/upload_digest_mismatch/);assert.equal(f.assets.size,0);
 const fake=Buffer.from('not JPEG');
 const bad=await service.begin(owner,project,{bytes:fake.length,mime:mimeJPEG,sha256:sha(fake)});
 assert.equal((await put(await service.uploadUrl(owner,project,bad.id),fake)).status,200);
 await assert.rejects(service.complete(owner,project,bad.id),/upload_verification_failed/);assert.equal(f.assets.size,0);
 const pending=await service.begin(owner,project,{bytes:data.length,mime:mimeJPEG,sha256:sha(data)});
 const url=await service.uploadUrl(owner,project,pending.id);
 f.clock(901000);await assert.rejects(service.uploadUrl(owner,project,pending.id),/upload_expired/);assert.equal((await put(url,data)).status,403);
 await assert.rejects(service.begin(owner,project,{bytes:1,mime:'text/html',sha256:sha(data)}),/invalid_upload/);
 await assert.rejects(service.begin(owner,'../other',{bytes:1,mime:mimeJPEG,sha256:sha(data)}),/invalid_id/);
 f.deny();const before=f.calls();
 await assert.rejects(service.begin(owner,project,{mode:'multipart',bytes:6*MiB,mime:mimeMP4,sha256:sha(data)}),/quota/);assert.equal(f.calls(),before);
});
