// Project-scoped planning with explicit clarification, revision and approval.
import {find,integer,str,requireThat,uid,now,event} from '../core.js';
import {digest} from '../production.js';
import {isSeriesAction,seriesOperation} from '../series/continuity.js';
import {providers,localCapabilities} from './registry.js';
const own=(v,k)=>Object.hasOwn(v,k);
const fields=(v,allowed)=>{requireThat(v&&typeof v==='object'&&!Array.isArray(v),'Object expected');requireThat(Object.keys(v).every(k=>allowed.includes(k)),'Unexpected factory field');};
const channels=['tiktok','youtube_shorts','instagram_reels','podcast','linkedin','x'];
const kinds=['short_video','podcast','social_draft'];
const questions={topic:'Chủ đề hoặc sản phẩm cụ thể?',goal:'Mục tiêu chính: giáo dục, giải trí hay bán hàng?',audience:'Khán giả mục tiêu là ai?',deliverables:'Cần video ngắn, podcast hay bản nháp bài đăng?',channel:'Kênh nào sẽ nhận nội dung?',tone:'Phong cách và giọng điệu?',sourcePolicy:'Nội dung hư cấu hay cần kiểm chứng nguồn?'};
const briefFields=[...Object.keys(questions),'language','durationSeconds'];
export function normalizeBrief(input={},previous={}){
 fields(input,briefFields);const b={...previous};
 for(const k of ['topic','goal','audience','tone'])if(own(input,k))b[k]=str(input[k],k,k==='topic'?500:800);
 if(own(input,'deliverables')){const d=input.deliverables;requireThat(Array.isArray(d)&&d.length>=1&&d.length<=3&&new Set(d).size===d.length&&d.every(x=>kinds.includes(x)),'Invalid deliverables');b.deliverables=[...d];}
 if(own(input,'channel')){requireThat(channels.includes(input.channel),'Unsupported channel');b.channel=input.channel;}
 if(own(input,'sourcePolicy')){requireThat(['fiction','evidence_required'].includes(input.sourcePolicy),'Source policy must be explicit');b.sourcePolicy=input.sourcePolicy;}
 if(own(input,'language'))requireThat(typeof input.language==='string'&&/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(input.language),'Invalid locale');
 b.language=input.language??b.language??'vi-VN';
 if(own(input,'durationSeconds'))b.durationSeconds=integer(input.durationSeconds,'durationSeconds',5,600);
 if(b.deliverables?.includes('short_video')){b.durationSeconds??=30;requireThat(b.durationSeconds<=180,'Short video max 180s');}
 return b;
}
export function clarify(c){const b=c.brief;const missing=Object.entries(questions).filter(([k])=>!own(b,k)).map(([field,question])=>({field,question}));if(b.sourcePolicy==='evidence_required'&&c.evidence.length===0)missing.push({field:'evidence',question:'Cung cấp ít nhất một nguồn có căn cứ cho nội dung thực tế.'});return missing;}
export function workflow(c){const d=c.brief.deliverables??[];const jobs=[{id:'research',agent:'researcher',dependsOn:[],outputs:['source_evidence','research_brief']},{id:'script',agent:'scriptwriter',dependsOn:['research'],outputs:['original_script']}];
 if(d.includes('short_video'))jobs.push({id:'storyboard',agent:'storyboard',dependsOn:['script'],outputs:['shot_plan','caption_cues']},{id:'visual',agent:'video',dependsOn:['storyboard'],outputs:['reviewed_visual_assets']},{id:'voice',agent:'sound',dependsOn:['script'],outputs:['reviewed_narration_optional']},{id:'render',agent:'editor',dependsOn:['visual','voice'],outputs:['mp4','srt']});
 if(d.includes('podcast'))jobs.push({id:'dialogue',agent:'scriptwriter',dependsOn:['research'],outputs:['two_speaker_script']},{id:'podcast_audio',agent:'sound',dependsOn:['dialogue'],outputs:['reviewed_audio']});
 if(d.includes('social_draft'))jobs.push({id:'copy',agent:'growth',dependsOn:['script'],outputs:['platform_draft']});
 jobs.push({id:'qa',agent:'qa',dependsOn:jobs.filter(x=>['render','podcast_audio','copy'].includes(x.id)).map(x=>x.id),outputs:['quality_and_rights_report']},{id:'delivery',agent:'ceo',dependsOn:['qa'],outputs:['owner_reviewed_handoff']});return jobs.map(x=>({...x,state:'planned',externalExecution:false}));}
const report=c=>({schemaVersion:1,campaignId:c.id,projectId:c.projectId,revision:c.revision,brief:structuredClone(c.brief),evidence:structuredClone(c.evidence),workflow:workflow(c),constraints:{budgetUsdMicros:0,automaticPublication:false,externalModelCalls:false,networkFetch:false,aspectRatio:'9:16'}});
export function describe(c){const payload=report(c),missing=clarify(c);return {...payload,sha256:digest(payload),questions:missing,status:c.approved?'approved':missing.length?'needs_clarification':'ready_for_owner_review',approved:c.approved??null};}
function get(s,projectId,id){const c=find(s.factoryCampaigns??[],id);requireThat(c.projectId===projectId,'Not found');return c;}
function editable(c,a){requireThat(!c.approved,'Campaign already approved');requireThat(integer(a.expectedRevision,'expectedRevision',1,1e6)===c.revision,'Campaign revision changed');}
function evidence(input){fields(input,['url','claim','note','observedAt','views','baselineViews']);let url;try{url=new URL(input.url);}catch{}requireThat(url?.protocol==='https:'&&!url.username&&!url.password,'Public HTTPS evidence URL required');requireThat(url.href.length<=1800,'Evidence URL too long');const at=Date.parse(input.observedAt);requireThat(typeof input.observedAt==='string'&&Number.isFinite(at)&&at<=Date.now()+60000,'Evidence observation timestamp invalid');const out={url:url.href,claim:str(input.claim,'claim',1000),note:str(input.note,'note',1500),observedAt:new Date(at).toISOString(),verification:'submitted_not_independently_verified'};
 if(own(input,'views'))out.views=integer(input.views,'views',0,1e12);if(own(input,'baselineViews')){out.baselineViews=integer(input.baselineViews,'baselineViews',1,1e12);requireThat(own(out,'views'),'Views required for relative performance');out.relativeViews=Math.round(out.views/out.baselineViews*100)/100;}return out;}
export function factoryOperation(s,project,a){
 const action=a.action;if(isSeriesAction(action))return seriesOperation(s,project,a);const allowed={catalog:['action','projectId'],list:['action','projectId'],get:['action','projectId','campaignId'],create:['action','projectId','brief','requestId'],clarify:['action','projectId','campaignId','expectedRevision','brief','requestId'],add_evidence:['action','projectId','campaignId','expectedRevision','evidence','requestId']};requireThat(own(allowed,action),'Unknown factory operation');fields(a,allowed[action]);requireThat(project.id===a.projectId,'Not found');
 if(action==='catalog')return {providers,localCapabilities};
 if(action==='list')return (s.factoryCampaigns??[]).filter(c=>c.projectId===project.id).slice(-100).map(c=>({id:c.id,revision:c.revision,topic:c.brief.topic??'',status:describe(c).status}));
 if(action==='get')return describe(get(s,project.id,a.campaignId));
 s.factoryCampaigns??=[];
 if(action==='create'){requireThat(s.factoryCampaigns.filter(x=>x.projectId===project.id).length<100,'Campaign limit');const c={id:uid(),projectId:project.id,revision:1,brief:normalizeBrief(a.brief),evidence:[],createdAt:now()};s.factoryCampaigns.push(c);event(s,'factory.campaign_created',{projectId:project.id,campaignId:c.id});return describe(c);}
 const c=get(s,project.id,a.campaignId);editable(c,a);
 if(action==='clarify'){requireThat(a.brief&&Object.keys(a.brief).length>0,'Clarification values required');c.brief=normalizeBrief(a.brief,c.brief);}
 if(action==='add_evidence'){requireThat(c.evidence.length<40,'Evidence limit');const item=evidence(a.evidence);requireThat(!c.evidence.some(x=>x.url===item.url&&x.claim===item.claim),'Duplicate evidence');c.evidence.push(item);}
 c.revision++;event(s,'factory.campaign_updated',{projectId:project.id,campaignId:c.id,revision:c.revision});return describe(c);
}
export function approveFactory(s,a){fields(a,['projectId','campaignId','expectedSha256','confirmed']);const c=get(s,a.projectId,a.campaignId),r=describe(c);requireThat(!c.approved&&r.questions.length===0&&a.confirmed===true&&a.expectedSha256===r.sha256,'Clarification or exact owner review missing');c.approved={sha256:r.sha256,at:now()};event(s,'factory.campaign_approved',{projectId:c.projectId,campaignId:c.id});return describe(c);}
export function approvedFactory(s,projectId,id){const c=get(s,projectId,id),r=describe(c);requireThat(c.approved?.sha256===r.sha256,'Approved factory campaign required');requireThat(c.brief.deliverables.includes('short_video'),'Campaign does not include short video');return {campaignId:c.id,revision:c.revision,sha256:r.sha256,durationSeconds:c.brief.durationSeconds};}
