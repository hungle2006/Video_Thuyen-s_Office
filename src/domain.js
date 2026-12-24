import { randomUUID } from 'node:crypto';

export const agents = [
  ['ceo','Giám đốc','Điều phối và ngân sách'],
  ['trend','Trend Hunter','Nghiên cứu xu hướng'],
  ['research','Researcher','Kiểm chứng nguồn'],
  ['creative','Creative Director','Phát triển ý tưởng'],
  ['script','Scriptwriter','Kịch bản và lời thoại'],
  ['story','Storyboard Artist','Phân cảnh và góc quay'],
  ['character','Character Designer','Nhân vật nhất quán'],
  ['video','Video Producer','Tạo cảnh video'],
  ['sound','Sound Engineer','Giọng nói và hiệu ứng'],
  ['editor','Video Editor','Dựng phim và phụ đề'],
  ['qa','Quality Inspector','Kiểm tra chất lượng'],
  ['growth','Growth Manager','Lịch đăng và hiệu suất']
].map(([id,name,role])=>({id,name,role}));

export const stages = [
  ['research','Nghiên cứu','trend'], ['concept','Ý tưởng','creative'],
  ['script','Kịch bản','script'], ['storyboard','Storyboard','story'],
  ['assets','Tài nguyên','character'], ['render','Tạo video','video'],
  ['audio','Âm thanh','sound'], ['edit','Dựng phim','editor'],
  ['qa','Kiểm định','qa'], ['approval','Duyệt','ceo'],
  ['ready','Sẵn sàng xuất bản','growth']
].map(([id,label,agentId])=>({id,label,agentId}));

export const weights = {
  velocity:25, retention:20, demand:15, originality:15, channelFit:10, affordability:10, freshness:5
};

export function scoreTrend(metrics) {
  if (!metrics || typeof metrics !== 'object') throw new Error('Thiếu chỉ số đánh giá');
  let score=0;
  for (const [key,weight] of Object.entries(weights)) {
    const value=metrics[key];
    if (typeof value!=='number' || !Number.isFinite(value) || value<0 || value>100) {
      throw new Error('Chỉ số '+key+' phải từ 0 đến 100');
    }
    score += value*weight/100;
  }
  return Math.round(score*10)/10;
}

function required(value,label,max=300) {
  if(typeof value!=='string'||!value.trim()||value.length>max) throw new Error(label+' không hợp lệ');
  return value.trim();
}

export function newTrend(input) {
  const source=required(input.source,'Nguồn',1000);
  if(!/^https?:\/\//i.test(source)) throw new Error('Nguồn phải là URL http/https');
  const url=new URL(source);
  if(!url.hostname) throw new Error('URL nguồn không hợp lệ');
  return {id:randomUUID(), title:required(input.title,'Tên xu hướng'),source,
    observedAt:new Date().toISOString(), region:required(input.region||'VN','Thị trường',20),
    metrics:{...input.metrics},score:scoreTrend(input.metrics),
    evidence:required(input.evidence,'Bằng chứng',2000), type:'manual'};
}

export function newProject(input, trends=[]) {
  const trendId=input.trendId||null;
  if(trendId&&!trends.some(t=>t.id===trendId)) throw new Error('Xu hướng không tồn tại');
  return {id:randomUUID(),title:required(input.title,'Tên video'),channel:required(input.channel,'Kênh'),
    trendId, stage:'research', status:'active',createdAt:new Date().toISOString(),history:[],
    format:'9:16',duration: Number.isInteger(input.duration)&&input.duration>=5&&input.duration<=180?input.duration:30};
}

export function advanceProject(project,input) {
  if(project.status!=='active') throw new Error('Dự án không còn ở trạng thái sản xuất');
  if(input.expectedStage!==project.stage) throw new Error('Trạng thái đã thay đổi, vui lòng tải lại');
  const current=stages.findIndex(s=>s.id===project.stage);
  if(current<0||current>=stages.length-1) throw new Error('Công đoạn không hợp lệ');
  const evidence=required(input.evidence,'Kết quả công đoạn',4000);
  if(project.stage==='qa' && input.checks?.quality!==true) throw new Error('Cần xác nhận kiểm định chất lượng');
  if(project.stage==='approval' && !(input.checks?.rights===true&&input.checks?.aiLabel===true&&input.checks?.humanApproved===true))
    throw new Error('Cần duyệt thủ công, xác nhận quyền sử dụng và nhãn AI');
  const next=stages[current+1].id;
  return {...project,stage:next,status:next==='ready'?'ready':'active',history:[...project.history,
    {stage:project.stage,evidence,checks:input.checks||{},completedAt:new Date().toISOString(),mode:'manual'}]};
}

export function agentStatus(projects) {
  return agents.map(agent=>({...agent, tasks:projects.filter(p=>p.status==='active'&&stages.find(s=>s.id===p.stage)?.agentId===agent.id).map(p=>({id:p.id,title:p.title}))}));
}
