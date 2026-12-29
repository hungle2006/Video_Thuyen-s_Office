import {find,requireThat,uid,now,event} from '../core.js';
import {approvedPackage} from '../production.js';
// Owner-requested render of an exact already-approved image, not a model call.
export function queueStill(s,a){
 const e=find(s.episodes,a.episodeId),shot=find(e.shots,a.shotId),pkg=approvedPackage(e);
 requireThat(e.phase==='production'&&a.confirmed===true,'Production and owner confirmation required');
 requireThat(!shot.versions.length,'Still render is only for an empty shot; upload revisions manually');
 const sealed=find(pkg.payload.shots,shot.id),ref=sealed.referenceReceipts.find(r=>r.assetId===a.assetId),asset=find(s.assets,a.assetId);
 requireThat(ref&&asset.episodeId===e.id&&asset.kind==='reference'&&ref.sha256===asset.sha256,'Exact approved reference required');
 const motion=a.motion??'gentle_zoom';requireThat(['static','gentle_zoom'].includes(motion),'Unsupported motion');
 const old=s.jobs.find(j=>j.type==='still_render'&&j.episodeId===e.id&&j.shotId===shot.id&&['queued','running'].includes(j.status));
 if(old){requireThat(old.assetId===asset.id&&old.motion===motion,'Another still render is active');return old;}
 const j={id:uid(),episodeId:e.id,shotId:shot.id,type:'still_render',assetId:asset.id,referenceSha256:asset.sha256,packageSha256:pkg.sha256,motion,duration:shot.duration,status:'queued',attempts:0,createdAt:now(),nextAttemptAt:now()};s.jobs.push(j);event(s,'job.queued',{episodeId:e.id,jobId:j.id});return j;
}
export function validateStill(s,j){
 const e=find(s.episodes,j.episodeId),shot=find(e.shots,j.shotId),a=find(s.assets,j.assetId),pkg=approvedPackage(e),sealed=find(pkg.payload.shots,shot.id);
 requireThat(e.phase==='production'&&shot.versions.length===0&&pkg.sha256===j.packageSha256&&a.kind==='reference'&&a.episodeId===e.id&&a.sha256===j.referenceSha256&&sealed.referenceReceipts.some(r=>r.assetId===a.id&&r.sha256===a.sha256)&&j.duration===sealed.duration&&j.duration===shot.duration&&Number.isSafeInteger(j.duration)&&j.duration>=1&&j.duration<=60&&['static','gentle_zoom'].includes(j.motion),'Still render no longer current');return a;
}
