// Owner console components: no external MCP client or model connection.
export function createStudioActions({el,button,op,upload,download,saveText,stateOf}) {
  function input(placeholder,tag='input') {const field=el(tag);field.placeholder=placeholder;return field;}
  function select(options) {const field=el('select');for(const [value,label] of options){const o=el('option',label);o.value=value;field.append(o);}return field;}

  function createEpisode(parent) {
    const card=el('section',undefined,'card'), title=input('Tên tập'),series=input('Tên series'),script=input('Kịch bản và lời thoại','textarea'),shots=input('JSON danh sách cảnh','textarea');
    const requestId=crypto.randomUUID();
    shots.value=JSON.stringify([{duration:5,prompt:'Mô tả cảnh, máy quay, biểu cảm',acceptance:'Lời thoại đầy đủ, hình ảnh nhất quán'}],null,2);
    const form=el('details');form.append(el('summary','Tạo tập / nhập storyboard'),el('label','Tên series'),series,el('label','Tên tập'),title,el('label','Kịch bản'),script,el('label','Danh sách cảnh JSON (duration, prompt, acceptance)'),shots,
      button('Tạo tập nháp',async()=>{const list=JSON.parse(shots.value);return op('create_episode',{title:title.value,series:series.value,script:script.value,shots:list,budgetCredits:0,budgetUsdMicros:0,pipelineId:'story-short',requestId});}));
    card.append(el('h2','Xưởng sản xuất local'),el('p','Tạo tập, phê duyệt, kiểm định và ghép trực tiếp. Không cần kết nối MCP.'),form,button('Kiểm tra FFmpeg / worker',async()=>{const result=await op('get_worker_health',{});alert(result.ready?'Worker sẵn sàng: '+result.ffmpeg:'Worker chưa sẵn sàng: '+result.reason);}),button('Tải lại trạng thái',async()=>{}));
    parent.append(card);
  }

  function character(parent,project) {
    const d=el('details'),name=input('Tên nhân vật'),appearance=input('Ngoại hình và thiết kế','textarea'),voice=input('Giọng và cảm xúc','textarea'),personality=input('Tính cách, mục tiêu, bí mật','textarea');
    d.append(el('summary','Thêm / cập nhật hồ sơ nhân vật'),name,appearance,voice,personality);
    const existing=()=>project.characters?.find(c=>c.name.normalize('NFC').toLocaleLowerCase('en-US')===name.value.trim().normalize('NFC').toLocaleLowerCase('en-US'));
    name.onchange=()=>{const v=existing()?.versions.at(-1);appearance.value=v?.appearance??'';voice.value=v?.voice??'';personality.value=v?.personality??'';};
    d.append(button('Lưu phiên bản nhân vật',()=>op('save_character_profile',{projectId:project.id,name:name.value,appearance:appearance.value,voice:voice.value,personality:personality.value,expectedVersion:existing()?.versions.length??0,referenceAssetIds:existing()?.versions.at(-1)?.referenceAssetIds??[],requestId:crypto.randomUUID()})));
    parent.append(d);
  }

  function shotQa(parent,e,shot,v) {
    if(!v || !['submitted','revision'].includes(v.status))return;
    const jobs=stateOf().jobs.filter(j=>j.type==='inspect'&&j.episodeId===e.id&&j.assetId===v.assetId);
    const job=jobs.at(-1), row=el('details');row.append(el('summary','Kiểm định cảnh'));
    if(!job)row.append(button('Chạy FFprobe + trích 3 ảnh',()=>op('inspect_video',{episodeId:e.id,shotId:shot.id,versionId:v.id})));
    else {
      row.append(el('p','QA kỹ thuật: '+job.status+(job.error?' — '+job.error:'')));
      if(job.status==='succeeded'){
        const info=job.result;
        row.append(el('p',info.width+'×'+info.height+' · '+info.duration.toFixed(2)+'s · audio '+(info.audioEvidence?.state??'unknown')));
        if(info.qualityScan)row.append(el('p','Full decode: '+info.qualityScan.decodedFrames+' frames · '+(info.qualityScan.flags.length?'Cần xem lại: '+info.qualityScan.flags.join(', '):'Không phát hiện lỗi kỹ thuật theo ngưỡng')+' · Không thay thế duyệt nghệ thuật.'));
        for(const frame of info.frames??[])row.append(download(frame.id,'jpg'));
        const score=input('Điểm 0–100'),notes=input('Nhận xét sau khi xem video, lời thoại và 3 ảnh kiểm tra','textarea'),issues=input('JSON lỗi theo timestamp (hoặc [])','textarea');
        score.type='number';score.min='0';score.max='100';issues.value='[]';
        row.append(el('label','Điểm do người kiểm định nhập (không tự chấm AI)'),score,notes,el('label','Lỗi: startMs, endMs, severity, evidence, correction'),issues,
          button('Lưu kết quả QA',()=>{if(!score.value)throw Error('Nhập điểm QA');return op('save_quality_review',{episodeId:e.id,shotId:shot.id,versionId:v.id,jobId:job.id,score:Number(score.value),notes:notes.value,issues:JSON.parse(issues.value)});}));
      }
    }
    parent.append(row);
  }

  function dialogue(parent,e) {
    const d=el('details');d.append(el('summary','Lồng tiếng liên tục / hậu kỳ âm thanh'),
      el('p','Nhập một tệp WAV PCM 16-bit 44.1/48 kHz đã thu hoặc tổng hợp toàn bộ lời thoại theo timeline. Không cắt lời theo ranh giới cảnh.'));
    upload(d,'Tải WAV thoại đã ghép','audio/wav,.wav','/api/v3/dialogue/'+e.id);
    const assets=stateOf().assets.filter(a=>a.episodeId===e.id&&a.kind==='dialogue'),choice=select(assets.map(a=>[a.id,a.id.slice(0,8)+' · '+a.info.duration.toFixed(2)+'s · '+a.info.audioEvidence.state])),mode=select([['replace','Thay toàn bộ âm thanh gốc'],['mix','Giữ môi trường nhỏ hơn khoảng 18 dB']]);
    if(e.dialogueTrack){choice.value=e.dialogueTrack.assetId;mode.value=e.dialogueTrack.mode;d.append(el('p','Đang dùng bản thoại v'+e.dialogueTrack.revision+' · '+e.dialogueTrack.duration.toFixed(2)+'s'),download(e.dialogueTrack.assetId,'wav'));}
    if(assets.length)d.append(choice,mode,button('Khóa bản thoại cho lần ghép tiếp theo',()=>{if(!confirm('Đã nghe tệp thoại, xác nhận quyền sử dụng và thời lượng?'))return false;return op('set_dialogue_track',{episodeId:e.id,assetId:choice.value,mode:mode.value,expectedRevision:e.dialogueRevision??0,rights:true,confirmed:true});}));
    if(e.dialogueTrack)d.append(button('Bỏ bản thoại',()=>{if(!confirm('Bỏ track thoại khỏi lần ghép mới?'))return false;return op('set_dialogue_track',{episodeId:e.id,assetId:null,mode:'none',expectedRevision:e.dialogueRevision??0,rights:true,confirmed:true});}));
    parent.append(d);
  }

  function packageAndAssembly(parent,e) {
    if(e.approvedPackage)parent.append(button('Tải gói sản xuất đã duyệt',async()=>{const pkg=await op('export_production_package',{episodeId:e.id});saveText('production-'+e.id+'.json',JSON.stringify(pkg,null,2),'application/json');}));
    if(e.phase==='production'){
      dialogue(parent,e);
      if(e.shots.every(s=>s.versions.at(-1)?.status==='approved'))parent.append(button('Ghép các cảnh đã duyệt',()=>{if(!confirm('Ghép bản hiện tại bằng FFmpeg máy cục bộ?'))return false;return op('assemble_video',{episodeId:e.id});}));
    }
  }

  return {createEpisode,character,shotQa,packageAndAssembly};
}
