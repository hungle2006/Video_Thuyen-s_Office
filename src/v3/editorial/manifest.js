// Local owner-only editorial interchange. Source bytes are verified again;
// no render, no external upload and no implied exact recreation of final mix.
import {find,requireThat} from '../core.js';
import {verifyAsset,probe,probeDialogue} from '../media.js';
import {delivery} from '../planning/plan.js';
import {digest} from '../production.js';

export async function buildEditorialManifest(dir,state,episode) {
  delivery(state,episode);
  const job=find(state.jobs,episode.final.jobId),fps=30;
  await verifyAsset(dir,find(state.assets,episode.final.assetId));
  requireThat(job.type==='assemble'&&job.status==='succeeded'&&job.versions.length===episode.shots.length,'Approved assembly required');
  requireThat(job.result.qualityScan?.fullDecode===true || job.result.technicalPass===true,'Assembly technical evidence required');
  const shots=[];
  for(const [i,v] of job.versions.entries()){
    const shot=episode.shots[i],latest=shot.versions.at(-1);
    requireThat(v.shotId===shot.id&&v.versionId===latest?.id&&latest.status==='approved'&&v.assetId===latest.assetId&&v.duration===shot.duration,'Stale editorial version');
    const asset=find(state.assets,v.assetId);
    requireThat(asset.kind==='video'&&asset.episodeId===episode.id,'Invalid editorial media');
    const file=await verifyAsset(dir,asset),info=await probe(file);
    shots.push({shotId:shot.id,versionId:latest.id,assetId:asset.id,sha256:asset.sha256,bytes:asset.bytes,
      durationFrames:shot.duration*fps,sourceDurationMs:Math.round(info.duration*1000),
      requiresPadding:info.duration+0.001<shot.duration});
  }
  let dialogue=null;
  if(job.dialogueTrack){
    const t=job.dialogueTrack,asset=find(state.assets,t.assetId);
    requireThat(asset.kind==='dialogue'&&asset.episodeId===episode.id&&asset.sha256===t.sha256&&asset.bytes===t.bytes,'Stale dialogue receipt');
    const file=await verifyAsset(dir,asset),info=await probeDialogue(file);
    dialogue={assetId:asset.id,sha256:asset.sha256,bytes:asset.bytes,durationMs:Math.round(info.duration*1000),mode:t.mode};
  }
  const manifest={schemaVersion:1,kind:'office-editorial-cut',episodeId:episode.id,title:episode.title,fps,
    shots,durationFrames:shots.reduce((n,s)=>n+s.durationFrames,0),dialogue,
    master:{assetId:episode.final.assetId,sha256:job.result.sha256},finalMixRecreated:false,publicationAuthorized:false};
  return {...manifest,manifestSha256:digest(manifest)};
}
