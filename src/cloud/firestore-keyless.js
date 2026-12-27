/** Explicit local administrator/worker CLI transport using short-lived access
 * tokens via a pre-authorized keyless service-account impersonation. Never
 * accept static token or private key files, never log gcloud output.
 */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
export function createGoogleImpersonationFetch({serviceAccount,projectId}={}){
 if(typeof projectId!=='string'||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)||typeof serviceAccount!=='string'||!/^[a-z][a-z0-9-]{4,29}@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com$/.test(serviceAccount)||!serviceAccount.endsWith('@'+projectId+'.iam.gserviceaccount.com'))throw Error('firebase_worker_identity_required');
 let token,expires=0;
 return async (url,options={})=>{
  const u=new URL(url);
  const base='/v1/projects/'+projectId+'/databases/(default)/documents';
  if(u.origin!=='https://firestore.googleapis.com'||u.username||u.password||u.hash||!(u.pathname===base||u.pathname.startsWith(base+'/')||u.pathname.startsWith(base+':')))throw Error('firestore_credential_target_denied');
  if(!token||Date.now()>expires){
   try{
    const args=['auth','print-access-token','--impersonate-service-account='+serviceAccount,'--project='+projectId,'--quiet'];
    // Windows Cloud SDK installs gcloud.cmd; validated identifiers contain no shell metacharacters.
    const command=process.platform==='win32'?'cmd.exe':'gcloud';
    const commandArgs=process.platform==='win32'?['/d','/s','/c','gcloud.cmd '+args.join(' ')]:args;
    const {stdout}=await run(command,commandArgs,{timeout:20000,maxBuffer:32768,windowsHide:true});
    const value=stdout.trim();if(!/^[A-Za-z0-9._~-]{20,8192}$/.test(value))throw Error('invalid_token');token=value;expires=Date.now()+120000;
   }catch{throw Error('firestore_keyless_auth_unavailable');}
  }
  return fetch(url,{...options,redirect:'error',headers:{...options.headers,authorization:'Bearer '+token}});
 };
}
