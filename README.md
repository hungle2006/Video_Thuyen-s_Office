# Thuyen’s Office — AI Video Factory

Bản khung MVP (v0.1) cho xưởng video ngắn AI hướng đến TikTok Việt Nam. Đây là ứng dụng quản lý quy trình chạy cục bộ bằng Node.js, **chưa tự tạo video và chưa kết nối TikTok**.

## Chạy thử

Yêu cầu Node.js 20 trở lên. Không cần cài dependency.

```sh
npm start
# Mở http://127.0.0.1:3000
npm test
```

Có thể chạy `npm run dev` để tự tải lại server khi sửa mã.
Dữ liệu lưu ở `data/state.json` (không commit). Có thể cấu hình PORT, HOST, DATA_DIR qua biến môi trường. Mặc định chỉ bind localhost; **không deploy công khai** vì chưa có đăng nhập.

## Có gì trong MVP?

- Dashboard, quản lý xu hướng có nguồn và điểm đánh giá thủ công.
- Quản lý dự án theo 11 công đoạn; ghi nhận kết quả, kiểm tra và duyệt.
- 12 vai trò nhân viên với nhiệm vụ lấy từ trạng thái dự án.
- Lưu JSON cục bộ, REST API, kiểm thử domain.
- Giao diện tiếng Việt responsive, không có số liệu giả.

## Lộ trình phát triển

1. PostgreSQL + xác thực người dùng + phân quyền.
2. Trend ingestion từ nguồn được phép; lưu dữ liệu nguồn và lịch sử tăng trưởng.
3. Worker queue, provider adapter và Model Router, ngân sách, retry theo cảnh.
4. Quản lý storyboard, asset, tệp video, render FFmpeg, phụ đề, kiểm tra media.
5. Duyệt video, xuất gói đăng TikTok; tích hợp chính thức nếu đáp ứng điều kiện.
6. Analytics, thử nghiệm nội dung, vòng lặp cải thiện; văn phòng 3D đồng bộ task.

Xem [thiết kế kiến trúc](docs/architecture.md) để xây dựng các phần tiếp theo.

## V3 — MCP + image-first production exchange

See [V3 architecture and deployment gaps](docs/v3-architecture.md). The existing dashboard remains; open http://127.0.0.1:3000/v3 for the owner console.

```sh
# Use distinct random tokens; keep them private and never commit them.
export MCP_TOKEN="$(openssl rand -hex 32)"
export OWNER_TOKEN="$(openssl rand -hex 32)"
npm start
```

Configure a local MCP client with URL http://127.0.0.1:3000/mcp and Authorization: Bearer <MCP_TOKEN>. Local-only, no OAuth or remote ChatGPT installation yet.

Call create_episode with title, series, script, budgetCredits, optional budgetUsdMicros, and shots [{duration,prompt,acceptance}]. Owner console: upload JPEGs, select references per shot and approve spec. MCP export_production_package returns the brief for the external factory. Upload the returned MP4 via console. Call inspect_video, poll get_job_status and get_keyframe for actual image evidence. Submit save_quality_review, then owner approves the reviewed shot. After all shots are approved, call assemble_video and poll; download and approve the assembled clip. See integration test for exact requests. No music, narration or video generation is performed by the server.

FFmpeg and FFprobe required. npm test includes a real media integration test. Local single-owner prototype, NOT production-ready cloud deployment.
