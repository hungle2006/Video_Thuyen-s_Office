const $=id=>document.getElementById(id);
$('verify').onclick=async()=>{try{
 $('receipt').textContent='Đang xác minh...';const token=$('token').value;$('token').value='';
 const headers={authorization:'Bearer '+token};const [r,s]=await Promise.all([fetch('/api/v3/character-pack',{headers}),fetch('/api/v3/drama-templates',{headers})]);if(!r.ok||!s.ok)throw Error('Không xác minh được');
 const p=await r.json(),t=await s.json();$('receipt').textContent=p.manifestSha256+' · '+p.geometry.nodes+' nodes · '+t.templates.length+' mẫu truyện · chưa duyệt nghệ thuật.';
}catch(e){$('receipt').textContent=e.message;}};
