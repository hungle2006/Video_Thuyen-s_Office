// Reference-first film planning. Local metadata only; actual media remains private.
import {requireThat,str,integer} from '../core.js';
import {digest,accessibleEpisode,accessibleAsset} from '../production.js';
import {verifyAsset} from '../media.js';

const pilot={
 title:'Chợ tí hon — Chiếc giỏ trống',
 synopsis:'Gạo bị nghi lấy trái cây khi đang tìm thuốc cho em. Một chiếc thùng đổ hé lộ sự thật; bóng dáng bí ẩn mở ra tập sau.',
 continuity:'Chợ mưa lúc chạng vạng, đèn lồng hổ phách, đá lát ướt. Gạo: ngỗng trắng, mỏ cam, khăn xanh và áo nâu vá. Táo Nhỏ: đầu táo đỏ có lá và cuống, áo kem, tạp dề xanh đậm.',
 shots:[
  {durationSeconds:4,cast:['Gạo','Táo Nhỏ'],action:'Táo Nhỏ chỉ vào giỏ trống; Gạo ôm túi giấy lùi lại.',camera:'Medium two-shot, very gentle push in.',emotion:'Oan ức và nghi ngờ',speaker:'Táo Nhỏ',dialogue:'Cậu đã lấy hết táo của tôi sao?'},
  {durationSeconds:6,cast:['Gạo'],action:'Gạo mở bàn tay, chỉ có hai đồng xu và tờ giấy xin thuốc.',camera:'Close-up from face to palm, rack focus.',emotion:'Lo lắng',speaker:'Gạo',dialogue:'Mình chỉ có hai đồng. Em mình đang bệnh.'},
  {durationSeconds:5,cast:['Gạo','Táo Nhỏ'],action:'Táo Nhỏ nhìn qua vai Gạo; nét nghi ngờ dịu đi.',camera:'Over-the-shoulder, hold reaction.',emotion:'Bối rối',speaker:'Táo Nhỏ',dialogue:'Khoan đã… bên kia có gì vậy?'},
  {durationSeconds:6,cast:['Gạo','Táo Nhỏ'],action:'Cùng cúi xuống, phát hiện những quả táo rơi từ thùng gỗ bị đổ.',camera:'Low-angle reveal, slow tracking along fallen apples.',emotion:'Bất ngờ',speaker:'Táo Nhỏ',dialogue:'Thì ra táo rơi ở đây!'},
  {durationSeconds:7,cast:['Gạo','Táo Nhỏ'],action:'Táo Nhỏ trao một gói thuốc nhỏ đã buộc dây; Gạo cúi đầu cảm ơn.',camera:'Medium close-up, warm lantern backlight.',emotion:'Hối lỗi và biết ơn',speaker:'Táo Nhỏ',dialogue:'Xin lỗi Gạo. Mang thuốc về cho em nhé.'},
  {durationSeconds:5,cast:['Gạo'],action:'Gạo quay đầu; một bóng mèo nhỏ đứng ở lối hẻm xa.',camera:'Tight close-up then focus on alley silhouette.',emotion:'Bất ngờ, tò mò',speaker:'Gạo',dialogue:'Ai đang đứng đó?'},
 ]};
export const hybridCatalog=()=>({mode:'reference_first',pilot:structuredClone(pilot),families:['animal','fruit','object'],format:'9:16',providers:['manual_external_import'],automaticGeneration:false,budgetUsdMicros:0});
const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
const sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
function checkRef(r){requireThat(keys(r,['assetId','sha256'])&&sha(r.sha256),'Invalid reference receipt');str(r.assetId,'assetId',80);}
function checkStory(st){
 requireThat(keys(st,['title','synopsis','continuity','shots']),'Invalid story');
 str(st.title,'title',200);str(st.synopsis,'synopsis',3000);str(st.continuity,'continuity',4000);
 requireThat(Array.isArray(st.shots)&&st.shots.length>=3&&st.shots.length<=8,'Expected 3–8 shots');
 let total=0;
 for(const x of st.shots){
  requireThat(keys(x,['durationSeconds','cast','action','camera','emotion','speaker','dialogue']),'Invalid shot');
  total+=integer(x.durationSeconds,'durationSeconds',3,10);
  requireThat(Array.isArray(x.cast)&&x.cast.length>=1&&x.cast.length<=4&&new Set(x.cast).size===x.cast.length,'Invalid cast');
  for(const name of x.cast)str(name,'cast',120);
  str(x.action,'action',1200);str(x.camera,'camera',500);str(x.emotion,'emotion',300);str(x.dialogue,'dialogue',300);
  requireThat(x.cast.includes(x.speaker),'Speaker must be present in shot');
 }
 requireThat(total>=15&&total<=60,'Film must be 15–60 seconds');
}
export function hybridClarify(b={}){
 requireThat(keys(b,['story','identityReferences','shotReferences']),'Invalid hybrid brief');
 const story=b.story??pilot;checkStory(story);
 const missing=[];
 if(b.identityReferences!==undefined)requireThat(Array.isArray(b.identityReferences),'Invalid identity references');
 if(!b.identityReferences?.length)missing.push({field:'identityReferences',question:'Upload 1–6 original character/scene reference JPEGs to the project.'});
 else {requireThat(Array.isArray(b.identityReferences)&&b.identityReferences.length<=6,'Invalid identity references');b.identityReferences.forEach(checkRef);}
 if(b.shotReferences!==undefined)requireThat(Array.isArray(b.shotReferences),'Invalid shot references');
 if(!b.shotReferences?.length)missing.push({field:'shotReferences',question:'Upload one distinct start image per shot, optional end image.'});
 else {
  requireThat(Array.isArray(b.shotReferences)&&b.shotReferences.length===story.shots.length,'Reference count must match shots');
  const starts=new Set();
  for(const [i,r] of b.shotReferences.entries()){
   requireThat(keys(r,['shot','start','end'])&&r.shot===i+1,'Shot references must be ordered');
   checkRef(r.start);requireThat(!starts.has(r.start.assetId),'Duplicate shot start image');starts.add(r.start.assetId);
   if(r.end!==undefined){checkRef(r.end);requireThat(r.end.assetId!==r.start.assetId,'End image must differ from start image');}
  }
 }
 return {ready:missing.length===0,missing,story:structuredClone(story),approved:false};
}
export async function hybridPlan({dir,state,project,scope,brief}){
 const c=hybridClarify(brief);if(!c.ready)return c;
 const receipts=new Map();
 async function verify(r){
  const a=accessibleAsset(state,scope,r.assetId),e=accessibleEpisode(state,scope,a.episodeId);
  requireThat(e.projectId===project.id&&a.kind==='reference'&&a.sha256===r.sha256,'Reference must match exact project image receipt');
  if(!receipts.has(a.id)) {await verifyAsset(dir,a);receipts.set(a.id,{assetId:a.id,sha256:a.sha256,bytes:a.bytes});}
  return receipts.get(a.id);
 }
 const identities=[];for(const ref of brief.identityReferences)identities.push(await verify(ref));
 let offset=0;const shots=[];
 for(const [i,s] of c.story.shots.entries()){
  const r=brief.shotReferences[i],start=await verify(r.start),end=r.end?await verify(r.end):null;
  const startMs=offset;offset+=s.durationSeconds*1000;
  const prompt=[c.story.continuity,'Original cinematic photoreal stylized characters, natural anatomy and expression, vertical 9:16.',s.action,s.camera,'Emotion: '+s.emotion,'Preserve appearance, clothing, scene lighting and proportions; no captions in generated frames.'].join(' ');
  shots.push({...s,shot:i+1,startMs,endMs:offset,prompt,start,end,dialogueStatus:'authored_text_only',qa:['Identity and costume continuity','Natural hands, eyes, mouth and locomotion','No morphing or temporal flicker','Verify mouth synchronization separately','Check actual decoded video and owner review']});
 }
 const payload={schemaVersion:1,mode:'reference_first',projectId:project.id,title:c.story.title,synopsis:c.story.synopsis,continuity:c.story.continuity,identityReferences:identities,shots,format:'9:16',durationSeconds:offset/1000,sourcePolicy:'original-or-rights-cleared; owner review required',provider:'manual_external_import',budgetUsdMicros:0,automaticGeneration:false};
 return {payload,sha256:digest(payload),ready:true,approved:false,executionAuthorized:false,videoGenerated:false,lipSyncEnabled:false,
  seriesPlan:{title:payload.title,synopsis:payload.synopsis,script:shots.map(s=>s.speaker+': '+s.dialogue).join('\n'),shots:shots.map(s=>({duration:s.durationSeconds,prompt:s.prompt+' Reference SHA: '+s.start.sha256+(s.end?' End SHA: '+s.end.sha256:''),acceptance:s.qa.join('; ')})),endingIntent:shots.at(-1).action}};
}
export const isHybridAction=x=>['hybrid_catalog','hybrid_clarify','hybrid_plan'].includes(x);
export async function hybridAction({dir,state,scope,project,args}){
 requireThat(isHybridAction(args.action)&&keys(args,['projectId','action','hybridBrief']),'Invalid hybrid action');
 if(args.action==='hybrid_catalog')return hybridCatalog();
 if(args.action==='hybrid_clarify')return hybridClarify(args.hybridBrief);
 return hybridPlan({dir,state,project,scope,brief:args.hybridBrief??{}});
}
