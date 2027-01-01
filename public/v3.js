import {createStudioActions} from './studio-actions.js';
const $=id=>document.getElementById(id);
let state,token='',pipelines=[];
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
async function api(path,method='GET',data){
 const headers={authorization:'Bearer '+token};
 if(data!==undefined)headers['content-type']=data instanceof File?(data.type||(/\.wav$/i.test(data.name)?'audio/wav':'application/octet-stream')):'application/json';
 const r=await fetch(path,{method,headers,body:data instanceof File?data:data===undefined?undefined:JSON.stringify(data)});
 if(!r.ok)throw Error((await r.json()).error||'Request failed');return r.json();
}
async function run(fn){try{if(await fn()===false){$('notice').textContent='Đã hủy.';return;}await refresh();$('notice').textContent='Đã cập nhật.';}catch(e){$('notice').textContent=e.message;}}
function button(txt,fn){const b=el('button',txt,'secondary');b.type='button';b.onclick=async()=>{b.disabled=true;try{await run(fn);}finally{b.disabled=false;}};return b;}
const op=(name,args)=>api('/api/v3/owner/'+name,'POST',args);
async function reviewSpec(args){
 const preview=await op('preview_spec',args),dialog=el('dialog'),heading=el('h2','Duyệt chính xác gói sản xuất'),content=el('pre',JSON.stringify(preview.payload,null,2)),receipt=el('p','SHA-256: '+preview.sha256,'muted'),yes=el('button','Duyệt gói này','primary'),no=el('button','Hủy','secondary');
 content.className='spec-review';dialog.append(heading,receipt,content,yes,no);document.body.append(dialog);
 const accepted=await new Promise(resolve=>{yes.onclick=()=>{dialog.close();resolve(true);};no.onclick=()=>{dialog.close();resolve(false);};dialog.addEventListener('cancel',()=>resolve(false),{once:true});dialog.showModal();});
 dialog.remove();if(!accepted)return false;await op(preview.mode,{...args,confirmed:true,expectedSha256:preview.sha256});
}
function upload(parent,title,accept,url){const f=el('input');f.type='file';f.accept=accept;parent.append(el('label',title),f,button('Upload',()=>{if(!f.files[0])throw Error('Chọn tệp');return api(url,'PUT',f.files[0]);}));}
function download(id,ext='mp4'){return button('Tải '+ext,async()=>{const r=await fetch('/api/v3/asset/'+id,{headers:{authorization:'Bearer '+token}});if(!r.ok)throw Error('Download failed');const url=URL.createObjectURL(await r.blob());const a=el('a');a.href=url;a.download=id+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);});}
function saveText(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function renderPlan(card,e){
 const d=el('details');d.open=!!e.productionPlan;d.append(el('summary','Kế hoạch sản xuất · Studio'));card.append(d);
 const p=e.productionPlan;
 if(e.phase==='draft'){
  const select=el('select');for(const profile of pipelines){const o=el('option',profile.label+' — '+profile.focus);o.value=profile.id;select.append(o);}select.value=p?.pipelineId??'story-short';
  const objective=el('textarea'),audience=el('input'),style=el('input'),language=el('input'),captions=el('div'),rows=[];objective.value=p?.objective??'';audience.value=p?.audience??'';style.value=p?.style??'';language.value=p?.language??'vi';
  function addCue(cue={startMs:0,endMs:1000,text:''}){const row=el('div',undefined,'row'),start=el('input'),end=el('input'),text=el('input'),remove=el('button','Xóa','secondary');start.type=end.type='number';start.min=end.min='0';start.step=end.step='0.001';start.value=cue.startMs/1000;end.value=cue.endMs/1000;text.value=cue.text;text.maxLength=180;const rec={start,end,text};rows.push(rec);remove.type='button';remove.onclick=()=>{rows.splice(rows.indexOf(rec),1);row.remove();};row.append(el('label','Bắt đầu (giây)'),start,el('label','Kết thúc (giây)'),end,el('label','Nội dung phụ đề'),text,remove);captions.append(row);}
  for(const cue of p?.captions??[])addCue(cue);const add=el('button','+ Thêm dòng phụ đề','secondary');add.type='button';add.onclick=()=>addCue({startMs:rows.length?Math.round(Number(rows.at(-1).end.value)*1000):0,endMs:rows.length?Math.round(Number(rows.at(-1).end.value)*1000)+1000:1000,text:''});
  d.append(el('label','Loại video'),select,el('label','Mục tiêu'),objective,el('label','Khán giả'),audience,el('label','Phong cách'),style,el('label','Ngôn ngữ phụ đề'),language,el('h3','Phụ đề tùy chọn'),captions,add,button('Lưu kế hoạch',()=>op('set_production_plan',{episodeId:e.id,expectedRevision:p?.revision??0,pipelineId:select.value,objective:objective.value,audience:audience.value,style:style.value,language:language.value,captions:rows.map(r=>({startMs:Math.round(Number(r.start.value)*1000),endMs:Math.round(Number(r.end.value)*1000),text:r.text.value}))})));
 }
 if(p){d.append(el('p',`${p.durationMs/1000}s · ${p.aspectRatio} · ${p.language} · v${p.revision}`),el('p',p.stages.join(' → '),'muted'));for(const t of p.timeline)d.append(el('p',`${t.startMs/1000}–${t.endMs/1000}s · ${e.shots.find(s=>s.id===t.shotId)?.prompt??''}`));d.append(el('p','Không tự gọi model trả phí hoặc tự đăng video.','muted'));}
}
function renderSource(box,e,shot,v){
 if(!e.productionPlan||!v)return;
 if(v.source){box.append(el('p','Nguồn đã xác nhận: '+v.source.kind+' · '+v.source.license,'muted'));return;}
 const kind=el('select');for(const [value,label] of [['owner_recorded','Tự quay'],['owner_uploaded','Tệp do chủ sở hữu cung cấp'],['licensed_stock','Stock có giấy phép'],['public_domain','Public domain'],['generated_original','AI tạo nguyên gốc']]){const o=el('option',label);o.value=value;kind.append(o);}
 const license=el('input'),url=el('input'),credit=el('input');license.placeholder='Căn cứ quyền sử dụng / giấy phép';url.placeholder='URL HTTPS nguồn (bắt buộc với stock/archive)';credit.placeholder='Ghi công nếu cần';box.append(el('label','Xuất xứ video'),kind,license,url,credit,button('Xác nhận quyền cho phiên bản',()=>{if(!confirm('Tôi đã kiểm tra quyền sử dụng của video này.'))return false;return op('record_source',{episodeId:e.id,shotId:shot.id,versionId:v.id,kind:kind.value,license:license.value,sourceUrl:url.value,credit:credit.value,confirmed:true});}));
}
const studio=createStudioActions({el,button,op,upload,download,saveText,stateOf:()=>state});
function render(){
 const parent=$('episodes');parent.replaceChildren();studio.createEpisode(parent);
 for(const project of state.projects??[]){
  const lib=el('section',undefined,'card');lib.append(el('h2',project.title),el('p','Project ID: '+project.id,'muted'),el('h3','Thư viện nhân vật'));
  for(const c of project.characters??[]){const v=c.versions.at(-1);if(v)lib.append(el('p',c.name+' · v'+v.version),el('p',v.appearance,'muted'));}
  if(!project.characters?.length)lib.append(el('p','Chưa có hồ sơ nhân vật.','muted'));
  studio.character(lib,project);parent.append(lib);
 }
 if(!state.episodes.length){parent.append(el('p','Chưa có tập. Tạo tập nháp bằng biểu mẫu ở trên.','muted'));return;}
 for(const e of state.episodes){
  const card=el('section',undefined,'card');parent.append(card);card.append(el('h2',e.title),el('p',e.series+' · '+e.phase),el('p','Credit đã ghi: '+e.ledger.reduce((n,x)=>n+x.credits,0)+' / '+e.budget),el('p','USD đã ghi: '+(e.ledger.reduce((n,x)=>n+x.usdMicros,0)/1e6)+' / '+(e.budgetUsdMicros/1e6)));
  renderPlan(card,e);
  studio.packageAndAssembly(card,e);
  if(e.approvedPackage)card.append(el('p','Gói đã duyệt: '+e.approvedPackage.sha256,'muted'));
  const history=el('details');history.append(el('summary','Bộ nhớ ('+e.memory.length+')'));for(const m of e.memory.slice(-20))history.append(el('p',m.kind+' · '+m.note));card.append(history);
  const refs=state.assets.filter(x=>x.episodeId===e.id&&x.kind==='reference'),selectors=[];
  if(e.phase==='draft'){upload(card,'Tải ảnh JPEG tham chiếu','image/jpeg','/api/v3/reference/'+e.id);for(const ref of refs)card.append(el('p',ref.id,'muted'),download(ref.id,'jpg'));}
  for(const shot of e.shots){
   const box=el('article',undefined,'row');card.append(box);const v=shot.versions.at(-1);
   box.append(el('h3','Cảnh '+shot.number+' · '+shot.duration+'s'),el('p',shot.prompt),el('p','Tiêu chuẩn: '+shot.acceptance,'muted'));
   if(e.phase==='draft'){const select=el('select');select.multiple=true;for(const ref of refs){const option=el('option',ref.id);option.value=ref.id;select.append(option);}box.append(el('label','Chọn 1–3 ảnh đã duyệt'),select);selectors.push({shotId:shot.id,select});}
   if(e.phase==='production'){
    box.append(el('p',v?'Phiên bản '+v.number+' · '+v.status:'Chưa upload'));
    if(!v&&e.approvedPackage){for(const id of shot.references??[])box.append(button('Tạo clip chuyển động từ ảnh '+id.slice(0,8),()=>{if(!confirm('Dựng clip cục bộ từ ảnh đã duyệt? Không phát sinh phí.'))return false;return op('render_still',{episodeId:e.id,shotId:shot.id,assetId:id,motion:'gentle_zoom',confirmed:true});}));}
    upload(box,'Video MP4','video/mp4','/api/v3/upload/'+e.id+'/'+shot.id);
    if(v){box.append(download(v.assetId));renderSource(box,e,shot,v);studio.shotQa(box,e,shot,v);if(shot.versions.length>1){const versions=el('details');versions.append(el('summary','Lịch sử phiên bản'));for(const old of shot.versions.slice(0,-1))versions.append(el('p','v'+old.number+' · '+old.status),download(old.assetId));box.append(versions);}if(v.review)box.append(el('p','QA: '+v.review.score+'/100 — '+v.review.notes));if(v.status==='reviewed')box.append(button('Duyệt phiên bản này',()=>op('approve_shot',{episodeId:e.id,shotId:shot.id,versionId:v.id,confirmed:true})));}
   }
  }
  if(e.phase==='draft')card.append(button('Duyệt spec và ảnh',()=>reviewSpec({episodeId:e.id,references:selectors.map(x=>({shotId:x.shotId,assetIds:[...x.select.selectedOptions].map(o=>o.value)}))})));
  if(e.phase==='production'){
   if(!e.approvedPackage)card.append(button('Duyệt lại spec cũ để khóa gói',()=>reviewSpec({episodeId:e.id})));
   const credits=el('input'),usd=el('input'),note=el('input');credits.type='number';credits.min='0';credits.value='0';usd.type='number';usd.min='0';usd.value='0';note.placeholder='Mã giao dịch duy nhất / ghi chú';
   card.append(el('label','Ghi chi phí thực tế: credit, USD micros, mã giao dịch'),credits,usd,note,button('Ghi chi phí',()=>op('record_cost',{episodeId:e.id,key:note.value,note:note.value,credits:Number(credits.value),usdMicros:Number(usd.value)})));
   for(const j of state.jobs.filter(x=>x.episodeId===e.id)){card.append(el('p',j.type+' · '+j.status+(j.error?' — '+j.error:''),'muted'));if(j.type!=='still_render'&&['dead','dead_letter'].includes(j.status)&&((j.manualRetries??0)<3))card.append(button('Chạy lại job lỗi',()=>{if(!confirm('Chạy lại job này? Chỉ xử lý máy cục bộ, không gọi AI trả phí.'))return false;return op('retry_job',{jobId:j.id,confirmed:true});}));if(j.type==='assemble'&&j.status==='succeeded'){
    card.append(download(j.result.assetId));
    if(JSON.stringify(j.dialogueTrack??null)===JSON.stringify(e.dialogueTrack??null)&&e.shots.every((x,i)=>x.versions.at(-1)?.id===j.versions?.[i]?.versionId&&x.versions.at(-1)?.status==='approved'))card.append(button('Duyệt final',()=>{if(!confirm('Xác nhận đã xem bản phim, kiểm quyền sử dụng và nhãn AI?'))return false;return op('approve_final',{episodeId:e.id,jobId:j.id,confirmed:true,rights:true,aiLabel:true});}));
   }}
  }
  if(e.final){card.append(button('Tải timeline hậu kỳ (OTIO handoff)',async()=>{const r=await api('/api/v3/editorial/'+e.id);saveText('editorial-'+e.id+'.json',JSON.stringify(r,null,2),'application/json');}),download(e.final.assetId),button('Tải hồ sơ bàn giao',async()=>{const r=await api('/api/v3/delivery/'+e.id);saveText('delivery-'+e.id+'.json',JSON.stringify(r,null,2),'application/json');}));if(e.productionPlan?.captions.length)card.append(button('Tải phụ đề SRT',async()=>{const r=await api('/api/v3/delivery/'+e.id);saveText('captions-'+e.id+'.srt',r.subtitlesSrt,'text/plain;charset=utf-8');}));}
 }
}
async function refresh(){[state,{pipelines}]=await Promise.all([api('/api/v3/state'),api('/api/v3/pipelines')]);render();}
$('connect').onclick=()=>{if($('token').value)token=$('token').value;$('token').value='';run(async()=>{});};
