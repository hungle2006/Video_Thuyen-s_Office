// Stable, shareable task URLs. No task navigation changes production state.
import {TITLES} from './studio-model.js';

export const TASKS = Object.freeze({
  projects: [['list','Danh sách'],['details','Thông tin dự án']],
  research: [['brief','Ý tưởng & nguồn'],['agent','Giao nghiên cứu'],['confirm','Xác nhận']],
  script: [['edit','Viết kịch bản'],['handoff','Rà soát & sao chép'],['confirm','Xác nhận']],
  storyboard: [['scenes','Cảnh & lời thoại'],['confirm','Xác nhận']],
  characters: [['profiles','Hồ sơ nhân vật'],['reference','Ảnh tham chiếu']],
  assets: [['images','Hình ảnh'],['videos','Video']],
  handoff: [['package','Gói sản xuất'],['steps','Hướng dẫn bàn giao'],['confirm','Xác nhận']],
  review: [['clips','Kiểm định clip'],['confirm','Xác nhận']],
  delivery: [['timeline','Timeline & phụ đề'],['export','Xuất video'],['confirm','Xác nhận']],
  agents: [['assign','Chọn mô hình'],['briefs','Giao nhiệm vụ']],
  connections: [['providers','AI & Flow'],['owner','Owner Studio']],
  settings: [['backup','Sao lưu'],['reset','Đặt lại']]
});

export const defaultTask = route => TASKS[route]?.[0]?.[0] || '';
export function validRoute(route) { return Object.hasOwn(TITLES, route); }
export function validTask(route, task) {
  return validRoute(route) && (TASKS[route]?.some(([id])=>id===task) || (route==='overview' && task===''));
}
export function taskHash(route, task=defaultTask(route)) {
  if (!validRoute(route)) return '#overview';
  return '#'+route+(validTask(route,task)&&task?'/'+task:'');
}
export function parseRoute(hash='') {
  const [route,task,...rest]=hash.replace(/^#/,'').split('/');
  if (!validRoute(route)) return {route:'overview',task:''};
  return {route,task:!rest.length&&validTask(route,task)?task:defaultTask(route)};
}
export function taskLabel(route,task) {
  return TASKS[route]?.find(([id])=>id===task)?.[1] || '';
}

// The start screen is an entry/scroll destination, not a new production task.
export function resolveStudioLocation(hash='') {
  if (hash==='' || hash==='#start') return {route:'overview',task:'',hash:'#start',atStart:true};
  const target=parseRoute(hash);
  return {...target,hash:taskHash(target.route,target.task),atStart:false};
}
