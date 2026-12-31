import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,freshProject,loadState,saveState,selected,completeStage,invalidate,stageError,makePackage,duration,approved,scenePrompt,TITLES,ROLE_LIST,STORAGE_KEY} from '../public/studio-model.js';
import {renderView,esc,navMarkup,confirmDialog} from '../public/studio-views.js';
test('demo projects persist and are isolated from backend data',()=>{
 const m=new Map(), storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const state=initialState();const project=freshProject('Tập 2','Series');
 state.projects.push(project);state.selected=project.id;saveState(storage,state);
 assert.equal(selected(loadState(storage)).title,'Tập 2');assert.equal(duration(state.projects[0]),60);
 assert.ok(!JSON.stringify(state).includes('ownerToken'));
});
test('gates enforce ordering, validation and invalidation',()=>{
 const p=selected(initialState());assert.throws(()=>completeStage(p,'script'),/trước/);
 for(const key of ['research','script','storyboard','handoff'])completeStage(p,key);
 assert.match(stageError(p,'review'),/kiểm định/);
 p.scenes.forEach(s=>s.decision='approved');assert.equal(approved(p),10);
 completeStage(p,'review');completeStage(p,'delivery');
 invalidate(p,'storyboard');assert.deepEqual(p.completed,['research','script']);
 assert.equal(makePackage(p).type,'thuyen-studio-browser-draft');
 assert.match(scenePrompt(p,p.scenes[0]),/Vietnamese dialogue/);
});
test('untrusted project content is HTML escaped, public UI has no token field',()=>{
 const state=initialState(),p=selected(state);p.title='<img src=x onerror=alert(1)>';
 const args={state,p,s:p.scenes[0],local:false,backend:{}};
 assert.ok(renderView({...args,route:'overview'}).includes(esc(p.title)));
 assert.ok(!renderView({...args,route:'connections'}).includes('name="token"'));
 assert.ok(renderView({...args,route:'connections',task:'owner',local:true}).includes('name="token"'));
});


test('all 13 concise navigation labels match their page headings and retain their route IDs',()=>{
 const state=initialState(),p=selected(state);
 const expected=['Tổng quan','Dự án','Nghiên cứu','Kịch bản','Storyboard','Nhân vật','Thư viện','Bàn giao','Kiểm định','Hậu kỳ','Đội ngũ AI','Kết nối','Cài đặt'];
 assert.deepEqual(Object.values(TITLES),expected);
 for(const [route,label] of Object.entries(TITLES)){
  const html=renderView({route,state,p,s:p.scenes[0],local:false,backend:{}});
  assert.ok(html.includes('<h1>'+esc(label)+'</h1>'),route);
  assert.ok(navMarkup(route).includes('href="#'+route+'" aria-current="page"'),route);
 }
 const overview=renderView({route:'overview',state,p,s:p.scenes[0],local:false,backend:{}});
 assert.doesNotMatch(overview,/Quản lý dự án, chuẩn bị sản xuất|trong không gian này|đã lập kế hoạch/);
 const storyboard=renderView({route:'storyboard',state,p,s:p.scenes[0],local:false,backend:{}});
 assert.match(storyboard,/10 cảnh · 60 giây/);
 assert.doesNotMatch(storyboard,/<small>Bản nháp<\/small>/);
});

test('shortened copy preserves draft, manual and destructive action boundaries',()=>{
 const state=initialState(),p=selected(state);
 const v=(route,task)=>renderView({route,task,state,p,s:p.scenes[0],local:false,backend:{}});
 assert.match(v('handoff'),/Gói nháp, chưa khóa yêu cầu. Gửi Flow thủ công/);
 assert.match(v('review'),/Mở clip \(không tải lên\)/);
 assert.match(v('review'),/Người dùng chấm, chưa có AI kiểm định/);
 assert.match(v('delivery','export'),/Chưa tự đăng TikTok/);
 assert.match(v('connections'),/MCP chưa kết nối/);
 assert.match(v('settings','reset'),/Xóa mọi bản nháp/);
 assert.match(confirmDialog('Xóa cảnh?','Xóa cảnh và kết quả kiểm định nháp.','confirm-delete-scene','','Xóa cảnh'),/>Xóa cảnh<\/button>/);
});

test('localized AI role labels keep stable saved model keys and browser state',()=>{
 const state=initialState(),p=selected(state);
 assert.equal(STORAGE_KEY,'thuyen-studio-workspace-v5.1');
 assert.deepEqual(ROLE_LIST.map(x=>x[0]),['Director','Researcher','Screenwriter','Art Director','Producer','QA Critic']);
 p.agentModels.Director='Gemini';
 const html=renderView({route:'agents',state,p,s:p.scenes[0],local:false,backend:{}});
 assert.match(html,/<h3>Đạo diễn<\/h3>/);
 assert.match(html,/data-agent="Director"[^>]*>.*<option selected>Gemini<\/option>/);
});
