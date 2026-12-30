// Browser-only working draft. Never persists owner tokens or private backend data.
export const STORAGE_KEY = 'thuyen-studio-workspace-v5.1';
export const STAGES = [
  {id:'research',title:'Nghiên cứu',detail:'Ý tưởng và nguồn tham khảo'},
  {id:'script',title:'Kịch bản',detail:'Câu chuyện và lời thoại'},
  {id:'storyboard',title:'Storyboard',detail:'Cảnh, prompt và thời lượng'},
  {id:'handoff',title:'Bàn giao',detail:'Gói sản xuất cho đối tác'},
  {id:'review',title:'Kiểm định',detail:'Xem lại từng clip'},
  {id:'delivery',title:'Hậu kỳ',detail:'Gói bàn giao cuối'}
];
export const NAV = [
  ['Không gian làm việc',[['overview','Tổng quan'],['projects','Dự án'],['research','Nghiên cứu'],['script','Kịch bản']]],
  ['Sản xuất',[['storyboard','Storyboard'],['characters','Nhân vật'],['assets','Thư viện'],['handoff','Bàn giao sản xuất'],['review','Kiểm định'],['delivery','Hậu kỳ & xuất bản']]],
  ['Hệ thống',[['agents','Đội ngũ AI'],['connections','Kết nối'],['settings','Cài đặt']]]
];
export const TITLES = Object.fromEntries(NAV.flatMap(([,items])=>items));
export const REFS = [
  {title:'Miko & Luna',kind:'Thiết kế nhân vật',url:'/art-assets/v2/miko-luna-hero.jpg',alt:'Hai robot Miko và Luna trong xưởng',desc:'Mẫu tạo hình 3D V2 của xưởng.'},
  {title:'Character families',kind:'Thiết kế nhân vật',url:'/character-assets/character-families-hero.jpg',alt:'Các nhân vật nguyên bản trong xưởng',desc:'Bộ thử nghiệm nhân vật động vật, trái cây và đồ vật.'},
  {title:'Energy Cell',kind:'Video mẫu',url:'/animation-assets/cinematic/energy-cell-preview.mp4',alt:'Trích đoạn hoạt hình Energy Cell',desc:'Animatic nguyên bản, không thoại và không nhạc.'}
];
export const ROLE_LIST = [
  ['Director','Định hướng nội dung, mạch cảm xúc và duyệt ý tưởng.'],
  ['Researcher','Nghiên cứu xu hướng, ghi nguồn, tạo đề xuất.'],
  ['Screenwriter','Kịch bản từng cảnh, hội thoại, hook và cliffhanger.'],
  ['Art Director','Khóa tạo hình, storyboard, continuity.'],
  ['Producer','Đóng gói yêu cầu, bàn giao và theo dõi sản xuất.'],
  ['QA Critic','Đối chiếu hình ảnh, lời thoại, thời lượng, continuity.']
];
const sceneSeed = [
 ['Mặt Trăng bị vỡ',4,'Bầu trời đêm, mặt trăng nguyên vẹn nứt ra, ánh sáng vàng trào ra.','Miko: Chuyện gì đang xảy ra vậy?'],
 ['Xưởng báo động',6,'Chuông báo vang lên trong xưởng tí hon trên mây.','Luna: Miko, tới đây mau!'],
 ['Phát hiện đáng sợ',5,'Luna nhìn thiết bị giám sát và phát hiện nguồn sáng cạn dần.','Luna: Ánh sáng sắp biến mất rồi!'],
 ['Sửa chữa thất bại',6,'Bolt thử hàn vết nứt nhưng nó lan rộng.','Bolt: Không được! Vết nứt lớn hơn rồi!'],
 ['Thế giới tối dần',6,'Ngôi làng bên dưới dần chìm vào bóng tối.','Pip: Mọi người đang sợ lắm.'],
 ['Miko nảy ra ý tưởng',6,'Miko nhìn chiếc đèn vàng của mình.','Miko: Tớ biết phải làm gì rồi.'],
 ['Sự hy sinh',6,'Miko đặt chiếc đèn quý vào vết nứt.','Miko: Tạm biệt, bạn nhỏ.'],
 ['Mặt Trăng hồi phục',7,'Ánh sáng lan khắp bầu trời.','Luna: Cậu làm được rồi, Miko!'],
 ['Những người hùng nhỏ',7,'Cả nhóm nhìn ngôi làng sáng trở lại.','Bolt: Chúng ta đã cứu cả một đêm.'],
 ['Ngôi sao biến mất',7,'Pip chỉ vào khoảng trống trên bầu trời.','Pip: Khoan… ngôi sao kia đâu rồi?']
];
export const uid = ()=>globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function freshProject(title,series,format='9:16',budget=0){
  return {id:uid(),title,series,format,budget,created:new Date().toISOString(),completed:[],research:'',source:'',script:'',scenes:[],notes:'',characters:[],agentModels:{},handoffNote:'',receipt:'',sample:false};
}
export function initialState(){
  const p=freshProject('Đêm Mặt Trăng bị vỡ','The Tiny Wonder Factory','9:16',180);
  p.id='ep01-sample';p.sample=true;
  p.research='Một thế giới thu nhỏ nơi các nhân vật cùng sửa chữa những điều kỳ diệu. Hook: Mặt Trăng bất ngờ vỡ. Kết thúc bằng bí ẩn ngôi sao biến mất.';
  p.script=sceneSeed.map(([title,duration,prompt,dialogue],i)=>`${i+1}. ${title} (${duration}s)\n${prompt}\n${dialogue}`).join('\n\n');
  p.characters=[{name:'Miko',description:'Robot nhỏ tốt bụng, nhân vật trung tâm.'},{name:'Luna',description:'Nhà nghiên cứu thông minh, đọc tín hiệu.'},{name:'Bolt',description:'Kỹ sư sửa chữa.'},{name:'Pip',description:'Người quan sát lanh lợi.'},{name:'Atlas',description:'Người bảo vệ trầm tĩnh.'}];
  p.scenes=sceneSeed.map(([title,duration,prompt,dialogue],i)=>({id:'s'+(i+1),title,duration,prompt,dialogue,note:'',decision:'pending'}));
  return {version:1,selected:p.id,projects:[p]};
}
export function loadState(storage){
  try{
    const raw=storage.getItem(STORAGE_KEY);
    if(!raw)return initialState();
    const state=JSON.parse(raw);
    if(state.version!==1||!Array.isArray(state.projects)||!state.projects.length||!state.projects.every(p=>p&&typeof p.id==='string'&&typeof p.title==='string'&&Array.isArray(p.scenes)&&Array.isArray(p.completed)&&Array.isArray(p.characters)))return initialState();
    if(!state.projects.some(p=>p.id===state.selected))state.selected=state.projects[0].id;
    return state;
  }catch{return initialState();}
}
export function saveState(storage,state){storage.setItem(STORAGE_KEY,JSON.stringify(state));}
export function selected(state){return state.projects.find(p=>p.id===state.selected)??state.projects[0];}
export function duration(p){return p.scenes.reduce((n,s)=>n+Number(s.duration||0),0);}
export function approved(p){return p.scenes.filter(s=>s.decision==='approved').length;}
export function nextStage(p){return STAGES.find(s=>!p.completed.includes(s.id))?.id??'delivery';}
export function invalidate(p,id){
  const position=STAGES.findIndex(s=>s.id===id);
  p.completed=p.completed.filter(s=>STAGES.findIndex(t=>t.id===s)<position);
  if(position >= 0 && position <= 2) for(const scene of p.scenes){scene.decision='pending';scene.note='';}
}
export function stageError(p,id){
  const i=STAGES.findIndex(s=>s.id===id);
  if(i<0)return 'Công đoạn không tồn tại.';
  if(STAGES.slice(0,i).some(s=>!p.completed.includes(s.id)))return 'Hãy xác nhận các công đoạn trước.';
  if(id==='research'&&!p.research.trim())return 'Hãy lưu ý tưởng hoặc kết quả nghiên cứu.';
  if(id==='script'&&!p.script.trim())return 'Hãy lưu nội dung kịch bản.';
  if(id==='storyboard'&&(!p.scenes.length||p.scenes.some(s=>!s.title.trim()||!s.prompt.trim()||s.duration<1||s.duration>15)))return 'Mỗi cảnh cần tên, prompt và thời lượng 1–15 giây.';
  if(id==='review'&&(!p.scenes.length||approved(p)!==p.scenes.length))return 'Tất cả cảnh cần có kết quả kiểm định đạt.';
  return '';
}
export function completeStage(p,id){
  const error=stageError(p,id);
  if(error)throw new Error(error);
  if(!p.completed.includes(id))p.completed.push(id);
}
export function makePackage(p){return {type:'thuyen-studio-browser-draft',version:1,disclaimer:'Dữ liệu nháp do người dùng xác nhận; không phải gói spec đã khóa của backend.',project:{title:p.title,series:p.series,format:p.format,budgetCredits:p.budget},research:p.research,source:p.source,script:p.script,characters:p.characters,scenes:p.scenes.map(({title,duration,prompt,dialogue,note,decision})=>({title,duration,prompt,dialogue,note,decision})),handoffNote:p.handoffNote,completed:p.completed};}
export function scenePrompt(p,s){return [`PROJECT: ${p.series} — ${p.title}`,`SHOT: ${s.title}`,`FORMAT: ${p.format}, ${s.duration} seconds`,s.prompt,`Vietnamese dialogue: ${s.dialogue||'No dialogue'}`,'Preserve consistent character appearance and props. Do not add subtitles or music unless separately provided.'].join('\n');}
