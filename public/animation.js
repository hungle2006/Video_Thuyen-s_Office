const $=id=>document.getElementById(id);
$('verify').onclick=async()=>{try{
 $('receipt').textContent='Đang xác minh...';const token=$('token').value;$('token').value='';
 const response=await fetch('/api/v3/animation-pack/'+$('scene').value,{headers:{authorization:'Bearer '+token}}),p=await response.json();
 if(!response.ok)throw Error(p.error||'Không xác minh được');
 $('receipt').textContent='SHA-256: '+p.manifestSha256+' · '+p.profile.frames+' khung · '+p.technical.duration+' giây · bản thử, chưa duyệt.';
}catch(e){$('receipt').textContent=e.message;}};

$('scene').onchange=()=>{const high=$('scene').value==='energy-cell-cinematic-v1';const url='/animation-assets/'+(high?'cinematic/':'')+'energy-cell-preview.mp4';$('preview').src=url;$('preview').load();$('preview-download').href=url;$('preview-info').textContent=high?'15 giây · 360 khung hình gốc · CPU 360 × 640, 24 fps · OIDN · không âm thanh.':'15 giây · 180 khung hình gốc · CPU 288 × 512, 12 fps · không âm thanh.';$('receipt').textContent='';};
