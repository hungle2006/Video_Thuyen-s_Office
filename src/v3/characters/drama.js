// Typed, original, family-safe serial microdrama planning; no network or publishing.
import {requireThat} from '../core.js';
import {digest} from '../production.js';
import {verifyCharacterPack} from './pack.js';
const templates=Object.freeze([
 {id:'goose-misunderstood',family:'animal',title:'Chú ngỗng bị hiểu lầm',cast:['goose','apple','cup'],
  premise:'Gạo bị nghi lấy trộm trái cây ở chợ trong khi đang tìm thuốc cho em.',
  beats:[
   {role:'hook',action:'Gạo bị chặn trước quầy hàng; Táo Nhỏ nhìn chiếc giỏ trống.',dialogue:'Táo Nhỏ: Chính cậu đã lấy giỏ trái cây à?',emotion:'ngỡ ngàng'},
   {role:'goal',action:'Gạo cho thấy chiếc giỏ rỗng và vội nhìn về nhà.',dialogue:'Gạo: Mình chỉ muốn tìm thuốc cho em thôi!',emotion:'lo lắng'},
   {role:'conflict',action:'Táo Nhỏ nghi ngờ; Bác Tách tiến đến với mẩu giấy rơi.',dialogue:'Táo Nhỏ: Nhưng giỏ biến mất đúng lúc cậu tới.',emotion:'căng thẳng'},
   {role:'choice',action:'Gạo vẫn giúp Táo Nhỏ nhặt những quả rơi dù bị trách.',dialogue:'Gạo: Cậu cứ kiểm tra đi. Mình sẽ giúp.',emotion:'kiên định'},
   {role:'payoff',action:'Bác Tách chỉ ra dấu xe kéo trên mẩu giấy; Táo Nhỏ xin lỗi.',dialogue:'Bác Tách: Giỏ được chuyển đi trước khi Gạo đến!',emotion:'nhẹ nhõm'},
   {role:'hook-next',action:'Cả ba nhìn thấy một dấu bánh xe dẫn vào cánh cổng khóa.',dialogue:'Táo Nhỏ: Vậy ai đã khóa cổng?',emotion:'bí ẩn'}
  ],endingIntent:'Cánh cổng khóa và dấu bánh xe mở ra bí ẩn tập sau.'},
 {id:'apple-false-letter',family:'fruit',title:'Lá thư bị tráo',cast:['apple','cup','goose'],
  premise:'Táo Nhỏ bị loại khỏi hội chợ vì lá thư dự thi bị thay thế.',
  beats:[
   {role:'hook',action:'Táo Nhỏ đọc tờ giấy từ chối, bất ngờ đánh rơi chiếc giỏ.',dialogue:'Táo Nhỏ: Sao họ lại nói mình gian lận?',emotion:'sốc'},
   {role:'goal',action:'Táo Nhỏ muốn tìm lại lá thư gốc.',dialogue:'Táo Nhỏ: Mình đã chuẩn bị cả tuần!',emotion:'buồn'},
   {role:'conflict',action:'Gạo mang tới phong bì giống hệt, nhưng con dấu khác màu.',dialogue:'Gạo: Lá thư cậu gửi có dấu xanh mà.',emotion:'nghi ngờ'},
   {role:'choice',action:'Bác Tách khuyên cả hai đối chiếu sổ giao hàng thay vì buộc tội.',dialogue:'Bác Tách: Tìm sự thật trước, đừng trách ai vội.',emotion:'bình tĩnh'},
   {role:'payoff',action:'Cả ba tìm lại lá thư gốc dưới khay thư.',dialogue:'Táo Nhỏ: Đúng rồi! Đây mới là thư của mình.',emotion:'vỡ òa'},
   {role:'hook-next',action:'Ở mặt sau phong bì xuất hiện một ký hiệu lạ.',dialogue:'Gạo: Khoan... ký hiệu này là của ai?',emotion:'bí ẩn'}
  ],endingIntent:'Ký hiệu lạ trên phong bì nối sang tập kế tiếp.'},
 {id:'cup-secret-crack',family:'object',title:'Vết nứt bí mật của Bác Tách',cast:['cup','goose','apple'],
  premise:'Bác Tách giấu vết nứt để tiếp tục làm việc, khiến hai bạn hiểu lầm.',
  beats:[
   {role:'hook',action:'Một giọt nước rơi từ đáy tách; Bác Tách cố che đi.',dialogue:'Bác Tách: Không có gì đâu!',emotion:'bối rối'},
   {role:'goal',action:'Gạo muốn giúp Bác Tách trước giờ mở quầy.',dialogue:'Gạo: Bác cho cháu xem nào.',emotion:'quan tâm'},
   {role:'conflict',action:'Táo Nhỏ nghĩ Bác Tách không tin tưởng mình.',dialogue:'Táo Nhỏ: Sao bác cứ tránh tụi cháu?',emotion:'tổn thương'},
   {role:'choice',action:'Bác Tách quyết định nói thật về vết nứt.',dialogue:'Bác Tách: Bác chỉ sợ trở thành gánh nặng.',emotion:'thành thật'},
   {role:'payoff',action:'Hai bạn cùng đặt Bác Tách lên đệm mềm và dán nhãn sửa chữa.',dialogue:'Táo Nhỏ: Bạn bè giúp nhau mà!',emotion:'ấm áp'},
   {role:'hook-next',action:'Bên dưới đệm lộ ra một chiếc chìa khóa cũ.',dialogue:'Gạo: Chìa khóa này mở cửa nào nhỉ?',emotion:'tò mò'}
  ],endingIntent:'Chiếc chìa khóa cũ dẫn tới căn phòng mới.'}
]);
export const dramaCatalog=()=>templates.map(({id,family,title,cast,premise})=>({id,family,title,cast,premise}));
export function dramaClarify(brief={}){
 requireThat(brief&&typeof brief==='object'&&!Array.isArray(brief)&&Object.keys(brief).every(k=>['templateId','durationSeconds','language','audience'].includes(k)),'Invalid drama brief');
 const missing=[];
 if(brief.templateId===undefined)missing.push({field:'templateId',question:'Chọn mẫu drama?',options:dramaCatalog().map(x=>x.id)});
 else requireThat(templates.some(t=>t.id===brief.templateId),'Unknown drama template');
 if(brief.durationSeconds===undefined)missing.push({field:'durationSeconds',question:'Số giây mỗi tập?',options:[30,36,45]});
 else requireThat(Number.isInteger(brief.durationSeconds)&&brief.durationSeconds>=30&&brief.durationSeconds<=45,'Episode must be 30–45 seconds');
 if(brief.language===undefined)missing.push({field:'language',question:'Ngôn ngữ thoại?',options:['vi']});
 else requireThat(brief.language==='vi','Vietnamese authored templates only');
 if(brief.audience===undefined)missing.push({field:'audience',question:'Đối tượng?',options:['family']});
 else requireThat(brief.audience==='family','Family-friendly pilot required');
 return {originalBrief:structuredClone(brief),missing,ready:missing.length===0,approval:false};
}
function durations(total){
 const first=[3,5,6,6,6];let out=first.map(x=>Math.max(3,Math.round(x*total/36)));out.push(total-out.reduce((a,b)=>a+b,0));
 requireThat(out.every(x=>x>=3),'Invalid drama scene timing');return out;
}
export async function dramaPlan(project,brief){
 const clarification=dramaClarify(brief);if(!clarification.ready)return clarification;
 const art=await verifyCharacterPack(),t=templates.find(x=>x.id===brief.templateId),ds=durations(brief.durationSeconds);
 const beats=t.beats.map((b,i)=>({...b,durationSeconds:ds[i],shot:i+1,cast:t.cast,dialogueStatus:'authored_text_only'}));
 const seriesPlan={title:t.title,synopsis:t.premise,script:beats.map(b=>b.dialogue).join('\n'),shots:beats.map(b=>({duration:b.durationSeconds,prompt:b.action+'; emotion: '+b.emotion+'; '+b.dialogue,acceptance:'Show the acting beat and consistent character identity; dialogue is a draft.'})),endingIntent:t.endingIntent};
 const payload={schemaVersion:1,projectId:project.id,characterPackSha256:art.manifestSha256,brief:clarification.originalBrief,beats,seriesPlan,budgetUsdMicros:0,externalProviders:false,lipSyncEnabled:false};
 return {payload,sha256:digest(payload),approved:false,executionAuthorized:false,ready:true};
}
export const isCharacterAction=x=>['character_catalog','character_verify','drama_catalog','drama_clarify','drama_plan'].includes(x);
export async function characterAction(project,a){
 requireThat(isCharacterAction(a.action)&&Object.keys(a).every(k=>['action','projectId','dramaBrief'].includes(k)),'Unsupported character action');
 if(a.action==='character_catalog'||a.action==='character_verify')return verifyCharacterPack();
 if(a.action==='drama_catalog')return {templates:dramaCatalog(),language:'vi',audience:'family'};
 if(a.action==='drama_clarify')return dramaClarify(a.dramaBrief);
 return dramaPlan(project,a.dramaBrief);
}
