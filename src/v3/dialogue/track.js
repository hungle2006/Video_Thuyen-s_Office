// Continuous owner-supplied dialogue. Metadata is versioned independently of
// an approved image/script package; assembly pins the exact audio revision.
import {event,find,integer,requireThat,now} from '../core.js';
import {approvedPackage, digest} from '../production.js';
import {buildTimedDialogueManifest, timedDialogueSrt} from './timed-manifest.js';

const sealedDurationMs=episode=>{
  const shots=approvedPackage(episode).payload.shots;
  requireThat(shots.length===episode.shots.length&&shots.every((s,i)=>s.id===episode.shots[i].id&&s.duration===episode.shots[i].duration),'Approved dialogue timeline changed');
  return shots.reduce((n,s)=>n+s.duration*1000,0);
};

// A stored manifest must still bind the exact track and approved cut.
export function verifyTimedDialogueTrack(episode,track) {
  if(!track.timedManifest)return;
  const {payload,sha256}=track.timedManifest;
  requireThat(payload?.wav&&digest(payload)===sha256&&payload.episodeId===episode.id&&
    payload.wav.assetId===track.assetId&&payload.wav.bytes===track.bytes&&payload.wav.sha256===track.sha256&&
    payload.wav.durationMs===Math.floor(track.duration*1000+1e-7)&&payload.episodeDurationMs===sealedDurationMs(episode)&&
    payload.quality?.lipSyncVerified===false,'Timed dialogue manifest binding changed');
}

export function exportTimedDialogueSrt(state,args) {
  requireThat(Object.keys(args).every(k=>['episodeId','expectedRevision','locale'].includes(k)), 'Unknown timed subtitle export field');
  const episode=find(state.episodes,args.episodeId), track=episode.dialogueTrack;
  requireThat(['production','final'].includes(episode.phase)&&track?.timedManifest,'Timed dialogue manifest required');
  requireThat(integer(args.expectedRevision,'expectedRevision',1,1000001)===track.revision&&track.revision===episode.dialogueRevision,'Dialogue revision changed');
  verifyTimedDialogueTrack(episode,track);
  return {episodeId:episode.id,revision:track.revision,wavSha256:track.sha256,manifestSha256:track.timedManifest.sha256,locale:args.locale,subtitlesSrt:timedDialogueSrt(track.timedManifest,args.locale),lipSyncVerified:false,publicationAuthorized:false};
}

export function setDialogueTrack(state,args) {
  requireThat(Object.keys(args).every(k=>['episodeId','assetId','mode','expectedRevision','rights','confirmed','timedManifest'].includes(k)), 'Unknown dialogue field');
  const episode=find(state.episodes,args.episodeId);
  requireThat(episode.phase==='production' && episode.approvedPackage, 'Approved production required');
  requireThat(args.confirmed===true && args.rights===true, 'Owner review and audio rights required');
  const revision=integer(args.expectedRevision,'expectedRevision',0,1000000);
  requireThat(revision===(episode.dialogueRevision??0), 'Dialogue revision changed');
  requireThat(['replace','mix','none'].includes(args.mode), 'Unknown dialogue mode');
  if(args.mode==='none') {
    requireThat(args.assetId===null&&args.timedManifest===undefined, 'Clear requires null assetId and no timed manifest');
    episode.dialogueTrack=null;
  } else {
    const asset=find(state.assets,args.assetId);
    const targetSeconds=episode.shots.reduce((n,s)=>n+s.duration,0);
    requireThat(asset.kind==='dialogue' && asset.episodeId===episode.id && /^[a-f0-9]{64}$/.test(asset.sha256), 'Episode dialogue asset required');
    requireThat(Number.isFinite(asset.info?.duration) && asset.info.duration>0 && asset.info.duration<=targetSeconds, 'Dialogue exceeds episode duration; re-record or extend the draft before approval');
    requireThat(asset.info.audioEvidence?.state!=='near_silent' && asset.info.audioEvidence?.state!=='unavailable','Dialogue audio is silent or unmeasurable');
    let timedManifest;
    if(args.timedManifest!==undefined){
      // Reports cannot enter through this owner action: measured claims fail
      // until a real, separately verified report receipt import exists.
      timedManifest=buildTimedDialogueManifest(args.timedManifest,{wavAsset:asset,episodeDurationMs:sealedDurationMs(episode)});
      requireThat(Buffer.byteLength(JSON.stringify(timedManifest))<=256*1024,'Timed dialogue manifest exceeds 256 KiB');
    }
    episode.dialogueTrack={assetId:asset.id,sha256:asset.sha256,bytes:asset.bytes,duration:asset.info.duration,mode:args.mode,revision:revision+1,rightsAttested:true,at:now(),...(timedManifest?{timedManifest}: {})};
  }
  episode.dialogueRevision=revision+1;
  event(state,'dialogue.revised',{episodeId:episode.id,revision:episode.dialogueRevision});
  return {revision:episode.dialogueRevision,track:episode.dialogueTrack};
}
