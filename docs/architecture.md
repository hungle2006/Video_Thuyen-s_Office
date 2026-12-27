# Kiến trúc AI Video Factory

## Phân tách trách nhiệm
- Web: dashboard, trend radar, dự án, người duyệt, trạng thái 12 vai trò.
- Core domain: xu hướng, scoring, dự án, chuyển trạng thái và lịch sử.
- Storage hiện tại: JSON cục bộ, ghi tuần tự và thay file nguyên tử; không hỗ trợ multi-process.
- Tương lai: API có auth/RBAC, Firestore Spark, Cloudflare Queue, worker xử lý theo từng cảnh và object storage.

## API MVP
- GET /api/health — kiểm tra server.
- GET /api/state — dữ liệu, vai trò, công đoạn, trọng số.
- POST /api/trends — title, source (URL), evidence, region, metrics (7 chỉ số 0–100).
- POST /api/projects — title, channel, trendId (tùy chọn), duration.
- POST /api/projects/:id/advance — expectedStage, evidence, checks.
- QA cần quality=true. Approval cần rights, aiLabel, humanApproved đều true. Ready chỉ là trạng thái quản lý, không xác minh media và không đồng nghĩa đã đăng.

## Thiết kế nâng cấp worker (chưa triển khai)
Job: id, projectId, sceneId, stage, provider, idempotencyKey, status, attempts, budget, providerJobId, input, output, timestamps.
Adapter: estimate(input), submit(input), poll(providerJobId), cancel(providerJobId).
Trạng thái job: queued, running, succeeded, failed, cancelled; retry có backoff và giới hạn chi phí.
Lưu lịch sử prompt/model/version, asset quyền sử dụng, thông số media và kết quả kiểm định. Không gửi secret ở frontend, không commit API key.

Dòng xử lý: Trend → Concept → Script → Storyboard → Assets → Render → Audio → Edit → QA → Approval → Ready. Lỗi tại cảnh nào chỉ xử lý lại cảnh đó. Không đánh dấu thành công khi chưa có output thật. Dashboard hiện trạng thái dựa trên task lưu thực tế, thay vì mô phỏng agent hoạt động.

## Research và phân phối
- Trend Radar: https://ads.tiktok.com/creative/creativeCenter/trends?region=VN
- Creator Search Insights: https://newsroom.tiktok.com/creator-search-insights/?lang=en
- Chính sách tích hợp: https://developers.tiktok.com/docs/en/content-sharing-guidelines
- API analytics video: https://developers.tiktok.com/docs/en/tiktok-api-v2-video-query
- Chỉ thu thập dữ liệu có quyền sử dụng. Research API không mặc định khả dụng cho mục đích thương mại. Công cụ nội bộ không mặc định đủ điều kiện Direct Post; xuất gói đăng thủ công là bước đầu.
- Không sao chép format hoặc tài nguyên được bảo hộ; kiểm chứng nội dung thực tế và gắn nhãn AI khi cần.
- Chỉ số ưu tiên là giả thuyết đánh giá nội bộ; không cam kết viral. Báo cáo analytics phải phân biệt dữ liệu chính thức, dữ liệu nhập và dữ liệu thiếu.
