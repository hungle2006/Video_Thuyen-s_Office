// Original Office taxonomy; no OpenMontage code or manifests are imported.
const profiles = [
 ['story-short','Truyện ngắn nhiều cảnh','Kịch bản theo nhịp, hồ sơ nhân vật, cảnh nối tiếp','manual_clips'],
 ['explain','Giải thích kiến thức','Nguồn dẫn, ví dụ, chữ trên màn hình','manual_clips'],
 ['documentary','Phim tài liệu','Tư liệu có xuất xứ; không giả làm footage thật','licensed_clips'],
 ['trailer','Trailer điện ảnh','Nhịp mở, diễn biến, cao trào, kết thúc','manual_clips'],
 ['product','Giới thiệu sản phẩm','Đặc điểm kiểm chứng, nhận diện và CTA','manual_clips'],
 ['motion-design','Đồ họa chuyển động','Hình, chữ, biểu đồ và nhịp chuyển','manual_clips'],
 ['character','Hoạt hình nhân vật','Khóa ngoại hình, bối cảnh và giọng','manual_clips'],
 ['presenter','Người dẫn chuyện','Lời thoại và bố cục người dẫn','manual_clips'],
 ['interview','Phỏng vấn','Câu hỏi, lời nói đúng ngữ cảnh','licensed_clips'],
 ['highlights','Cắt video nổi bật','Đoạn nguồn, timecode và nội dung nguyên gốc','licensed_clips'],
 ['tutorial','Hướng dẫn màn hình','Các bước và hình ảnh thao tác đã được duyệt','licensed_clips'],
 ['localize','Bản địa hóa','Bản dịch, phụ đề, thuật ngữ và kiểm tra nghĩa','licensed_clips'],
];
export const catalog=Object.freeze(profiles.map(([id,label,focus,lane])=>Object.freeze({id,label,focus,lane,aspectRatio:'9:16',maxDurationSeconds:600,automaticGeneration:false,automaticPublication:false})));
export const profile=id=>catalog.find(p=>p.id===id);
export const stages=Object.freeze(['brief','storyboard','rights','review','render','delivery']);
