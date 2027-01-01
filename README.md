# Thuyen’s Office — AI Video Factory

Xưởng sản xuất phim AI hướng đến video ngắn và series. Bản hiện tại là
Studio local Node.js/FFmpeg có quản lý sản xuất, duyệt cảnh, hậu kỳ và lưu
trữ riêng. Public Studio chỉ là bản nháp tĩnh; cloud MCP chỉ có hai công cụ
đọc trong mã nguồn, chưa đồng nghĩa với nghiệm thu triển khai. Google
Flow/Modal nhận gói công việc thủ công; không tự gọi model hay đăng TikTok.

**Bắt đầu ở một nơi:** [bản đồ dự án và quy trình bảo trì](docs/project-map.md)
liệt kê các module, giao diện, dữ liệu, skill, kiểm thử và ranh giới tích hợp.
Chạy `npm run inventory` để lấy chỉ mục JSON trực tiếp từ các danh mục mã nguồn
(đọc tệp trong repo, không đọc dữ liệu riêng, không gọi mạng).

Bộ [OSS film toolkit](docs/oss-film-toolkit.md) bổ sung QA media offline,
xuất timeline OTIO và adapter khẩu hình Rhubarb tùy chọn. Đọc [skill](skills/film-production-oss/SKILL.md) trước khi dùng.

Các mục ghi phiên bản dưới đây là lịch sử cải tiến, không phải các ứng dụng
độc lập cần cài thêm.

## Chạy thử

Yêu cầu Node.js 20 trở lên. Không cần cài dependency.

```sh
npm start
# Mở http://127.0.0.1:3000
npm test
```

Có thể chạy `npm run dev` để tự tải lại server khi sửa mã.
Dữ liệu lưu ở `data/state.json` (không commit). Có thể cấu hình PORT, HOST, DATA_DIR qua biến môi trường. Mặc định chỉ bind localhost; **không deploy công khai** vì chưa có đăng nhập.

## Nền tảng MVP (giữ tương thích)

- Dashboard, quản lý xu hướng có nguồn và điểm đánh giá thủ công.
- Quản lý dự án theo 11 công đoạn; ghi nhận kết quả, kiểm tra và duyệt.
- 12 vai trò nhân viên với nhiệm vụ lấy từ trạng thái dự án.
- Lưu JSON cục bộ, REST API, kiểm thử domain.
- Giao diện tiếng Việt responsive, không có số liệu giả.

## Lộ trình phát triển

1. Firebase Firestore Spark + xác thực người dùng + phân quyền.
2. Trend ingestion từ nguồn được phép; lưu dữ liệu nguồn và lịch sử tăng trưởng.
3. Worker queue, provider adapter và Model Router, ngân sách, retry theo cảnh.
4. Quản lý storyboard, asset, tệp video, render FFmpeg, phụ đề, kiểm tra media.
5. Duyệt video, xuất gói đăng TikTok; tích hợp chính thức nếu đáp ứng điều kiện.
6. Analytics, thử nghiệm nội dung, vòng lặp cải thiện; văn phòng 3D đồng bộ task.

Xem [thiết kế kiến trúc](docs/architecture.md) để xây dựng các phần tiếp theo.

## Bộ công thức sản xuất phim tái sử dụng

Bắt đầu tại [skill dựng phim nhiều tập](skills/film-production-recipes/SKILL.md)
và [hướng dẫn công thức sản xuất](docs/production-recipes.md): cốt truyện,
chuyển động 2D/3D, diễn xuất, phối hợp Flow/Modal, kiểm tra khẩu hình và lồng
tiếng, phụ đề, đóng gói và phục hồi kết quả. Mã kiểm tra độc lập không tự gọi
provider, tiêu tiền, công nhận chất lượng nghệ thuật hoặc xuất bản. Kịch bản,
âm thanh, clip, thông tin tài khoản và dữ liệu render thật vẫn lưu riêng.

Khi sửa hoặc tiếp tục một tập, đọc thêm [sổ tay ghi nhớ cải tiến và sửa lỗi phim v1.0](docs/production-revision-playbook.md): nguyên nhân lỗi, phương án sửa nhỏ nhất, kiểm định trước/sau, điều kiện phát tín hiệu hoàn thành và mẫu hồ sơ riêng tư để AI khác tiếp tục đúng phiên bản.

```sh
node scripts/production-recipes.mjs --list
node scripts/production-recipes.mjs dialogue-edit
```

Chỉ mục JSON của các công thức được kiểm tra bằng mã và không tự thực thi công việc.
Trước khi dựng cảnh kinh dị mới, dùng [skill reuse-first](skills/horror-reuse-first/SKILL.md):
`npm run reuse-first -- PRIVATE_PLAN.json` là công cụ quyết định thuần túy,
không tải model hoặc tự dispatch. Giữ kế hoạch và kết quả trong kho riêng.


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

## V3.1 — verified local P0 hardening

This is still **local-only**, not a public remote MCP deployment. When V3 tokens
are set, the legacy dashboard also requires the owner token (entered in memory,
not persisted). Both distinct tokens are required; no-token manual mode remains
available on localhost. Set environment variables through the shell or your
private process manager; the example file contains no credentials.

- One MCP endpoint, 23 typed tools; existing 11 retained. Optional
  `MCP_PROJECT_IDS` (comma-separated existing project UUIDs) and
  `MCP_TOOL_SCOPES` (read,memory,production,jobs) narrow the local AI token.
  Scope filtering includes indirect asset and job lookups.
- `list_projects` and `get_project_context` provide cross-episode memory.
  Character profile updates require `expectedVersion`; old versions remain
  available. Optional `requestId` on new episode, memory and character writes
  allows exact idempotent retry without duplicate records.
- Owner console now previews the complete spec and freezes its SHA-256 on
  approval. Existing old approvals without an immutable snapshot must be
  re-reviewed with the explicit **Duyệt lại spec cũ để khóa gói** action;
  never assume the earlier approval covered a version that was not recorded.
  For API clients: POST `/api/v3/owner/preview_spec` with episodeId/references,
  then POST the returned mode (approve_spec or reseal_spec) with confirmed=true,
  the same inputs and expectedSha256. The server rejects stale previews.
- Reference images must actually decode as JPEG; media is SHA-256 verified on
  reads, package verification and worker inputs. Uploads can supply
  `X-Content-SHA256`. Generated output and frames also have integrity receipts.
  The local quota is configurable; it is not a filesystem reservation.
- MCP local JSON response transport uses request IDs, bounded request bodies,
  rate/concurrency limits, and explicit Content-Type/protocol checks.
  It is **not OAuth**; do not expose it or the legacy API directly to the web.
- `get_worker_health` runs actual FFmpeg/FFprobe version checks; no fake cloud
  worker status. Current review and compare tools do not infer visual quality
  or lip-sync, and no provider/model is called.

See [audit, tool inventory, and test evidence](docs/v3-audit.md),
[engineering governance](docs/engineering-governance.md), and
[cloud database design and deployment gates](docs/cloud-data-model.md).

### Cloud staging candidate
The independent cloud modules provide a two-tool OAuth read gateway, tenant
Firebase Firestore schema, private R2 storage and fenced queue/job foundation. The
existing local 23-tool MCP is unchanged. They **do not mean this repository
has a deployed cloud connector**. See
[cloud staging runbook](docs/cloud-staging-runbook.md) and
[OAuth gateway requirements](docs/cloud-oauth-gateway.md). Live Firestore/R2/
Queue/ChatGPT tests require authorized isolated staging, verified account
limits, and actual keyless identity configured separately from secret bindings.
See [Firestore rules](docs/firestore-schema.md) and [keyless identity setup](docs/firestore-keyless-identity.md).

## V3.4 — tổ chức lại mã và vận hành

- Giữ nguyên **23 công cụ MCP local**, endpoint và dữ liệu hiện có.
- Tách gateway, tool catalog/service, owner API, media API, quota, worker và
  atomic JSON store. [Sơ đồ mã nguồn và hướng dẫn bảo trì](docs/maintainers.md).
- Kiểm tra SHA-256 của cảnh, evidence frame và bản master trước khi duyệt.
- Chủ sở hữu có thể retry job chết có giới hạn; worker chờ FFmpeg thay vì
  tự tiêu hao số lần retry khi thiếu công cụ.
- `npm run check` kiểm tra syntax toàn repo; `npm run preflight` kiểm tra
  Node/FFmpeg/config và báo tình trạng gcloud, không in credentials.
- Cloud gateway được chuẩn bị để dùng lại JWKS cache trong isolate; không
  đổi chính sách read-only, OAuth hay keyless. Không tự mở public route.

Xem [báo cáo staging](docs/staging-deployment-status.md) về các bước đã thực
hiện và các điều kiện còn phải nghiệm thu. Local vẫn là đường sản xuất chính
cho đến khi remote OAuth / IAM / R2 / Queue có bằng chứng nghiệm thu thực tế.

## V3.5 — Studio planning và dựng clip offline

12 loại kế hoạch video, timeline từng cảnh, phụ đề SRT, xác nhận quyền nguồn
trên từng phiên bản, dựng clip từ ảnh đã duyệt bằng FFmpeg, kiểm tra âm lượng
và xuất hồ sơ bàn giao có SHA-256. Giữ nguyên 23 MCP tools (thêm tùy chọn
`pipelineId` khi tạo tập), Firebase/R2/Queue và các cổng duyệt. Không tự gọi
model, tải stock, sinh nhạc hay đăng video. Xem [đối chiếu OpenMontage và hướng
dẫn đầy đủ](docs/openmontage-inspired-v35.md).

## V3.6 — Factory Specify / Clarify

Mở `/factory` bằng owner token. Một bộ điều phối kế hoạch chung cho Dot và xưởng:
10 repo tham khảo, yêu cầu thiếu được làm rõ, nguồn có ghi chú và chỉ số tự báo
cáo, kế hoạch theo nhánh video/podcast/social, duyệt hash và nối vào tập phim.
23 công cụ MCP cũ giữ nguyên nghĩa, thêm `factory_workspace` (chỉ lập kế hoạch
và lưu nguồn trong project, không thực thi model). Đọc [Specify/Clarify và
đối chiếu 10 repo](docs/factory-v36-specify-clarify.md).

## V3.7 — Series Studio: truyện hoạt hình nhiều tập

Mở `/series` để duyệt bible, phiên bản nhân vật, kịch bản từng tập và mốc kết
thúc. `factory_workspace` hỗ trợ hành động series; `create_episode` gắn
`seriesPlanId` đã duyệt. Tập sau nhận world state và hook đã chốt từ master
tập trước. Pilot Miko/Luna kiểm tra hai tập thật qua FFmpeg, dạng animatic
không thoại/nhạc, không gọi model ngoài. Xem [Series Studio](docs/serial-animation-v37.md).

## V3.8 — Art Studio 3D

Mở `/art` để xem hai robot nguyên bản Miko/Luna, 3 góc nhìn, 6 biểu cảm và
 tải GLB có hệ khớp. MCP `factory_workspace` hỗ trợ `art_catalog` / `art_verify`,
series bible có thể khóa `artPackSha256` đã xác minh. Blender Cycles CPU,
không gọi provider trả phí; bản mẫu chưa phải video diễn xuất hoàn chỉnh.
Xem [Art Studio 3D](docs/art-studio-v38.md).

### V3.8.1 — Cinematic art proposal (V2)
The editable, original Miko & Luna robots now have richer materials, face controls and hand details, with a new cinematic workshop. The Art Studio selector shows V1 and V2 independently: existing V1 hashes remain unchanged, and V2 must be explicitly pinned and reviewed. [Build and review notes](docs/art-studio-v381.md).

## V3.9 — Animation Studio
Original 15-second Miko & Luna V2 animation with actual rigid joint keyframes, four cameras and an editable Blender scene. Review the output at `/animation`, or reproduce locally with the bounded CPU renderer. [Animation Engine](docs/animation-engine-v39.md).

### V3.9.1 — Cinematic refinement
Native 24 fps, improved wrist and foot placement, original V2 assets, and CPU OIDN denoising. Both scene revisions remain available in Animation Studio; [quality refinement notes](docs/animation-cinematic-v391.md).

## Character & Drama Studio (V4.0)
Original articulated animal, fruit and household-object prototypes; six-beat Vietnamese 30–45 second drama templates and hash-pinned series planning. [Character & Drama Studio](docs/character-drama-v40.md).

## V4.1 — Hybrid reference-first cinematic drama (local draft)

The original articulated Blender kits remain available as technical references.
For cinematic drama, the new project-scoped `factory_workspace` actions
`hybrid_catalog`, `hybrid_clarify`, and `hybrid_plan` author a timed,
model-neutral shot package from verified, private reference images. Start with
the 33-second Vietnamese Chợ tí hon pilot or provide a custom 3–8-shot story.
The output is **not a generated video**, does not execute a provider, and
does not approve a series or a shot. See [reference-first workflow](docs/hybrid-reference-first.md).

## V4.2 — Xưởng hợp nhất, chạy độc lập không cần MCP

```sh
npm run start:local
# Open http://127.0.0.1:3000/v3
```

The private local terminal generates an ephemeral owner token if one is not
configured. Enter that token in the UI; the local MCP route is disabled and
no remote connector is enabled. Do not run this command in public CI logs,
expose the localhost server or share the token. Existing `npm start` and
the separate authenticated MCP path remain compatible.

Create episodes and character profiles, import references, review and seal
the specification, upload external clips or render still-motion clips,
inspect and manually review scenes, assemble approved versions and download
the final master, SRT and delivery receipt directly from the Owner Studio.
Import one continuous PCM WAV dialogue track, optionally retain source
ambience at reduced gain. Actual speech generation and lip-sync are not
claimed; use authorized external production or owner-supplied voices.

See [integrated local studio runbook](docs/integrated-local-studio-v42.md)
for security boundaries, exact merge scope and open acceptance gates.
