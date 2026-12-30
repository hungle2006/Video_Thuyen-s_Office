'use strict';
const $=id=>document.getElementById(id);
let token='',preview=null,catalog=null,session=0;
function notice(s){$('notice').textContent=s;}
function resetPreview(){preview=null;$('confirmed').checked=false;$('confirmed').disabled=true;$('import').disabled=true;$('previewResult').textContent='';}
function enabled(yes){for(const id of ['export','preview','recipe'])$(id).disabled=!yes;}
async function api(path,body){
 const epoch=session;
 const r=await fetch('/api/v3/owner/'+path,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},cache:'no-store',...(body===undefined?{}:{body:JSON.stringify(body)})});
 const out=await r.json();
 if(epoch!==session)throw Error('Phiên đã ngắt');
 if(!r.ok)throw Error(out.error??'Yêu cầu thất bại');
 return out;
}
function showCatalog(out){
 catalog=out;const el=$('catalog');el.replaceChildren();
 const count=document.createElement('p');count.textContent=out.productionCount+' dự án · SHA-256 '+out.sha256;el.append(count);
 for(const p of out.manifest.productions){
  const item=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
  pre.className='spec-review';summary.textContent=p.title+' · '+p.episodeCount+' tập · '+p.status;pre.textContent=JSON.stringify(p,null,2);item.append(summary,pre);el.append(item);
 }
}
function clear(){session++;token='';catalog=null;resetPreview();enabled(false);$('catalog').replaceChildren();$('recipeResult').textContent='';$('manifest').value='';$('manifestFile').value='';$('token').value='';for(const id of ['title','premise','family','audience','characters','episodeCount','durationSeconds','language','subtitles'])$(id).value='';}
function guarded(fn){return async()=>{try{await fn()}catch(err){notice(err.message);}};}
$('connect').onclick=guarded(async()=>{session++;token=$('token').value.trim();$('token').value='';catalog=null;enabled(false);resetPreview();$('catalog').replaceChildren();$('recipeResult').textContent='';showCatalog(await api('archive'));enabled(true);notice('Đã kết nối chủ sở hữu.');});
$('disconnect').onclick=()=>{clear();notice('Đã ngắt kết nối.');};
$('manifest').oninput=resetPreview;
$('manifestFile').onchange=guarded(async()=>{resetPreview();const input=$('manifestFile'),file=input.files[0],epoch=session;if(!file)return;if(file.size>55000)throw Error('Tệp vượt giới hạn 55 KB.');const contents=await file.text();if(epoch===session&&input.files[0]===file)$('manifest').value=contents;});
$('confirmed').onchange=()=>{$('import').disabled=!preview||!$('confirmed').checked;};
$('preview').onclick=guarded(async()=>{
 resetPreview();const raw=$('manifest').value;const out=await api('archive_preview',{manifest:JSON.parse(raw)});
 if(raw!==$('manifest').value)return;
 preview=out;$('previewResult').textContent=JSON.stringify(out,null,2);$('confirmed').disabled=false;
 notice('Đã tính SHA-256 cho metadata, chưa xác minh tệp.');
});
$('import').onclick=guarded(async()=>{
 if(!preview||!$('confirmed').checked)return;
 $('import').disabled=true;
 const out=await api('archive_import',{manifest:preview.manifest,expectedSha256:preview.sha256,confirmed:true});
 showCatalog(out);resetPreview();notice('Đã nhập '+out.inserted+' dự án; '+out.unchanged+' trùng khớp.');
});
$('export').onclick=guarded(async()=>{
 if(!catalog)return;
 const blob=new Blob([JSON.stringify(catalog.manifest,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='thuyen-office-private-archive.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('recipe').onclick=guarded(async()=>{
 const brief={};
 for(const id of ['title','premise','family','audience','language','subtitles'])if($(id).value.trim())brief[id]=$(id).value.trim();
 for(const id of ['episodeCount','durationSeconds'])if($(id).value)brief[id]=Number($(id).value);
 if($('characters').value.trim())brief.characters=$('characters').value.split(',').map(x=>x.trim());
 const out=await api('recipe_plan',{brief});$('recipeResult').textContent=JSON.stringify(out,null,2);notice(out.status==='clarify'?'Cần làm rõ yêu cầu.':'Kế hoạch nháp; chưa chạy sản xuất.');
});
