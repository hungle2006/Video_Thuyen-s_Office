const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pageTitles={overview:'Tổng quan xưởng',trends:'Trend Radar',projects:'Dây chuyền sản xuất',office:'Nhân viên AI',settings:'Kết nối & xuất bản'};
const metricNames={velocity:'Tốc độ tăng trưởng',retention:'Khả năng giữ chân',demand:'Nhu cầu tìm kiếm',originality:'Khác biệt',channelFit:'Phù hợp với kênh',affordability:'Chi phí hợp lý',freshness:'Độ mới'};
let state,page='overview',submitAction,ownerToken='';
async function api(url,data){
  const headers=ownerToken?{authorization:'Bearer '+ownerToken}:{};
  const response=await fetch(url,data?{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(data)}:{headers});
  if(response.status===401){ownerToken='';$('#ownerLogin').hidden=false;throw new Error('Nhập owner token để kết nối.');}
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||'Không thể kết nối');
  return result;
}
async function load(){state=await api('/api/state');$('#ownerLogin').hidden=true;render();}
function empty(s){return '<div class="empty">'+esc(s)+'</div>';}
function projectsList(items){
  return items.length?items.map(p=>{
    const i=state.stages.findIndex(s=>s.id===p.stage);
    const progress=Math.round(i/(state.stages.length-1)*100);
    const history=p.history.length?'<details><summary>Lịch sử công đoạn ('+p.history.length+')</summary>'+p.history.map(h=>'<p class="muted"><b>'+esc(state.stages.find(s=>s.id===h.stage)?.label)+':</b> '+esc(h.evidence)+'</p>').join('')+'</details>':'';
    return '<article class="row"><div class="row-head"><h3>'+esc(p.title)+'</h3><span class="tag">'+esc(state.stages[i]?.label)+'</span></div><p class="muted">'+esc(p.channel)+' · '+esc(p.format)+' · '+p.duration+'s</p><progress max="100" value="'+progress+'"></progress>'+history+'<div class="row-head"><span class="muted">'+progress+'% công đoạn</span>'+(p.status==='active'?'<button class="secondary" data-action="advance" data-id="'+esc(p.id)+'">Ghi nhận kết quả</button>':'<span class="tag">Duyệt xong · chưa đăng</span>')+'</div></article>';
  }).join(''):empty('Chưa có dự án. Tạo video đầu tiên để bắt đầu.');
}
function pipeline(){return '<div class="pipeline">'+state.stages.map((s,i)=>'<div class="stage"><i>'+String(i+1).padStart(2,'0')+'</i><span>'+esc(s.label)+'</span><b class="count">'+state.projects.filter(p=>p.stage===s.id).length+'</b></div>').join('')+'</div>';}
function render(){
  $('#title').textContent=pageTitles[page];
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  const v=$('#view'), p=state.projects;
  if(page==='overview'){
    const stats=[['Xu hướng đã ghi nhận',state.trends.length],['Đang sản xuất',p.filter(x=>x.status==='active').length],['Sẵn sàng xuất bản',p.filter(x=>x.status==='ready').length],['Nhân viên có nhiệm vụ',state.agents.filter(a=>a.tasks.length).length+'/12']];
    v.innerHTML='<div class="grid stats">'+stats.map(([label,n])=>'<div class="card stat"><span>'+label+'</span><strong>'+n+'</strong></div>').join('')+'</div><div class="grid split"><section class="card"><div class="section-head"><h2>Dự án gần đây</h2><button class="secondary" data-action="projects">Xem tất cả</button></div>'+projectsList([...p].reverse().slice(0,4))+'</section><section class="card"><h2>Dây chuyền sản xuất</h2>'+pipeline()+'</section></div>';
  } else if(page==='trends'){
    const trends=[...state.trends].sort((a,b)=>b.score-a.score);
    v.innerHTML='<div class="section-head"><p class="muted">Nhập nguồn và đánh giá xu hướng thủ công. Điểm số không phải dự báo viral.</p><button class="primary" data-action="trend">＋ Thêm xu hướng</button></div><section class="card">'+(trends.length?trends.map(t=>'<article class="row"><div class="row-head"><h3>'+esc(t.title)+'</h3><span class="tag">'+esc(t.score)+'/100</span></div><p class="muted">'+esc(t.region)+' · '+esc(new Date(t.observedAt).toLocaleString('vi-VN'))+'</p><p>'+esc(t.evidence)+'</p><div class="row-head"><a href="'+esc(t.source)+'" target="_blank" rel="noopener noreferrer">Xem nguồn</a><button class="secondary" data-action="projectFromTrend" data-id="'+esc(t.id)+'">Tạo dự án</button></div></article>').join(''):empty('Chưa có dữ liệu xu hướng. Hãy thêm nguồn từ TikTok Creative Center hoặc nguồn được phép.'))+'</section>';
  } else if(page==='projects'){
    v.innerHTML='<div class="grid split"><section class="card"><h2>Danh sách video</h2>'+projectsList([...p].reverse())+'</section><section class="card"><h2>Công đoạn</h2>'+pipeline()+'</section></div>';
  } else if(page==='office'){
    v.innerHTML='<p class="muted">Trạng thái được tính từ tác vụ dự án. Nhân viên chưa phải agent AI tự động.</p><div class="grid cards">'+state.agents.map(a=>'<article class="card agent '+(a.tasks.length?'active-agent':'')+'"><div class="avatar">'+esc(a.name.split(' ').map(s=>s[0]).join('').slice(0,2))+'</div><h3>'+esc(a.name)+'</h3><p class="muted">'+esc(a.role)+'</p><span class="tag">'+(a.tasks.length?a.tasks.length+' nhiệm vụ':'Chờ nhiệm vụ')+'</span>'+a.tasks.map(t=>'<p>'+esc(t.title)+'</p>').join('')+'</article>').join('')+'</div>';
  } else {
    v.innerHTML='<div class="grid cards">'+[['Trend API','Chưa kết nối. Dùng dữ liệu nhập thủ công.'],['Model Router','Chưa kết nối API kịch bản, ảnh, video hoặc TTS.'],['Video Renderer','V3 có worker FFmpeg cục bộ; xem Production Exchange V3.'],['TikTok','Chưa OAuth và chưa đăng tự động. Xuất bản do người dùng thực hiện.'],['Dữ liệu','JSON lưu trên máy chủ cục bộ. Không dùng cho nhiều người dùng.'],['Bảo mật','Chỉ chạy localhost; khi bật V3 dùng owner token.']].map(([name,desc])=>'<article class="card"><h3>'+name+'</h3><p class="muted">'+desc+'</p></article>').join('')+'</div>';
  }
}
function openForm(title,fields,action){
  $('#dialogTitle').textContent=title;$('#fields').innerHTML=fields;$('#formError').textContent='';submitAction=action;$('#dialog').showModal();
}
function input(name,label,extra=''){return '<label for="'+name+'">'+label+'</label><input id="'+name+'" name="'+name+'" required '+extra+'>';}
function textarea(name,label){return '<label for="'+name+'">'+label+'</label><textarea id="'+name+'" name="'+name+'" required maxlength="4000"></textarea>';}
function projectForm(trend){
  openForm('Tạo dự án video',input('title','Tên video','maxlength="300" value="'+esc(trend?.title||'')+'"')+input('channel','Kênh nội dung','maxlength="300" placeholder="Xóm AI"')+input('duration','Thời lượng (giây)','type="number" min="5" max="180" value="30"')+'<label for="trendId">Xu hướng liên kết</label><select id="trendId" name="trendId"><option value="">Không liên kết</option>'+state.trends.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===trend?.id?'selected':'')+'>'+esc(t.title)+'</option>').join('')+'</select>',f=>api('/api/projects',{title:f.get('title'),channel:f.get('channel'),duration:Number(f.get('duration')),trendId:f.get('trendId')}));
}
function trendForm(){
  openForm('Ghi nhận xu hướng',input('title','Chủ đề','maxlength="300"')+input('source','URL nguồn','type="url" maxlength="1000"')+input('region','Thị trường','value="VN" maxlength="20"')+textarea('evidence','Bằng chứng và nhận xét')+'<p class="muted">Tự đánh giá các chỉ số từ 0–100.</p><div class="metrics">'+Object.keys(state.weights).map(k=>'<div>'+input(k,metricNames[k]+' ('+state.weights[k]+'%)','type="number" min="0" max="100" value="50"')+'</div>').join('')+'</div>',f=>api('/api/trends',{title:f.get('title'),source:f.get('source'),region:f.get('region'),evidence:f.get('evidence'),metrics:Object.fromEntries(Object.keys(state.weights).map(k=>[k,Number(f.get(k))]))}));
}
function advanceForm(p){
  const label=state.stages.find(s=>s.id===p.stage).label;
  const check=(name,text)=>'<label><input name="'+name+'" type="checkbox" required> '+text+'</label>';
  const checks=p.stage==='qa'?check('quality','Đã kiểm tra chất lượng hình ảnh, âm thanh và nội dung'):p.stage==='approval'?check('rights','Đã xác nhận quyền sử dụng tài nguyên')+check('aiLabel','Đã xác định cách gắn nhãn AI phù hợp')+check('humanApproved','Tôi xác nhận duyệt video'):'';
  openForm('Hoàn thành: '+label,textarea('evidence','Kết quả thực tế, ghi chú hoặc đường dẫn tài nguyên')+'<div class="checks">'+checks+'</div>',f=>api('/api/projects/'+p.id+'/advance',{expectedStage:p.stage,evidence:f.get('evidence'),checks:Object.fromEntries(['quality','rights','aiLabel','humanApproved'].map(k=>[k,f.has(k)]))}));
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  if(button.id==='ownerConnect'){ownerToken=$('#ownerToken').value;$('#ownerToken').value='';load().catch(err=>{$('#notice').textContent=err.message;});return;}
  if(!state)return;
  if(button.dataset.page){page=button.dataset.page;render();}
  if(button.classList.contains('close'))$('#dialog').close();
  if(button.id==='createProject')projectForm();
  if(button.dataset.action==='trend')trendForm();
  if(button.dataset.action==='projects'){page='projects';render();}
  if(button.dataset.action==='projectFromTrend')projectForm(state.trends.find(t=>t.id===button.dataset.id));
  if(button.dataset.action==='advance')advanceForm(state.projects.find(p=>p.id===button.dataset.id));
});
$('#form').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;
  try{await submitAction(new FormData(e.target));$('#dialog').close();await load();$('#notice').textContent='Đã lưu thay đổi.';setTimeout(()=>$('#notice').textContent='',3500);}
  catch(err){$('#formError').textContent=err.message;}
  finally{button.disabled=false;}
});
load().catch(e=>{$('#notice').textContent='Không thể kết nối máy chủ: '+e.message;});
