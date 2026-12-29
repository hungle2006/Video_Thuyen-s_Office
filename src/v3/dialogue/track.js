// Continuous owner-supplied dialogue. Metadata is versioned independently of
// an approved image/script package; assembly pins the exact audio revision.
import {event,find,integer,requireThat,now} from '../core.js';

export function setDialogueTrack(state,args) {
  requireThat(Object.keys(args).every(k=>['episodeId','assetId','mode','expectedRevision','rights','confirmed'].includes(k)), 'Unknown dialogue field');
  const episode=find(state.episodes,args.episodeId);
  requireThat(episode.phase==='production' && episode.approvedPackage, 'Approved production required');
  requireThat(args.confirmed===true && args.rights===true, 'Owner review and audio rights required');
  const revision=integer(args.expectedRevision,'expectedRevision',0,1000000);
  requireThat(revision===(episode.dialogueRevision??0), 'Dialogue revision changed');
  requireThat(['replace','mix','none'].includes(args.mode), 'Unknown dialogue mode');
  if(args.mode==='none') {
    requireThat(args.assetId===null, 'Clear requires null assetId');
    episode.dialogueTrack=null;
  } else {
    const asset=find(state.assets,args.assetId);
    const targetSeconds=episode.shots.reduce((n,s)=>n+s.duration,0);
    requireThat(asset.kind==='dialogue' && asset.episodeId===episode.id && /^[a-f0-9]{64}$/.test(asset.sha256), 'Episode dialogue asset required');
    requireThat(Number.isFinite(asset.info?.duration) && asset.info.duration>0 && asset.info.duration<=targetSeconds, 'Dialogue exceeds episode duration; re-record or extend the draft before approval');
    requireThat(asset.info.audioEvidence?.state!=='near_silent' && asset.info.audioEvidence?.state!=='unavailable','Dialogue audio is silent or unmeasurable');
    episode.dialogueTrack={assetId:asset.id,sha256:asset.sha256,bytes:asset.bytes,duration:asset.info.duration,mode:args.mode,revision:revision+1,rightsAttested:true,at:now()};
  }
  episode.dialogueRevision=revision+1;
  event(state,'dialogue.revised',{episodeId:episode.id,revision:episode.dialogueRevision});
  return {revision:episode.dialogueRevision,track:episode.dialogueTrack};
}
