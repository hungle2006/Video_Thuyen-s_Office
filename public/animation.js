const $=id=>document.getElementById(id);
$('verify').onclick=async()=>{try{
 $('receipt').textContent='Đang xác minh...';const token=$('token').value;$('token').value='';
 const response=await fetch('/api/v3/animation-pack',{headers:{authorization:'Bearer '+token}}),p=await response.json();
 if(!response.ok)throw Error(p.error||'Không xác minh được');
 $('receipt').textContent='SHA-256: '+p.manifestSha256+' · '+p.profile.frames+' khung · '+p.technical.duration+' giây · bản thử, chưa duyệt.';
}catch(e){$('receipt').textContent=e.message;}};
