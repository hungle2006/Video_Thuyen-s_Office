const $=id=>document.getElementById(id);
let state,token='';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
async function api(path,method='GET',data){
 const headers={authorization:'Bearer '+token};
 if(data!==undefined)headers['content-type']=data instanceof File?data.type:'application/json';
 const r=await fetch(path,{method,headers,body:data instanceof File?data:data===undefined?undefined:JSON.stringify(data)});
 if(!r.ok)throw Error((await r.json()).error||'Request failed');return r.json();
}
async function run(fn){try{await fn();await refresh();$('notice').textContent='Đã cập nhật.';}catch(e){$('notice').textContent=e.message;}}
function button(txt,fn){const b=el('button',txt,'secondary');b.type='button';b.onclick=()=>run(fn);return b;}
const op=(name,args)=>api('/api/v3/owner/'+name,'POST',args);
function upload(parent,title,accept,url){const f=el('input');f.type='file';f.accept=accept;parent.append(el('label',title),f,button('Upload',()=>{if(!f.files[0])throw Error('Chọn tệp');return api(url,'PUT',f.files[0]);}));}
function download(id,ext='mp4'){return button('Tải '+ext,async()=>{const r=await fetch('/api/v3/asset/'+id,{headers:{authorization:'Bearer '+token}});if(!r.ok)throw Error('Download failed');const url=URL.createObjectURL(await r.blob());const a=el('a');a.href=url;a.download=id+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);});}
function render(){
 const parent=$('episodes');parent.replaceChildren();if(!state.episodes.length){parent.append(el('p','Chưa có tập. Hãy gọi MCP create_episode từ AI client.','muted'));return;}
 for(const e of state.episodes){
  const card=el('section',undefined,'card');parent.append(card);card.append(el('h2',e.title),el('p',e.series+' · '+e.phase),el('p','Credit đã ghi: '+e.ledger.reduce((n,x)=>n+x.credits,0)+' / '+e.budget));
  const refs=state.assets.filter(x=>x.episodeId===e.id&&x.kind==='reference'),selectors=[];
  if(e.phase==='draft'){upload(card,'Tải ảnh JPEG tham chiếu','image/jpeg','/api/v3/reference/'+e.id);for(const ref of refs)card.append(el('p',ref.id,'muted'),download(ref.id,'jpg'));}
  for(const shot of e.shots){
   const box=el('article',undefined,'row');card.append(box);const v=shot.versions.at(-1);
   box.append(el('h3','Cảnh '+shot.number+' · '+shot.duration+'s'),el('p',shot.prompt),el('p','Tiêu chuẩn: '+shot.acceptance,'muted'));
   if(e.phase==='draft'){const select=el('select');select.multiple=true;for(const ref of refs){const option=el('option',ref.id);option.value=ref.id;select.append(option);}box.append(el('label','Chọn 1–3 ảnh đã duyệt'),select);selectors.push({shotId:shot.id,select});}
   if(e.phase==='production'){
    box.append(el('p',v?'Phiên bản '+v.number+' · '+v.status:'Chưa upload'));upload(box,'Video MP4','video/mp4','/api/v3/upload/'+e.id+'/'+shot.id);
    if(v){box.append(download(v.assetId));if(v.review)box.append(el('p','QA: '+v.review.score+'/100 — '+v.review.notes));if(v.status==='reviewed')box.append(button('Duyệt phiên bản này',()=>op('approve_shot',{episodeId:e.id,shotId:shot.id,versionId:v.id,confirmed:true})));}
   }
  }
  if(e.phase==='draft')card.append(button('Duyệt spec và ảnh',()=>op('approve_spec',{episodeId:e.id,confirmed:true,references:selectors.map(x=>({shotId:x.shotId,assetIds:[...x.select.selectedOptions].map(o=>o.value)}))})));
  if(e.phase==='production'){
   const credits=el('input'),usd=el('input'),note=el('input');credits.type='number';credits.min='0';credits.value='0';usd.type='number';usd.min='0';usd.value='0';note.placeholder='Mã giao dịch duy nhất / ghi chú';
   card.append(el('label','Ghi chi phí thực tế: credit, USD micros, mã giao dịch'),credits,usd,note,button('Ghi chi phí',()=>op('record_cost',{episodeId:e.id,key:note.value,note:note.value,credits:Number(credits.value),usdMicros:Number(usd.value)})));
   for(const j of state.jobs.filter(x=>x.episodeId===e.id)){card.append(el('p',j.type+' · '+j.status+(j.error?' — '+j.error:''),'muted'));if(j.type==='assemble'&&j.status==='succeeded')card.append(download(j.result.assetId),button('Duyệt final',()=>{if(!confirm('Xác nhận đã xem bản phim, kiểm quyền sử dụng và nhãn AI?'))return;return op('approve_final',{episodeId:e.id,jobId:j.id,confirmed:true,rights:true,aiLabel:true});}));}
  }
  if(e.final)card.append(download(e.final.assetId));
 }
}
async function refresh(){state=await api('/api/v3/state');render();}
$('connect').onclick=()=>{if($('token').value)token=$('token').value;$('token').value='';run(async()=>{});};
