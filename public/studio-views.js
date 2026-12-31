import {STAGES,NAV,TITLES,REFS,ROLE_LIST,duration,approved,nextStage,stageError,scenePrompt} from './studio-model.js';
import {TASKS,defaultTask,taskHash,validTask} from './studio-tasks.js';
export const esc = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const E=esc;
export const button=(label,action,extra='',primary=false)=>`<button type="button" class="button${primary?' primary':''}" data-action="${action}" ${extra}>${E(label)}</button>`;
const link=(label,route,primary=false)=>`<a class="button${primary?' primary':''}" href="#${route}">${E(label)}</a>`;
const field=(label,name,value='',options='')=>`<div class="field"><label for="${name}">${E(label)}</label><input id="${name}" name="${name}" value="${E(value)}" ${options}></div>`;
const area=(label,name,value='',className='')=>`<div class="field"><label for="${name}">${E(label)}</label><textarea class="${className}" id="${name}" name="${name}">${E(value)}</textarea></div>`;
const formEnd=(label='Lưu')=>`<div class="form-footer"><span class="inline-note" data-save-label></span><button class="button primary" type="submit">${label}</button></div><p class="error-text" role="alert" data-error></p>`;
const pill=(label,klass='')=>`<span class="pill ${klass}">${E(label)}</span>`;
const page=(title,description='',actions='')=>`<div class="page-head"><div><h1>${E(title)}</h1>${description?`<p>${E(description)}</p>`:''}</div>${actions?`<div class="actions">${actions}</div>`:''}</div>`;
const empty=(message,action='')=>`<div class="empty"><p>${E(message)}</p>${action}</div>`;
const progress=p=>`<progress max="6" value="${p.completed.length}" aria-label="${p.completed.length} trên 6 bước"></progress>`;
const scope=(state,p)=>`<div class="scope"><label for="project-select">Dự án:</label><select id="project-select" aria-label="Dự án đang mở">${state.projects.map(x=>`<option value="${E(x.id)}"${p.id===x.id?' selected':''}>${E(x.title)}</option>`).join('')}</select>${p.sample?pill('Dự án mẫu'):''}</div>`;
const gate=(p,id)=>{
  const done=p.completed.includes(id),error=stageError(p,id);
  return `<section class="surface pad stack"><h2>${done?'Đã xác nhận':'Xác nhận bước'}</h2><p class="muted">${E(done?'Chỉnh sửa sẽ mở lại bước này và các bước sau.':error||'Duyệt nội dung bản nháp.')}</p>${done?button('Mở lại bước','reopen',`data-stage="${id}"`):button('Xác nhận & tiếp tục','complete',`data-stage="${id}" ${error?'disabled':''}`,true)}</section>`;
};
export function navMarkup(route){return NAV.map(([group,items])=>`<div class="nav-group"><h2>${E(group)}</h2>${items.map(([id,title])=>`<a class="nav-link" href="#${id}" ${route===id?'aria-current="page"':''}><span class="nav-icon ${id}" aria-hidden="true"></span>${E(title)}</a>`).join('')}</div>`).join('')}
function taskPage(route,task,heading,projectScope,panels,p){
  const selected=validTask(route,task)?task:defaultTask(route);
  const nav=`<nav class="task-tabs" aria-label="Công việc: ${E(TITLES[route])}">${TASKS[route].map(([id,label])=>`<a href="${taskHash(route,id)}" ${id===selected?'aria-current="page"':''}>${E(label)}${id==='confirm'&&p?.completed.includes(route)?' <span aria-label="Đã xác nhận">✓</span>':''}</a>`).join('')}</nav>`;
  return heading+projectScope+nav+`<div class="task-content" data-task-panel="${selected}">${panels[selected]()}</div>`;
}
const summaryGate=(p,id,summary,editTask)=>`<section class="surface pad stack"><h2>Kiểm tra trước khi xác nhận</h2><p>${E(summary)}</p>${link('Xem lại công việc',id+'/'+editTask)}</section>${gate(p,id)}`;
function projectRow(p,current){
  return `<article class="project-row">${p.sample?`<img class="project-thumb" src="${REFS[0].url}" alt="" width="49" height="49">`:'<span class="project-thumb" aria-hidden="true"></span>'}<div class="project-title"><strong>${E(p.title)}</strong><small>${E(p.series||'Phim độc lập')} · ${E(p.format)} · ${duration(p)} giây</small></div><div class="project-progress">${p.completed.length}/6 bước${progress(p)}</div>${button(current?'Tiếp tục':'Mở','open-project',`data-id="${E(p.id)}"`)}</article>`;
}
function overview(state,p){
  const next=nextStage(p), completed=p.completed.length===STAGES.length;
  const status=id=>p.completed.includes(id)?'Đã xác nhận':next===id&&!completed?'Đang làm':'Chờ bước trước';
  const cards=STAGES.map((stage,i)=>`<a class="task-card ${next===stage.id&&!completed?'is-current':''}" href="${taskHash(stage.id)}"><div class="task-card-top"><span class="task-number">0${i+1}</span><span class="task-status">${E(status(stage.id))}</span></div>${stage.id==='storyboard'&&p.sample?`<img class="task-card-art" src="${REFS[1].url}" alt="" loading="lazy">`:`<div class="task-card-symbol"><span class="nav-icon ${stage.id}" aria-hidden="true"></span></div>`}<div class="task-card-copy"><h3>${E(stage.title)}</h3><p>${E(stage.detail)}</p><span class="task-arrow" aria-hidden="true">↗</span></div></a>`).join('');
  return page('Tổng quan')+
  `<section class="office-intro"><div class="intro-copy"><h2>Từ ý tưởng<br>đến video.</h2><p>Mở dự án và tiếp tục công việc sản xuất.</p><div class="actions">${link(completed?'Xem hậu kỳ':'Tiếp tục '+TITLES[next],next,true)}${link('Tất cả dự án','projects')}</div></div><article class="current-project surface">${p.sample?`<img class="project-cover" src="${REFS[0].url}" alt="${E(REFS[0].alt)}">`:''}<div class="current-project-info"><div class="row"><span class="muted">Dự án hiện tại</span>${pill(p.sample?'Dự án mẫu':'Bản nháp')}</div><h3>${E(p.title)}</h3><p class="muted">${E(p.format)} · ${duration(p)} giây</p><div class="project-completion"><strong>${p.completed.length}/6 bước</strong>${progress(p)}</div>${link('Thông tin dự án','projects/details')}</div></article></section>
  <section class="work-deck"><div class="deck-head"><div><h2>Quy trình sản xuất</h2></div><div class="actions"><button class="button rail-button" type="button" data-action="scroll-tasks" data-direction="-1" aria-label="Công việc trước">←</button><button class="button rail-button" type="button" data-action="scroll-tasks" data-direction="1" aria-label="Công việc tiếp theo">→</button></div></div><div class="task-rail" id="task-rail" aria-label="Các bước sản xuất" tabindex="0">${cards}</div></section>
  <div class="metric-strip"><div class="metric"><span>Dự án</span><strong>${state.projects.length}</strong></div><div class="metric"><span>Số cảnh trong dự án</span><strong>${p.scenes.length}</strong></div><div class="metric"><span>Cảnh đạt</span><strong>${approved(p)}</strong></div><div class="metric"><span>Dự toán (credits)</span><strong>${p.budget}</strong></div></div>
  <section class="surface"><div class="section-head"><h2>Dự án gần đây</h2><a href="#projects">Tất cả dự án</a></div>${state.projects.slice(0,4).map(x=>projectRow(x,x.id===p.id)).join('')}</section>`;
}
function projects(state,p,task){
 return taskPage('projects',task,page('Dự án','',button('Tạo dự án','new-project','',true)),scope(state,p),{
  list:()=>`<section class="surface"><div class="section-head"><h2>Danh sách</h2><span class="muted">${state.projects.length} dự án</span></div>${state.projects.map(x=>projectRow(x,x.id===p.id)).join('')}</section>`,
  details:()=>`<section class="surface pad stack"><h2>Thông tin dự án</h2><form class="stack" data-form="project">${field('Tên dự án','title',p.title,'required maxlength="120"')}${field('Series','series',p.series,'maxlength="120"')}<div class="field-grid"><div class="field"><label for="format">Khung hình</label><select name="format" id="format">${['9:16','16:9','1:1'].map(x=>`<option ${p.format===x?'selected':''}>${x}</option>`).join('')}</select></div>${field('Dự toán (credits)','budget',p.budget,'type="number" min="0" max="1000000" required')}</div>${formEnd()}</form></section>`
 },p);
}
function research(state,p,task){
 return taskPage('research',task,page('Nghiên cứu'),scope(state,p),{
  brief:()=>`<div class="surface pad stack"><h2>Ý tưởng & nguồn</h2><form class="stack" data-form="research">${area('Ý tưởng nghiên cứu','research',p.research)}${field('Nguồn (URL hoặc ghi chú)','source',p.source,'maxlength="2000"')}${formEnd()}</form></div>`,
  agent:()=>`<section class="surface pad stack"><h2>Yêu cầu agent</h2><p class="muted">Tìm xu hướng có nguồn, đề xuất ý tưởng. Chưa tự lấy dữ liệu TikTok.</p>${button('Sao chép yêu cầu','copy-research')}${link('Giao nhiệm vụ','agents/briefs')}</section>`,
  confirm:()=>summaryGate(p,'research',p.research?'Đã lưu ý tưởng. Kiểm tra nguồn trước khi duyệt.':'Chưa có ý tưởng.','brief')
 },p);
}
function script(state,p,task){
 return taskPage('script',task,page('Kịch bản'),scope(state,p),{
  edit:()=>`<section class="surface pad stack"><form class="stack" data-form="script">${area('Nội dung & lời thoại','script',p.script,'script')}${formEnd()}</form></section>`,
  handoff:()=>`<section class="surface pad stack"><h2>Tiêu chí kịch bản</h2><p class="muted">Mỗi cảnh: người nói, hành động, cảm xúc, thời lượng. Giữ giọng nhất quán.</p>${button('Sao chép kịch bản','copy-script')}${link('Storyboard','storyboard')}</section>`,
  confirm:()=>summaryGate(p,'script',p.script?'Đã lưu kịch bản. Kiểm tra lời thoại từng cảnh.':'Chưa có kịch bản.','edit')
 },p);
}
function sceneList(p,active,review=false){
 return `<div class="surface scene-list" aria-label="Danh sách cảnh">${p.scenes.map((s,i)=>`<button class="scene-item" type="button" data-action="select-scene" data-id="${E(s.id)}" aria-pressed="${s.id===active?.id}"><span class="scene-num">${String(i+1).padStart(2,'0')}</span><span><strong>${E(s.title)}</strong>${review?`<small>${E(s.decision==='approved'?'Đạt':s.decision==='rejected'?'Cần sửa':'Chờ kiểm định')}</small>`:''}</span><span class="scene-time">${E(s.duration)}s</span></button>`).join('')}</div>`;
}
function storyboard(state,p,s,task){
 return taskPage('storyboard',task,page('Storyboard',p.scenes.length+' cảnh · '+duration(p)+' giây',task==='confirm'?'':button('+ Thêm cảnh','new-scene','',true)),scope(state,p),{
  scenes:()=>(s?`<div class="scene-layout">${sceneList(p,s)}<div class="stack"><section class="surface pad"><div class="inspector-head"><h2>Chi tiết cảnh</h2></div><form class="stack" data-form="scene" data-id="${E(s.id)}">${field('Tên cảnh','title',s.title,'required maxlength="120"')}${field('Thời lượng (giây)','duration',s.duration,'type="number" min="1" max="15" required')}${area('Prompt hình ảnh & chuyển động','prompt',s.prompt)}${area('Lời thoại (tiếng Việt)','dialogue',s.dialogue)}${formEnd()}</form><hr class="divider"><div class="actions">${button('Sao chép prompt','copy-scene')}${button('Xóa cảnh','delete-scene',`data-id="${E(s.id)}"`)}</div></section></div></div>`:`<section class="surface">${empty('Chưa có cảnh.',button('Thêm cảnh','new-scene','',true))}</section>`),
  confirm:()=>summaryGate(p,'storyboard',p.scenes.length+' cảnh · '+duration(p)+' giây','scenes')
 },p);
}
function characters(state,p,task){
 return taskPage('characters',task,page('Nhân vật','',task==='reference'?'':button('+ Thêm nhân vật','new-character','',true)),scope(state,p),{
  profiles:()=>`<section class="surface">${p.characters.length?p.characters.map((c,i)=>`<div class="list-row"><div><h3>${E(c.name)}</h3><p>${E(c.description)}</p></div>${button('Chỉnh sửa','edit-character',`data-index="${i}"`)}</div>`).join(''):empty('Chưa có nhân vật.',button('Thêm nhân vật','new-character'))}</section>`,
  reference:()=>`<article class="surface asset-card"><img class="asset-image" src="${REFS[0].url}" alt="${E(REFS[0].alt)}" width="900" height="1200"><div class="pad"><h2>Miko & Luna</h2><p class="muted">Ảnh tham khảo, chưa khóa tạo hình.</p>${link('Xem hình ảnh','assets/images')}</div></article>`
 },p);
}
function assets(task){
 const media=videos=>`<div class="asset-grid">${REFS.map((a,i)=>({a,i})).filter(({a})=> (a.kind==='Video mẫu')===videos).map(({a,i})=>`<article class="surface asset-card">${a.kind==='Video mẫu'?'<video controls preload="metadata" src="'+a.url+'" aria-label="Energy Cell — video mẫu"></video>':`<img class="asset-image" loading="lazy" src="${a.url}" alt="${E(a.alt)}" width="900" height="1200">`}<div class="pad"><small>${E(a.kind)}</small><h2>${E(a.title)}</h2><p class="muted">${E(a.desc)}</p>${a.kind!=='Video mẫu'?button('Xem ảnh','view-asset',`data-index="${i}"`):`<a class="button" href="${a.url}" download>Tải video</a>`}</div></article>`).join('')}</div>`;
 return taskPage('assets',task,page('Thư viện'),'',{images:()=>media(false),videos:()=>media(true)});
}
function handoff(state,p,task){
 return taskPage('handoff',task,page('Bàn giao'),scope(state,p),{
  package:()=>`<section class="surface pad stack"><h2>Gói sản xuất</h2><p class="muted">${p.scenes.length} cảnh · ${duration(p)} giây · ${E(p.format)} · Dự toán ${p.budget} credits</p><form class="stack" data-form="handoff">${area('Yêu cầu dựng video','handoffNote',p.handoffNote)}${formEnd()}</form><hr class="divider"><p class="notice">Gói nháp, chưa khóa yêu cầu. Gửi Flow thủ công.</p><div class="actions">${button('Tải JSON','export-package','',true)}<a class="button" href="https://labs.google/fx/tools/flow" target="_blank" rel="noopener noreferrer">Mở Google Flow ↗</a></div></section>`,
  steps:()=>`<section class="surface pad stack"><h2>Các bước bàn giao</h2><ol><li>Tải JSON và chuẩn bị ảnh tham chiếu.</li><li>Đưa từng prompt vào Flow hoặc công cụ khác.</li><li>Nhận clip và kiểm định.</li></ol>${link('Kiểm định','review')}</section>`,
  confirm:()=>summaryGate(p,'handoff',p.scenes.length+' cảnh · Dự toán '+p.budget+' credits','package')
 },p);
}
function review(state,p,s,clip,local,task){
 return taskPage('review',task,page('Kiểm định'),scope(state,p),{
  clips:()=>(s?`<div class="scene-layout">${sceneList(p,s,true)}<div class="stack"><section class="surface pad stack"><div class="inspector-head"><h2>${E(s.title)}</h2>${pill(s.decision==='approved'?'Đạt':s.decision==='rejected'?'Cần sửa':'Chờ kiểm định',s.decision==='approved'?'done':s.decision==='rejected'?'error':'')}</div><p class="muted">${E(s.prompt)}</p><p><strong>Thoại:</strong> ${E(s.dialogue||'Không có')}</p>${clip?`<div class="video-frame"><video controls preload="metadata" src="${E(clip.url)}" aria-label="Clip đang kiểm định"></video></div><p class="inline-note">${E(clip.name)} · Chỉ mở trong phiên</p>`:'<div class="notice">Chưa có clip để xem.</div>'}${local?'<p class="notice">Dùng Owner Studio để tải lên và duyệt clip thật.</p>':'<div class="field"><label for="clip-file">Mở clip (không tải lên)</label><input type="file" id="clip-file" accept="video/mp4,video/webm,video/quicktime"></div>'}<form class="stack" data-form="review" data-id="${E(s.id)}">${area('Nhận xét & lỗi','note',s.note)}<div class="field"><label for="decision">Kết quả (thủ công)</label><select id="decision" name="decision">${[['pending','Chờ kiểm định'],['approved','Đạt'],['rejected','Cần sửa']].map(([id,n])=>`<option value="${id}"${s.decision===id?' selected':''}>${n}</option>`).join('')}</select></div><p class="inline-note">Người dùng chấm, chưa có AI kiểm định.</p>${formEnd('Lưu kết quả')}</form></section></div></div>`:`<section class="surface">${empty('Chưa có cảnh.',link('Tạo storyboard','storyboard',true))}</section>`),
  confirm:()=>summaryGate(p,'review',approved(p)+'/'+p.scenes.length+' cảnh đạt (kiểm định thủ công)','clips')
 },p);
}
function delivery(state,p,s,task){
 return taskPage('delivery',task,page('Hậu kỳ'),scope(state,p),{
  timeline:()=>`<section class="surface pad stack"><h2>Thứ tự cảnh · ${duration(p)} giây</h2><p class="muted">${approved(p)}/${p.scenes.length} cảnh đạt</p><div class="timeline">${p.scenes.map((x,i)=>`<button type="button" data-action="timeline-scene" data-id="${E(x.id)}" aria-pressed="${x.id===s?.id}" aria-label="Cảnh ${i+1}: ${E(x.title)}">${i+1}<small> · ${x.duration}s</small></button>`).join('')||'<p>Chưa có cảnh.</p>'}</div>${s?`<div class="notice"><strong>${E(s.title)} · ${s.duration}s</strong><p>${E(s.dialogue)}</p></div>`:''}<form class="stack" data-form="delivery">${area('Ghi chú dựng & xuất bản','receipt',p.receipt)}${formEnd()}</form><div class="actions">${button('Tải JSON','export-package','',true)}${button('Tải SRT nháp','export-srt')}</div></section>`,
  export:()=>`<section class="surface pad stack"><h2>Xuất MP4</h2><p class="muted">Ghép clip, phối âm và xuất MP4 tại Owner Studio (localhost). Chưa tự đăng TikTok.</p>${link('Owner Studio','connections/owner')}</section>`,
  confirm:()=>summaryGate(p,'delivery',approved(p)+'/'+p.scenes.length+' cảnh đạt · '+duration(p)+' giây','timeline')
 },p);
}
function agents(state,p,task){
 return taskPage('agents',task,page('Đội ngũ AI'),scope(state,p),{
  assign:()=>`<section class="surface"><div class="section-head"><h2>Vai trò</h2>${pill('MCP chưa kết nối')}</div>${ROLE_LIST.map(([role,desc,label])=>`<article class="list-row"><div><h3>${E(label)}</h3><p>${E(desc)}</p></div><div class="actions"><select class="agent-select" data-agent="${E(role)}" aria-label="Mô hình: ${E(label)}">${['Chưa chọn','ChatGPT','Gemini','Claude','Thủ công'].map(x=>`<option ${(p.agentModels[role]||'Chưa chọn')===x?'selected':''}>${x}</option>`).join('')}</select></div></article>`).join('')}</section>`,
  briefs:()=>`<section class="surface"><div class="section-head"><h2>Nhiệm vụ theo vai trò</h2>${pill('Giao thủ công')}</div>${ROLE_LIST.map(([role,desc,label])=>`<article class="list-row"><div><h3>${E(label)}</h3><p>${E(desc)} · ${E(p.agentModels[role]||'Chưa chọn mô hình')}</p></div>${button('Sao chép nhiệm vụ','agent-brief',`data-role="${E(role)}"`)}</article>`).join('')}</section>`
 },p);
}
function connections(local,backend,task){
 return taskPage('connections',task,page('Kết nối'),'',{
  providers:()=>`<section class="surface"><div class="list-row"><div><h3>ChatGPT / Gemini / Claude</h3><p>MCP chưa kết nối. Giao việc thủ công.</p></div>${link('Đội ngũ AI','agents')}</div><div class="list-row"><div><h3>Google Flow</h3><p>Gửi prompt thủ công. Chưa kết nối API.</p></div><a class="button" href="https://labs.google/fx/tools/flow" target="_blank" rel="noopener noreferrer">Mở Flow ↗</a></div><div class="list-row"><div><h3>Google Cloud Workflows</h3><p>Cần cấu hình, xác thực và kiểm thử máy chủ.</p></div>${pill('Chưa kết nối')}</div></section>`,
  owner:()=>`<section class="surface pad stack"><h2>Owner Studio · localhost</h2>${local?`<p class="muted">Token chỉ gửi đến localhost, không lưu trên trình duyệt.</p>${backend.data?`<p class="notice">Đã xác thực · ${backend.data.episodes?.length??0} tập</p><div class="actions">${button('Làm mới','refresh-backend')}${button('Ngắt kết nối','disconnect-backend')}</div>`:`<form class="stack" data-form="login"><div class="field"><label for="owner-token">Token chủ sở hữu</label><input id="owner-token" name="token" required type="password" autocomplete="off"></div><button class="button primary" type="submit">Kết nối localhost</button></form>`}<p role="status">${E(backend.status)}</p><a class="button" href="/v3">Mở Owner Studio →</a>`:`<p class="muted">Bản web không kết nối localhost. Chạy trên máy cá nhân:</p><pre><code>npm run start:local</code></pre><p>Mở <code>http://127.0.0.1:3000/studio</code> trên máy đó. Bản web lưu nháp cục bộ, không tốn credits.</p>`}</section>`
 },null);
}
function settings(state,task){
 return taskPage('settings',task,page('Cài đặt'),'',{
  backup:()=>`<section class="surface pad stack"><h2>Dữ liệu nháp</h2><p class="muted">${state.projects.length} dự án · Lưu cục bộ, không đồng bộ. Không lưu token hoặc video.</p><div class="actions">${button('Xuất bản sao','export-workspace','',true)}<label class="button" for="import-workspace">Nhập bản sao</label><input id="import-workspace" type="file" accept="application/json,.json" hidden></div></section>`,
  reset:()=>`<section class="surface pad stack"><h3>Đặt lại bản nháp</h3><p class="muted">Xóa mọi bản nháp, khôi phục dự án mẫu. Nên sao lưu trước.</p><div>${button('Đặt lại','reset')}</div></section>`
 },null);
}
const localPaths={overview:'/v3',projects:'/v3',research:'/',script:'/v3',storyboard:'/art',characters:'/characters',assets:'/animation',handoff:'/factory',review:'/v3',delivery:'/v3',agents:'/factory'};
function localPanel(route,backend) {
 if(route==='connections'||route==='settings')return '';
 const href=localPaths[route]||'/v3';
 return `<section class="surface pad stack"><div class="row"><h2>Owner Studio</h2>${pill(backend.data?'Đã xác thực':'Chưa xác thực',backend.data?'done':'')}</div>${backend.data?`<p class="muted">${backend.data.projects?.length??0} dự án · ${backend.data.episodes?.length??0} tập phim · ${backend.data.jobs?.filter(x=>['queued','pending','running','retry'].includes(x.status)).length??0} tác vụ chờ hoặc đang chạy.</p>`:'<p class="muted">Bản nháp tách riêng. Dùng token chủ sở hữu để vào Studio local.</p>'}<div class="actions"><a class="button primary" href="${href}">Mở công cụ →</a><a class="button" href="#connections/owner">Xác thực</a>${route==='characters'?'<a class="button" href="/series">Series Studio</a>':''}${route==='assets'?'<a class="button" href="/art">Art Studio</a>':''}</div></section>`;
}
export function renderView({route,task=defaultTask(route),state,p,s,clip,local,backend}){
 const renderers={overview:()=>overview(state,p),projects:()=>projects(state,p,task),research:()=>research(state,p,task),script:()=>script(state,p,task),storyboard:()=>storyboard(state,p,s,task),characters:()=>characters(state,p,task),assets:()=>assets(task),handoff:()=>handoff(state,p,task),review:()=>review(state,p,s,clip,local,task),delivery:()=>delivery(state,p,s,task),agents:()=>agents(state,p,task),connections:()=>connections(local,backend,task),settings:()=>settings(state,task)};
 return `<div class="view stack">${renderers[route]()}${local?localPanel(route,backend):''}</div>`;
}
export function projectDialog(p=null){return `<div class="dialog-header"><h2 id="dialog-title">${p?'Chỉnh sửa dự án':'Tạo dự án'}</h2>${button('Đóng','close-dialog')}</div><form class="dialog-body" data-form="new-project">${field('Tên dự án','title','','required maxlength="120" autofocus')}${field('Series (tùy chọn)','series','','maxlength="120"')}<div class="field-grid"><div class="field"><label for="format-new">Khung hình</label><select id="format-new" name="format"><option>9:16</option><option>16:9</option><option>1:1</option></select></div>${field('Dự toán (credits)','budget',0,'type="number" min="0" max="1000000" required')}</div><p class="inline-note">Bản nháp, không tốn credits.</p><p class="error-text" role="alert" data-error></p><div class="actions"><button class="button primary" type="submit">Tạo dự án</button>${button('Hủy','close-dialog')}</div></form>`;}
export function characterDialog(c,index){return `<div class="dialog-header"><h2 id="dialog-title">${c?'Chỉnh sửa nhân vật':'Nhân vật mới'}</h2>${button('Đóng','close-dialog')}</div><form class="dialog-body" data-form="character" data-index="${index}">${field('Tên nhân vật','name',c?.name,'required maxlength="80" autofocus')}${area('Ngoại hình & tính cách','description',c?.description)}<p class="error-text" role="alert" data-error></p><button class="button primary" type="submit">Lưu hồ sơ</button></form>`;}
export function confirmDialog(title,message,action,attrs='',confirmLabel='Xác nhận'){return `<div class="dialog-header"><h2 id="dialog-title">${E(title)}</h2>${button('Đóng','close-dialog')}</div><div class="dialog-body"><p>${E(message)}</p><div class="actions">${button(confirmLabel,action,attrs,true)}${button('Hủy','close-dialog')}</div></div>`;}
