import {STORAGE_KEY,STAGES,TITLES,REFS,ROLE_LIST,uid,freshProject,initialState,loadState,saveState,selected,nextStage,invalidate,completeStage,makePackage,scenePrompt} from './studio-model.js';
import {esc,button,navMarkup,renderView,projectDialog,characterDialog,confirmDialog} from './studio-views.js';

import {TASKS,defaultTask,validRoute,taskHash,resolveStudioLocation,taskLabel} from './studio-tasks.js';

const $=id=>document.getElementById(id);
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&location.pathname==='/studio';
// A denied storage getter must not stop the public studio from opening.
let storage, persistentStorage = true;
try {
 storage=window.localStorage;
 storage.getItem(STORAGE_KEY);
} catch {
 persistentStorage=false;
 const memory=new Map();
 storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
}
let state=loadState(storage), route='overview', task='', activeHash='#start', hasRendered=false, sceneId='', dirty=false, toastTimer, token='', requestGeneration=0;
const backend={data:null,status:'Chưa xác thực.'};
const clips=new Map();
let modalOpener=null;
const current=()=>selected(state);
const scene=()=>current().scenes.find(x=>x.id===sceneId)??current().scenes[0];
const clipKey=(p,s)=>p.id+'::'+s.id;
const showToast=message=>{clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3800);};
function save(next){saveState(storage,next);state=next;}
function mutate(fn,message){const next=structuredClone(state);fn(selected(next),next);save(next);if(message)showToast(message);}
function error(message,form){const out=form?.querySelector('[data-error]');if(out)out.textContent=message;else showToast(message);}
function mayLeave(){return !dirty||confirm('Bỏ thay đổi chưa lưu?');}
function go(id,targetTask=defaultTask(id)){
 if(!validRoute(id))return;
 const hash=taskHash(id,targetTask);
 if(location.hash===hash){if(mayLeave()){dirty=false;render(true);}return;}
 location.hash=hash;
}
function scrollToWorkspace(atStart=false,smooth=false){
 const target=atStart?$('start'):$('overview');
 const focus=atStart?$('start'):$('main');
 focus.focus({preventScroll:true});
 target.scrollIntoView({block:'start',behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
}
function render(focus=false){
 const p=current(),s=scene();
 if(s)sceneId=s.id;
 $('navigation').innerHTML=navMarkup(route);
 $('mobile-navigation').innerHTML=navMarkup(route);
 $('crumb').textContent=TITLES[route]+(task?' / '+taskLabel(route,task):'');
 $('mode-label').textContent=local?'Studio local':'Studio V5.5';
 $('mode-detail').textContent=!persistentStorage?'Chỉ lưu phiên này · bộ nhớ bị chặn':local?'Bản nháp tách riêng':'Bản nháp · lưu trên trình duyệt';
 $('content').innerHTML=renderView({route,task,state,p,s,clip:s&&clips.get(clipKey(p,s)),local,backend});
 if(focus)scrollToWorkspace();
}
function readRoute({smooth=false}={}){
 if(location.hash==='#main'&&hasRendered){
  history.replaceState(null,'',activeHash);
  scrollToWorkspace();
  return;
 }
 const target=resolveStudioLocation(location.hash==='#main'?'#overview':location.hash);
 if(!mayLeave()){
  history.replaceState(null,'',activeHash);
  scrollToWorkspace(activeHash==='#start');
  return;
 }
 dirty=false;route=target.route;task=target.task;activeHash=target.hash;
 if(location.hash!==activeHash)history.replaceState(null,'',activeHash);
 // The overview sits directly below Start. Task pages are an independent workspace.
 $('start').hidden=route!=='overview';
 if($('start').hidden)$('start-video').pause();
 closeMenu();render();
 const canAnimate=hasRendered&&smooth;
 hasRendered=true;
 scrollToWorkspace(target.atStart,canAnimate);
}
// Use a real history entry and an explicit smooth scroll; reduced motion stays instant.
document.addEventListener('click',event=>{
 const entry=event.target.closest('a[data-enter-studio]');
 if(!entry||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
 event.preventDefault();
 if(location.hash!=='#overview')history.pushState(null,'','#overview');
 readRoute({smooth:true});
});
// A single muted preview plays only when visible, with user-controlled playback.
const startVideo=$('start-video');
let previewStarted=false;
if('IntersectionObserver' in window){
 const previewObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting&&entry.intersectionRatio>=.5&&!previewStarted&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData){
    previewStarted=true;
    startVideo.muted=true;
    startVideo.play().catch(()=>{});
   }else if(!entry.isIntersecting||entry.intersectionRatio<.5){
    startVideo.pause();
   }
  }
 },{threshold:[0,.5]});
 previewObserver.observe(startVideo);
}
function openDialog(markup){
 modalOpener=document.activeElement;
 $('dialog-content').innerHTML=markup;
 if(!$('modal').open)$('modal').showModal();
}
function closeDialog(){if($('modal').open)$('modal').close();}
$('modal').addEventListener('close',()=>{if(modalOpener?.isConnected)modalOpener.focus();modalOpener=null;});
function closeMenu(){if($('mobile-menu').open)$('mobile-menu').close();$('menu').setAttribute('aria-expanded','false');}
$('mobile-menu').addEventListener('close',()=>{$('menu').setAttribute('aria-expanded','false');});
function openSearch(){
 openDialog(`<div class="dialog-header"><h2 id="dialog-title">Tìm kiếm</h2>${button('Đóng','close-dialog')}</div><div class="dialog-body"><div class="field"><label for="search-query">Tìm trang, task hoặc dự án</label><input id="search-query" autocomplete="off" autofocus placeholder="Storyboard, Mặt Trăng…"></div><div id="search-results" class="search-results"></div></div>`);
 search('');
 $('search-query').focus();
}
function search(q){
 const normalized=q.toLocaleLowerCase('vi').trim();
 const items=[...Object.entries(TITLES).map(([id,title])=>({id,title,action:'search-route',kind:'Mục'})),...Object.entries(TASKS).flatMap(([id,items])=>items.map(([task,label])=>({id,task,title:TITLES[id]+' / '+label,action:'search-route',kind:'Task'}))),...state.projects.map(p=>({id:p.id,title:p.title,action:'search-project',kind:'Dự án'}))].filter(x=>x.title.toLocaleLowerCase('vi').includes(normalized));
 $('search-results').innerHTML=items.length?items.map(x=>button(x.title+' · '+x.kind,x.action,`data-id="${esc(x.id)}" data-task="${esc(x.task||'')}"`)).join(''):'<p class="muted">Không có kết quả.</p>';
}
function copyText(value){
 if(!value.trim()){showToast('Chưa có nội dung.');return;}
 const fallback=()=>openDialog(`<div class="dialog-header"><h2 id="dialog-title">Sao chép nội dung</h2>${button('Đóng','close-dialog')}</div><div class="dialog-body"><p>Không thể sao chép tự động. Hãy sao chép văn bản dưới đây.</p><textarea readonly aria-label="Nội dung sao chép">${esc(value)}</textarea></div>`);
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(value).then(()=>showToast('Đã sao chép.')).catch(fallback);else fallback();
}
function download(name,value,type='application/json'){
 const blob=new Blob([value],{type}), url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 showToast('Đang tải '+name);
}
function timestamp(seconds){const ms=Math.round(seconds*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');}
function srt(p){let t=0;return p.scenes.map((s,i)=>{let a=t;t+=s.duration;return `${i+1}\n${timestamp(a)} --> ${timestamp(t)}\n${s.dialogue||s.title}\n`;}).join('\n');}
function openProject(id){if(!state.projects.some(p=>p.id===id)||!mayLeave())return;mutate((p,n)=>n.selected=id);sceneId='';dirty=false;closeDialog();go(nextStage(current()));}
function openScene(id){if(!current().scenes.some(s=>s.id===id)||!mayLeave())return;sceneId=id;dirty=false;render();const item=[...document.querySelectorAll('[data-action="select-scene"],[data-action="timeline-scene"]')].find(x=>x.dataset.id===id);item?.focus({preventScroll:true});}
async function refreshBackend(){
 if(!local||!token)return;
 const generation=++requestGeneration;
 backend.status='Đang kết nối…';render();
 try{
  const response=await fetch('/api/v3/state',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('HTTP '+response.status+' — kiểm tra token và localhost.');
  const data=await response.json();
  if(generation!==requestGeneration)return;
  backend.data=data;backend.status='Đã kết nối localhost.';
 }catch(err){if(generation!==requestGeneration)return;backend.data=null;backend.status='Lỗi kết nối: '+err.message;token='';}
 if(generation===requestGeneration)render();
}
function clearClip(p,s){const key=clipKey(p,s),old=clips.get(key);if(old)URL.revokeObjectURL(old.url);clips.delete(key);}
function cleanClips(){for(const value of clips.values())URL.revokeObjectURL(value.url);clips.clear();}
function validImport(x){
 // Accept only our own bounded JSON backup; rebuild values rather than trust unknown fields.
 if(!x||x.version!==1||!Array.isArray(x.projects)||!x.projects.length||x.projects.length>100)throw Error('Không đúng định dạng bản sao Studio.');
 const str=(v,max=200000)=>{if(typeof v!=='string'||v.length>max)throw Error('Dữ liệu văn bản không hợp lệ.');return v;};
 const ids=new Set();
 const projects=x.projects.map(p=>{
  const id=str(p.id,120);if(ids.has(id))throw Error('ID dự án bị trùng.');ids.add(id);
  const obj=freshProject(str(p.title,120),str(p.series,120),str(p.format,10),Number(p.budget));
  if(!obj.title.trim()||!['9:16','16:9','1:1'].includes(obj.format)||!Number.isFinite(obj.budget)||obj.budget<0||obj.budget>1000000)throw Error('Thông tin dự án không hợp lệ.');
  if(!Array.isArray(p.scenes)||p.scenes.length>200||!Array.isArray(p.characters)||p.characters.length>100)throw Error('Danh sách vượt giới hạn.');
  Object.assign(obj,{id,sample:p.sample===true,created:str(p.created,100),research:str(p.research),source:str(p.source),script:str(p.script),handoffNote:str(p.handoffNote),receipt:str(p.receipt),notes:str(p.notes||'')});
  const sceneIds=new Set();
  obj.scenes=p.scenes.map(s=>{const id=str(s.id,120);if(sceneIds.has(id))throw Error('ID cảnh bị trùng.');sceneIds.add(id);const duration=Number(s.duration);if(!Number.isFinite(duration)||duration<1||duration>15)throw Error('Thời lượng cảnh không hợp lệ.');return {id,title:str(s.title,120),duration,prompt:str(s.prompt),dialogue:str(s.dialogue),note:str(s.note),decision:['pending','approved','rejected'].includes(s.decision)?s.decision:'pending'};});
  obj.characters=p.characters.map(c=>({name:str(c.name,80),description:str(c.description)}));
  for(const [role] of ROLE_LIST){const v=p.agentModels?.[role];if(['Chưa chọn','ChatGPT','Gemini','Claude','Thủ công'].includes(v))obj.agentModels[role]=v;}
  // Revalidate claimed completion in sequence. A backup cannot create a backend approval.
  if(Array.isArray(p.completed))for(const stage of STAGES){if(!p.completed.includes(stage.id))break;try{completeStage(obj,stage.id);}catch{break;}}
  return obj;
 });
 return {version:1,selected:projects.some(p=>p.id===x.selected)?x.selected:projects[0].id,projects};
}
document.addEventListener('click',async event=>{
 const el=event.target.closest('[data-action]');
 if(!el)return;
 const action=el.dataset.action,p=current(),s=scene();
 try{
 switch(action){
  case 'new-project': if(mayLeave())openDialog(projectDialog());break;
  case 'close-dialog':closeDialog();break;
  case 'close-menu':closeMenu();break;
  case 'open-project':case 'search-project':openProject(el.dataset.id);break;
  case 'search-route':closeDialog();go(el.dataset.id,el.dataset.task||defaultTask(el.dataset.id));break;
  case 'scroll-tasks':{const rail=$('task-rail');if(rail){const card=rail.querySelector('.task-card');rail.scrollBy({left:Number(el.dataset.direction)*(card?card.offsetWidth+14:240),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}}break;
  case 'new-scene':if(!mayLeave())break;{const id=uid();mutate(x=>{x.scenes.push({id,title:'Cảnh '+(x.scenes.length+1),duration:5,prompt:'',dialogue:'',note:'',decision:'pending'});invalidate(x,'storyboard');},'Đã thêm cảnh.');sceneId=id;dirty=false;render();$('title')?.focus();}break;
  case 'select-scene':case 'timeline-scene':openScene(el.dataset.id);break;
  case 'delete-scene':openDialog(confirmDialog('Xóa cảnh?','Xóa cảnh và kết quả kiểm định nháp.','confirm-delete-scene',`data-id="${esc(el.dataset.id)}"`,'Xóa cảnh'));break;
  case 'confirm-delete-scene':{const id=el.dataset.id;mutate(x=>{x.scenes=x.scenes.filter(c=>c.id!==id);invalidate(x,'storyboard');},'Đã xóa cảnh.');clearClip(p,{id});dirty=false;sceneId='';closeDialog();render();}break;
  case 'new-character':openDialog(characterDialog(null,-1));break;
  case 'edit-character':openDialog(characterDialog(p.characters[Number(el.dataset.index)],Number(el.dataset.index)));break;
  case 'complete':if(dirty){showToast('Lưu thay đổi trước.');break;}openDialog(confirmDialog('Xác nhận bước?', 'Chỉ xác nhận bản nháp, không duyệt sản xuất thật.', 'confirm-complete',`data-stage="${esc(el.dataset.stage)}"`));break;
  case 'confirm-complete':mutate(x=>completeStage(x,el.dataset.stage),'Đã xác nhận bước.');closeDialog();dirty=false;go(nextStage(current()));break;
  case 'reopen':if(!mayLeave())break;mutate(x=>invalidate(x,el.dataset.stage),'Đã mở lại bước này và các bước sau.');dirty=false;render();break;
  case 'copy-research':copyText('Tìm xu hướng có nguồn. Đề xuất mở đầu và kịch bản ngắn.\nDự án: '+p.title+'\nÝ tưởng: '+p.research+'\nNguồn: '+p.source);break;
  case 'copy-script':copyText(p.script);break;
  case 'copy-scene':if(s)copyText(scenePrompt(p,s));break;
  case 'agent-brief':{const role=el.dataset.role,description=ROLE_LIST.find(x=>x[0]===role)?.[1];copyText(`Vai trò: ${role}\nNhiệm vụ: ${description}\nDự án: ${p.title}\nÝ tưởng: ${p.research}\nKịch bản: ${p.script}\nTrả về kết quả có thể kiểm tra; không tự phát sinh chi phí.`);}break;
  case 'export-package':download('thuyen-production-draft.json',JSON.stringify(makePackage(p),null,2));break;
  case 'export-srt':if(!p.scenes.length){showToast('Chưa có cảnh để xuất.');break;}download('thuyen-dialogue-draft.srt',srt(p),'text/plain;charset=utf-8');break;
  case 'export-workspace':download('thuyen-workspace-backup.json',JSON.stringify(state,null,2));break;
  case 'reset':openDialog(confirmDialog('Đặt lại dữ liệu?','Xóa mọi bản nháp. Không ảnh hưởng dữ liệu sản xuất thật.','confirm-reset','','Đặt lại'));break;
  case 'confirm-reset':save(initialState());cleanClips();dirty=false;sceneId='';closeDialog();render();showToast('Đã khôi phục dự án mẫu.');break;
  case 'view-asset':{const ref=REFS[Number(el.dataset.index)];if(ref&&ref.kind!=='Video mẫu')openDialog(`<div class="dialog-header"><h2 id="dialog-title">${esc(ref.title)}</h2>${button('Đóng','close-dialog')}</div><div class="dialog-body"><img class="asset-image" src="${ref.url}" alt="${esc(ref.alt)}"><p>${esc(ref.desc)}</p><a class="button" href="${ref.url}" download>Tải ảnh</a></div>`);}break;
  case 'refresh-backend':if(!mayLeave())break;dirty=false;await refreshBackend();break;
  case 'disconnect-backend':requestGeneration++;token='';backend.data=null;backend.status='Đã ngắt phiên.';render();showToast('Đã ngắt kết nối.');break;
 }
 }catch(e){showToast(e.message||'Thao tác thất bại.');}
});
document.addEventListener('submit',async event=>{
 const form=event.target.closest('form[data-form]');if(!form)return;
 event.preventDefault();if(!form.reportValidity())return;
 const data=Object.fromEntries(new FormData(form)), kind=form.dataset.form;
 const trim=(x)=>String(x??'').trim();
 try{
 if(kind==='login'){
  if(!local)throw Error('Chỉ kết nối qua localhost.');
  token=trim(data.token);if(!token)throw Error('Nhập token chủ sở hữu.');
  form.reset();await refreshBackend();return;
 }
 if(kind==='new-project'){
  if(!trim(data.title))throw Error('Nhập tên dự án.');
  const p=freshProject(trim(data.title),trim(data.series),data.format,Number(data.budget));
  mutate((x,n)=>{n.projects.push(p);n.selected=p.id;},'Đã tạo dự án.');
  dirty=false;sceneId='';closeDialog();go('projects','details');return;
 }
 if(kind==='character'){
  if(!trim(data.name))throw Error('Nhập tên nhân vật.');
  const index=Number(form.dataset.index),c={name:trim(data.name),description:trim(data.description)};
  mutate(p=>{if(index<0)p.characters.push(c);else p.characters[index]=c;invalidate(p,'storyboard');},'Đã lưu nhân vật.');
  closeDialog();render();return;
 }
 mutate(p=>{
  switch(kind){
   case 'project':if(!trim(data.title))throw Error('Nhập tên dự án.');Object.assign(p,{title:trim(data.title),series:trim(data.series),format:data.format,budget:Number(data.budget)});invalidate(p,'research');break;
   case 'research':p.research=trim(data.research);p.source=trim(data.source);invalidate(p,'research');break;
   case 'script':p.script=trim(data.script);invalidate(p,'script');break;
   case 'scene':{let s=p.scenes.find(x=>x.id===form.dataset.id);if(!s)throw Error('Cảnh không tồn tại.');if(!trim(data.title)||!trim(data.prompt))throw Error('Nhập tên và prompt cảnh.');Object.assign(s,{title:trim(data.title),duration:Number(data.duration),prompt:trim(data.prompt),dialogue:trim(data.dialogue),decision:'pending',note:''});invalidate(p,'storyboard');break;}
   case 'handoff':p.handoffNote=trim(data.handoffNote);invalidate(p,'handoff');break;
   case 'review':{let s=p.scenes.find(x=>x.id===form.dataset.id);if(!s)throw Error('Cảnh không tồn tại.');if(data.decision!=='pending'&&!trim(data.note))throw Error('Nhập nhận xét trước khi chấm.');s.note=trim(data.note);s.decision=data.decision;invalidate(p,'review');break;}
   case 'delivery':p.receipt=trim(data.receipt);invalidate(p,'delivery');break;
   default:throw Error('Thao tác không hợp lệ.');
  }
 },'Đã lưu.');
 dirty=false;render();
 const label=document.querySelector('[data-save-label]');if(label)label.textContent='Đã lưu';
 }catch(e){error(e.message||'Lưu thất bại. Thử lại.',form);}
});
document.addEventListener('input',event=>{
 const e=event.target;
 if(e.id==='search-query'){search(e.value);return;}
 const f=e.closest('form[data-form]');
 if(f&&!['login','new-project','character'].includes(f.dataset.form)){dirty=true;const label=f.querySelector('[data-save-label]');if(label)label.textContent='Chưa lưu';const out=f.querySelector('[data-error]');if(out)out.textContent='';}
});
document.addEventListener('change',async event=>{
 const e=event.target;
 try{
 if(e.id==='project-select'){if(!mayLeave()){e.value=current().id;return;}mutate((p,n)=>n.selected=e.value);sceneId='';dirty=false;render();return;}
 if(e.dataset.agent){mutate(p=>p.agentModels[e.dataset.agent]=e.value,'Đã lưu mô hình.');return;}
 if(e.id==='clip-file'){
  const file=e.files[0],p=current(),s=scene();if(!file||!s)return;
  if(!file.type.startsWith('video/')&&!/\.(mp4|webm|mov)$/i.test(file.name))throw Error('Chọn tệp video MP4, WebM hoặc MOV.');
  if(file.size>500*1024*1024)throw Error('Tệp vượt 500 MB.');if(!mayLeave()){e.value='';return;}
  clearClip(p,s);clips.set(clipKey(p,s),{url:URL.createObjectURL(file),name:file.name});
  dirty=false;render();showToast('Đã mở clip · không tải lên.');
 }
 if(e.id==='import-workspace'){
  const file=e.files[0];if(!file)return;if(file.size>5*1024*1024)throw Error('Bản sao vượt 5 MB.');
  const next=validImport(JSON.parse(await file.text()));if(!confirm('Thay bản nháp bằng bản sao này?')){e.value='';return;}save(next);cleanClips();sceneId='';render();showToast('Đã nhập bản sao.');
 }
 }catch(err){showToast(err.message||'Không thể đọc dữ liệu.');e.value='';}
});
$('menu').addEventListener('click',()=>{$('mobile-menu').showModal();$('menu').setAttribute('aria-expanded','true');});
$('mobile-navigation').addEventListener('click',event=>{if(event.target.closest('a'))closeMenu();});
$('search').addEventListener('click',openSearch);
document.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();if(!$('modal').open)openSearch();else closeDialog();}});
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('hashchange',()=>readRoute());
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',event=>{if(!event.persisted)cleanClips();});
readRoute();
