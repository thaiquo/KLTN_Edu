# Early project baselines - September 2026

These four source documents are kept here for historical context. Current behavior and decisions must be checked against `docs/PROJECT.md`, `docs/IMPLEMENTATION_STATUS.md`, domain baselines and current source. The source names and SHA-256 values below refer to the files immediately before consolidation.


<a id="source-01"></a>
## Source 01

Original file: `docs/EDUCONNECT_MASTER_SYSTEM_ARCHITECTURE_AND_WORKFLOW.md`; SHA-256: `949c54c99c27ef0cbe20c06cb6f48cb3801aa2e2bf46620e8f3d4d88a7456a79`.

# EduConnect — Tài liệu kiến trúc và workflow tổng hợp

> Bản đồng bộ với source ngày **2026-09-14**.  
> Tài liệu này là bản đọc liền mạch; khi cần trạng thái chi tiết, dùng [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md). Không dùng các tuyên bố “100%” cũ làm bằng chứng production readiness.

## 1. Bài toán và giải pháp

EduConnect kết nối Student–Tutor và quản lý toàn bộ chuỗi từ tìm kiếm, xét duyệt, lớp học, hợp đồng, ký quỹ đến payout/refund. Hệ thống kết hợp:

- xác thực/role và kiểm duyệt Tutor;
- marketplace lớp/gia sư;
- hợp đồng điện tử và chữ ký EIP-712;
- Smart Contract escrow dùng test USDC;
- buổi học, điểm danh độc lập, homework;
- settlement per Student và dispute có evidence;
- persistent notification/realtime;
- AI Matching là hướng phát triển, chưa có nghiệp vụ thật.

## 2. Kiến trúc

Kiến trúc chính thức: **Service-Based Architecture**.

```text
Web :5173 / Expo
        │ cookie HTTP + WebSocket
        ▼
API Gateway :8080
   ├─ Account :8081
   ├─ Learning :8082
   ├─ Contract :8083 ── Sepolia/S3/Gotenberg
   ├─ Notification + Chat :8084
   └─ AI skeleton :8085

PostgreSQL 16 | RabbitMQ 3.13 | Gotenberg 8
```

- REST cho request/response và một số internal integration.
- RabbitMQ cho các event Account/Learning/Notification đã nối.
- WebSocket cho account/learning invalidation, notification và chat push.
- PostgreSQL lưu business state; blockchain event xác nhận state tài chính.

## 3. Domain service

### Account Service

- Register, OTP verify/resend, login, refresh rotation, switch-role, logout, forgot/reset/change password.
- User/role/activeRole, Student/Tutor profile, wallet address.
- TutorApplication: `DRAFT → PENDING → APPROVED|REJECTED`; restricted Tutor vẫn sửa/nộp hồ sơ nhưng chỉ APPROVED dùng full teaching API.
- Avatar và Tutor identity document trên S3; Staff/Admin review.

### Learning Service

- Teaching catalog, Tutor subject registration/evidence/review, availability.
- Classroom, schedule, chapter, visibility/review, capacity.
- Enrollment: `PENDING → ACCEPTED → ENROLLED`; `ENROLLED` chỉ sau confirmed funding activation.
- Rolling ClassSession, independent SessionAttendance, meeting-link gate và homework.
- Startup/periodic scheduler và durable retry sang Contract.

### Contract Service

- Canonical terms snapshot/hash, agreement/acceptance, EIP-712 verify.
- DOCX bằng poi-tl; PDF bằng Gotenberg; artifact local/S3.
- Agreement registration, funding projection, escrow accounting.
- Durable blockchain transaction, receipt watcher, event cursor/processed event, outbox/recovery.
- Per-session settlement, dispute, evidence và Staff/Admin resolution.

### Notification Service

- Notification database, unread/list/read APIs, Rabbit consumers và `/ws/notifications`.
- Chat conversation/message database, participant authorization, REST và `/ws/chat`.
- Web Bell uses real APIs; Web Messages uses real chat REST/WebSocket for Student/Tutor, while mobile parity remains pending.

### AI Service

- Chỉ có service skeleton, Gateway route và health endpoint.
- Chưa có Qdrant, Spring AI, embedding, semantic search, recommendation hoặc chatbot.

## 4. Workflow Account/Tutor approval

1. User đăng ký và xác minh OTP.
2. Login cấp access/refresh HttpOnly cookies.
3. Tutor mới có application `DRAFT`.
4. Tutor tải CCCD hai mặt hoặc passport, cập nhật và submit → `PENDING`.
5. Staff/Admin approve/reject.
6. Chỉ `APPROVED` có full Tutor authority; event cập nhật projection ở Learning.

## 5. Workflow lớp và enrollment

1. Approved Tutor đăng ký chuyên môn và tạo classroom/lịch/chapter.
2. Lớp được review/publish; Guest/Student tìm kiếm bằng filter thường.
3. Student gửi enrollment request; Tutor accept giữ chỗ.
4. Contract được tạo cho đúng Student–Tutor–classroom.
5. Chỉ sau `AgreementFunded` confirmed, Contract gọi Learning chuyển request thành `ENROLLED` và tạo attendance rows cần thiết.

## 6. Workflow hợp đồng/ký quỹ

1. Contract Service snapshot điều khoản thành canonical JSON và Keccak-256 `termsHash`.
2. Tutor và Student ký cùng typed data `ClassContract` qua MetaMask; backend recover signer và đối chiếu ví.
3. Khi đủ chữ ký, backend queue registration on-chain và sinh DOCX/PDF artifact.
4. `AgreementRegistered` confirmed → `WAITING_PAYMENT`.
5. Student gọi USDC `approve`, sau đó bắt buộc gọi escrow `fundAgreement(bytes32)`.
6. `AgreementFunded` confirmed → local `ACTIVE`, escrow `LOCKED`, Learning `ENROLLED`.

Không tồn tại fallback chuyển USDC trực tiếp vào escrow. Raw transfer là lỗi nghiêm trọng vì token không gắn agreement.

## 7. Workflow session/attendance

1. Scheduler sinh session cuốn chiếu theo classroom schedule.
2. Tutor cập nhật classroom meeting link khi cần; các buổi đọc link mới.
3. Trong đúng khung giờ, Tutor tự “vào dạy”, từng Student tự “vào học”. Tutor không điểm danh hộ.
4. Student chỉ lấy meeting link và nội dung/file bài tập sau check-in.
5. Hết giờ, scheduler chốt:
   - cả hai có mặt: `BOTH_PRESENT`;
   - Tutor có mặt, Student vắng: `STUDENT_ABSENT_TUTOR_PRESENT`;
   - Tutor vắng: `TUTOR_ABSENT`, kể cả cả hai vắng.
6. Delivery worker gửi outcomes sang Contract và chỉ đánh dấu dispatched khi Contract acknowledge.

## 8. Workflow settlement

Mỗi Student có agreement riêng; tiền không gom theo lớp.

| Kết quả | Tutor | Platform | Student |
| --- | ---: | ---: | ---: |
| `BOTH_PRESENT` | 85% | 15% | 0% |
| `STUDENT_ABSENT_TUTOR_PRESENT` | 45% | 10% | hoàn 45% |
| `TUTOR_ABSENT` | 0% | 0% | hoàn 100% |

1. Backend queue `proposeSessionSettlement` cho từng agreement.
2. Confirmed proposal mở dispute deadline 24 giờ.
3. Không dispute: scheduler queue `finalizeSession` sau deadline.
4. `SessionSettled` confirmed mới ghi exact payout/refund, tx hash, terminal status và notification.

## 9. Workflow dispute

1. Student/Tutor thuộc agreement mở complaint trong proposal window; V1 chỉ `BOTH_PRESENT`.
2. Reason text bắt buộc; file tùy chọn, tối đa 50 MB, hỗ trợ ảnh/video/audio/tài liệu.
3. File lưu S3 theo agreement/session/role; DB lưu key/media type/SHA-256.
4. Khi dispute được xác nhận, chỉ settlement đó bị giữ.
5. Student-origin complaint được Tutor nhìn thấy và phản hồi trong 24 giờ.
6. Staff đúng reviewer/Admin xem hai phía. Có thể resolve khi Tutor phản hồi hoặc khi response deadline hết.
7. Không có hạn cuối arbitration; tiền giữ cho tới confirmed resolution.
8. Approve hoàn 100% Student; reject trả 85/15.

Student không xem Tutor-origin complaint hoặc Tutor-private response/evidence.

## 10. Security

- JWT stateless; browser access/refresh token trong HttpOnly cookie.
- Refresh token raw không lưu DB; DB lưu SHA-256 session hash và rotation/revocation state.
- CSRF token cookie + `X-XSRF-TOKEN` cho mutating request.
- Protected service tự validate cookie JWT; Gateway không phải nguồn danh tính.
- Contract authorization dùng `userId/email/activeRole/roles` từ signed token, không tin query/header identity từ browser.
- Staff scope theo reviewer; evidence stream sau object-level authorization và `nosniff`.
- Không commit JWT/AWS/RPC/private key/keystore password.

## 11. Resilience

- Idempotent transaction intent và processed blockchain event.
- Pessimistic locking/one-sender queue để giảm nonce collision.
- Preflight `eth_call` trước ký/broadcast.
- Same-signed-bytes rebroadcast khi outcome chưa rõ; không tạo payout logic thứ hai.
- Bounded retry cho lỗi chắc chắn trước broadcast.
- Startup/periodic catch-up cho past-due session, pending delivery và expired proposal.
- Dispute không bị auto-finalize.

Không có “blockchain tự chạy” khi backend tắt. Sau restart, worker xử lý bù từ state PostgreSQL/on-chain.

## 12. Bằng chứng và giới hạn

Đã có Sepolia evidence:

- funding agreement đúng qua `fundAgreement`;
- payout 0.6 USDC thành 0.51 Tutor + 0.09 Platform;
- refund `TUTOR_ABSENT` 0.6 USDC về Student.

Giới hạn:

- Solidity V1 dispute chỉ `BOTH_PRESENT`;
- bốn legacy raw-transfer agreement bị cách ly;
- một operator instance, một primary RPC;
- Web chat chưa nối backend;
- AI chưa triển khai;
- Mobile chưa tương đương Web;
- violation/support ticket và reporting đầy đủ chưa có.

## 13. Tài liệu chi tiết

- [PROJECT.md](../PROJECT.md)
- [ARCHITECTURE.md](../ARCHITECTURE.md)
- [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md)
- [BUSINESS_RULES.md](../BUSINESS_RULES.md)
- [AUTH_SECURITY.md](../AUTH_SECURITY.md)
- [API.md](../API.md)
- [BLOCKCHAIN.md](../BLOCKCHAIN.md)
- [AI_MATCHING.md](../AI_MATCHING.md)
- [session/EDUCONNECT_SESSION_IMPLEMENTATION_STATUS.md](../session/EDUCONNECT_SESSION_IMPLEMENTATION_STATUS.md)


<a id="source-02"></a>
## Source 02

Original file: `docs/architecture/SERVICE_BASED_EVENT_DRIVEN_ARCHITECTURE.md`; SHA-256: `0becb258a943d6251a920e86f7101b20fa126bf822ef39d1346c047741b76ee1`.

# EduConnect — Service-Based và Event-Driven Architecture

> Trạng thái: baseline được xác nhận, đối chiếu source ngày **2026-09-14**.  
> Bản tổng quát: [../ARCHITECTURE.md](../ARCHITECTURE.md).

## 1. Quyết định kiến trúc

EduConnect dùng **Service-Based Architecture** với sáu backend service theo macro business domain. Hệ thống chọn event-driven có chọn lọc; không mặc định mọi giao tiếp phải asynchronous và không gọi các skeleton/planned pattern là đã triển khai.

## 2. Service boundaries

| Service | Owner | Communication hiện có | Storage hiện có |
| --- | --- | --- | --- |
| Account | Identity/profile/Tutor application | REST, Feign, RabbitMQ, account WebSocket | PostgreSQL, S3 |
| Learning | Catalog/class/enrollment/session | REST, RabbitMQ, learning WebSocket, signed internal REST tới Contract | PostgreSQL |
| Contract | Agreement/document/escrow/dispute | REST, internal REST, Web3 RPC/event polling, DB outbox | PostgreSQL, S3/local artifact |
| Notification | Notification + chat | REST, RabbitMQ consumer, notification/chat WebSocket | PostgreSQL |
| AI | Future AI boundary | Health REST only | Không có AI/vector storage |
| Gateway | Edge routing/CORS | HTTP/WebSocket reverse proxy | Không có domain DB |

Gateway không xác minh JWT thay cho downstream service. Account/Learning/Contract/Notification tự đọc cookie JWT và áp dụng authorization.

## 3. Khi nào dùng REST/event

- REST: command cần phản hồi ngay, query authoritative, auth, CRUD và internal handoff có acknowledgement.
- RabbitMQ: event Account/Learning ảnh hưởng người khác/Notification; consumer phải idempotent.
- PostgreSQL outbox: Contract audit và durable state quanh blockchain transaction; không đồng nghĩa mọi outbox event đều publish RabbitMQ.
- Blockchain log polling: nguồn xác nhận trạng thái tài chính.
- WebSocket: báo thay đổi cho client online; sau đó client refetch REST.

Không có bằng chứng cho một Saga framework tổng quát. Các flow dài hiện được điều phối bằng state machine, scheduler, internal REST, outbox/transaction records và confirmed events.

## 4. State/idempotency patterns đã dùng

- Contract agreement/settlement/dispute/transaction có enum state và transition checks.
- Blockchain intent có unique idempotency key, sender serialization và pessimistic lock.
- Blockchain event deduplicate theo chain/transaction/log identity.
- Notification consumer deduplicate theo event/recipient.
- Learning chỉ đặt `settlementDispatched=true` sau Contract acknowledgement; failure được retry.
- Funding/session terminal state chỉ đổi từ confirmed escrow event.

## 5. Security boundary

- Browser auth: HttpOnly access/refresh cookies; CSRF token/header; downstream validation.
- Internal Learning → Contract: signed short-lived service JWT/scope.
- Operator private key: encrypted keystore trong Contract runtime; Student/Tutor private key không đi qua server.
- Chat hiện **không có E2EE** trong source; message content lưu PostgreSQL. Không được ghi là end-to-end encrypted.
- TLS/rate limiting là yêu cầu deployment; source local Gateway không phải bằng chứng production TLS/rate-limit đã triển khai.

## 6. AI/Notification không được mô tả quá mức

- AI service chỉ là skeleton; chưa có Strategy recommendation, collaborative filtering, Qdrant, Redis hoặc event indexer.
- Notification Service có PostgreSQL persistence, không dùng Redis làm primary store.
- Chat backend có REST/WebSocket nhưng Web Portal chưa nối.

## 7. Reorg và financial confirmation

Contract event polling dùng confirmation depth cấu hình, cursor và processed-event uniqueness. Receipt success chỉ xác nhận transaction execution; business projection vẫn dựa vào decoded event từ đúng contract. Mọi payout/refund report phải dùng exact amount/hash/block từ confirmed event.

## 8. Guardrails

- Không truy cập chéo domain DB khi có thể dùng API/event.
- Không thêm service mới nếu chưa xác nhận.
- Không quảng bá planned pattern là implemented.
- Không dùng WebSocket làm source of truth.
- Không retry blockchain unknown outcome bằng transaction logic mới.
- Không đưa KYC, evidence, message hoặc PII vào public chain/event payload không cần thiết.


<a id="source-03"></a>
## Source 03

Original file: `docs/ai-context/business-rules.md`; SHA-256: `0c9e393bf8c67adc0b015bf324cd730074d953f9113994507bbfac458996f611`.

# AI context — Quy tắc nghiệp vụ hiện tại

> Tài liệu cũ từng được suy ra từ NestJS legacy đã được thay thế. AI/agent phải dùng [../BUSINESS_RULES.md](../BUSINESS_RULES.md) và [../IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md) làm nguồn hiện tại.

## Actor/role

- Guest, Student, Tutor, Staff, Admin.
- Browser dùng JWT cookie và `activeRole`.
- Tutor chỉ có full teaching authority khi hồ sơ/application đã `APPROVED`.

## Domain owner

- Account: identity, role, Student/Tutor profile và Tutor application.
- Learning: catalog, availability, classroom, enrollment, session, attendance, homework.
- Contract: agreement, signature/artifact, payment, escrow, settlement, dispute/evidence và blockchain projection.
- Notification: persistent notification và chat.
- AI: mới là skeleton, không có quyền đọc trực tiếp DB domain khác.

## Quy tắc tài chính cần bảo toàn

- Một Student có một agreement/escrow riêng.
- `BOTH_PRESENT`: 85% Tutor, 15% Platform.
- `STUDENT_ABSENT_TUTOR_PRESENT`: 45% Tutor, 10% Platform, hoàn 45% Student.
- `TUTOR_ABSENT`: hoàn 100% Student.
- Chỉ confirmed smart-contract event chứng minh payout/refund.
- Dispute hợp lệ giữ đúng settlement; V1 chỉ dispute `BOTH_PRESENT`.

## Quy tắc dữ liệu cho AI tương lai

- Không dùng CCCD/KYC, contract document, dispute evidence hoặc private chat làm dữ liệu model/vector nếu chưa có thiết kế privacy và consent rõ ràng.
- AI không duyệt Tutor, không xác nhận attendance, không quyết định settlement/dispute và không bypass hard filter/authorization.
- Search hiện tại là deterministic, không được gắn nhãn AI.


<a id="source-04"></a>
## Source 04

Original file: `docs/INTEGRATE_FINAL_STABILIZATION_PLAN.md`; SHA-256: `7ff63cbf679694f3c5328db7e5c85a62151bdb66e7b7ba837d30488eafec3e89`.

# Kế hoạch ổn định integrate-final trước khi hợp nhất main

> **Tài liệu lịch sử của đợt merge 2026-09-10.** Checklist và trạng thái trong file này chỉ đúng tại thời điểm đó.
> Trạng thái hiện tại: [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md).

Ngày kiểm tra: 2026-09-10. Điểm xuất phát: `7636d5d`.

## 1. Phạm vi và nguồn đối chiếu

Mục tiêu: giữ lịch sử hai nhánh và dữ liệu hiện có; tích hợp được đăng ký lớp,
ký hợp đồng, ký quỹ, vào lớp, lịch một tuần, bài tập theo buổi, điểm danh,
quyết toán, hoàn tiền, khiếu nại và thông báo. Chỉ đưa lên main sau khi có bằng
chứng kiểm thử trên cùng commit dự kiến merge.

`quocthai2` là nguồn đối chiếu các chức năng đã được người dùng chạy thành công
(đăng ký lớp, thanh toán, vào lớp), không phải bằng chứng toàn bộ nhánh ổn định.
Merge `14dd883` giữ hai parent `968fea8` và `4652cf6`; không cần làm lại merge
hoặc quay toàn bộ repository về một phía.

Tài liệu đã tìm thấy ở cả quocthai2 và integrate-final:

- [Kế hoạch buổi học/điểm danh/escrow](../session/EDUCONNECT_SESSION_ATTENDANCE_ESCROW_MASTER_PLAN.md).
- [Báo cáo buổi học cũ](../session/EDUCONNECT_SESSION_IMPLEMENTATION_STATUS.md).
- [Quy tắc escrow V1](../blockchain/blockchain-p0-domain-spec.md).
- [Baseline nghiệp vụ](../BUSINESS_RULES.md), [kiến trúc](../ARCHITECTURE.md),
  [bảo mật](../AUTH_SECURITY.md), [blockchain](../BLOCKCHAIN.md).

Nhãn DONE/100% của báo cáo cũ chưa được tái xác nhận sau merge. Solidity hiện tại
là nguồn đối chiếu interface và quy tắc on-chain. Không đọc DOCX làm ngữ cảnh dự án.

## 2. Ranh giới bảo toàn

- Tiếp tục sửa trên integrate-final; giữ nguyên main, quocthai2 và các commit cũ.
- Không reset/rebase/squash lịch sử đã chia sẻ, không force-push.
- Commit theo từng nhóm sửa có kiểm chứng; không commit .env, bản dump, bundle hoặc dữ liệu cá nhân.
- Không xóa volume, bảng, dữ liệu nghiệp vụ, không chạy clean/repair để che lỗi Flyway.
- Chỉ chạy migration thử trên bản sao. Chưa cho backend/scheduler đọc ghi DB gốc.
- DB clone chứa hợp đồng thật cũ: tắt blockchain/operator, email/S3 ghi và tách RabbitMQ
  trước mọi runtime test. Không phát lại giao dịch Sepolia từ dữ liệu clone.
- Không gửi giao dịch Web3 hay đưa thay đổi lên main trong giai đoạn lập kế hoạch này.

## 3. Đợt 0 — Điểm phục hồi (đã thực hiện)

Chạy `node scripts/snapshot-integration.cjs --verify-restore`.

Kết quả đợt 20260910T081924Z:

- Lưu `repository.bundle` với tất cả refs và `git bundle verify` thành công.
- Lưu HEAD, refs, trạng thái worktree, patch, bản start-all.ps1 đang sửa và cấu hình .env cục bộ.
- Dump `kltn_db` định dạng custom: 215454 byte; SHA-256 nằm trong manifest.
- Phục hồi bằng `pg_restore --exit-on-error` vào container riêng, không mạng/cổng public.
- Toàn bộ 58 bảng public có số bản ghi khớp; container kiểm tra đã dừng.
- Bản gốc vẫn là `kltn-postgres`, volume `kltn_edu_postgres_data`, cổng 5434.

Vị trí cục bộ: `.local-backups/integration-20260910T081924Z/` (Git ignore).
Đây là bản sao trên cùng máy, chưa phải bản dự phòng ngoài máy. Manifest và dump
cần đi cùng nhau. Không khôi phục đè lên DB gốc để thử backup.

## 4. Đợt 1 — Đồng bộ build và môi trường

Trạng thái: đang kiểm tra, chưa sửa source nghiệp vụ.

1. Chọn JDK 21 theo từng tiến trình, không cần gỡ JDK khác. Máy đã có
   `C:\Program Files\Java\jdk-21.0.8`; Maven wrapper chạy được bằng JDK này.
2. Build root aggregator bằng JDK 21; phân biệt thiếu dependency với lỗi Java.
3. Typecheck frontend bằng `tsc --noEmit`, rồi production build. Không coi vite build
   thay thế typecheck. Ghi kết quả/log theo commit.
4. Sửa import/tham chiếu thiếu, DTO không khớp, khai báo trùng theo API thực tế;
   không dùng any hoặc bỏ kiểm tra bảo mật để đạt build xanh.
5. Chuẩn hóa startup dùng cùng cơ chế nạp .env, kiểm tra JDK/cổng/migration trước khi chạy.
   API Gateway không cần phải là service đầu tiên. Chỉ mở frontend sau khi API sẵn sàng.
6. AI là shell, dùng Maven wrapper chung khi chưa có wrapper riêng. Giữ shell của đồng đội;
   không tự thêm provider/model/Qdrant trong đợt ổn định này.

Phát hiện ban đầu:

- Root offline build thiếu parent Spring Boot 3.4.1 của AI; cần tải dependency rồi kiểm tra lại.
- Đã thử lại online bằng JDK 21: Gateway/Account/Learning qua `test-compile`;
  Contract thất bại với 3 lỗi do `ContractManagementControllerPaymentTest` không khớp
  constructor và `submitPayment` của controller sau merge. Notification/AI bị reactor
  bỏ qua. Đây là lỗi tích hợp test/API thật, không còn là lỗi thiếu dependency.
  Chưa thực thi test; không sửa test chỉ để chấp nhận controller thiếu kiểm tra quyền.
- Frontend typecheck có 13 lỗi: Marketplace/courses/callback chưa khai báo;
  NotificationBell thiếu label; badge thiếu DRAFT; acceptedCount/availableSlots trùng;
  các caller truyền role/email/userId vào API đã đổi signature.
- start-all.ps1 hiện không nạp .env, trong khi run-local.sh có nạp.

Điều kiện hoàn tất: build backend + compile test + typecheck + build frontend thành công;
startup preflight phát hiện cấu hình sai trước khi gây tác động DB.

## 5. Đợt 2 — Migration tương thích dữ liệu hai nhánh

Trạng thái: đã xác định xung đột; chưa chạy migration.

| Service | DB cũ | Source sau merge | Việc cần làm |
|---|---|---|---|
| Account | Đã áp dụng tới V14 | Có V15 refresh sessions | Thử migration thêm mới trên clone |
| Contract | Đã áp dụng tới V7 | Có V8 distribution amounts | Thử migration, kiểm tra bản ghi settlement cũ |
| Learning | V24 snapshot wallet; V26 sessions | V24 authorization; hai V26 | Thiết kế đường nâng cấp giữ lịch sử và các cột đã có |
| Learning | V15 checksum -1187981549 | V15 checksum -1145992866 | Đối chiếu SQL hai nhánh, giữ migration đã phát hành hoặc có chuyển tiếp được kiểm chứng |
| Notification | V1 init notification/chat; notifications UUID | V1 notifications BIGSERIAL; V2 chat | Chuyển đổi dữ liệu có ánh xạ ID/recipient/read-state, giữ bản cũ để đối chiếu |

Quy trình cụ thể:

1. Lập manifest version/script/checksum/schema cho DB quocthai2 hiện có và source main.
2. Phân loại migration đã phát hành và migration chưa áp dụng; không đổi số một cách mù quáng.
3. Không chọn lịch sử quocthai2 rồi mặc định DB của đồng đội cũng tương thích.
   Nếu chưa có DB main, tạo fixture từ migrations source main và ghi rõ giới hạn bằng chứng.
4. Thiết kế script chuyển tiếp có precondition, chỉ nhận đúng trạng thái schema đã biết;
   gặp schema lạ phải dừng. Mọi chỉnh sửa metadata lịch sử nếu thật sự cần phải có bảng
   đối chiếu trước/sau và chỉ áp dụng sau kiểm chứng trên clone, không repair tự động.
5. Với Notification, ánh xạ recipient bằng dữ liệu Account đã xác nhận; không đoán người nhận,
   không bỏ thông báo không ánh xạ được; giữ dữ liệu legacy và báo các dòng cần xử lý.
6. Chạy cả DB mới trống và DB clone cũ; so sánh tất cả bảng nghiệp vụ, khóa, lịch sử,
   số dòng, tham chiếu; chạy lại phải không nhân đôi dữ liệu.

Điều kiện hoàn tất: cả hai đường nâng cấp được kiểm chứng; DB cũ vẫn nguyên dữ liệu,
Flyway validate và Hibernate validate cùng qua. Sau đó mới chuẩn bị áp dụng DB thật.

## 6. Đợt 3 — Khôi phục hợp đồng API và phân quyền sau merge

- Dùng JWT cookie principal làm danh tính cho Contract và Chat; role/email/header client
  chỉ có thể là dữ liệu lọc hợp lệ, không phải quyền truy cập.
- Student/Tutor chỉ xem và thao tác hợp đồng/lớp/hội thoại của mình.
- Staff chỉ phân xử lớp mình duyệt; Admin toàn hệ thống; không xác định chủ review thì từ chối Staff.
- Session đọc/ghi, danh sách điểm danh, bài tập và file phải kiểm tra membership ở backend.
  Giao diện ẩn link không bảo vệ dữ liệu nếu API vẫn trả link.
- Không dùng GET công khai để tự sinh session/ghi DB.
- Giữ luồng refresh cookie, CSRF và active-role; kiểm tra nhiều tài khoản để bắt lỗi truy cập chéo.
- Kiểm tra frontend/backend signatures EIP-712 và API ký/funding có cùng canonical terms.

Điều kiện hoàn tất: regression test chống giả header/role, truy cập chéo, phiên hết hạn,
CSRF sai; luồng hợp lệ Student/Tutor/Staff/Admin vẫn dùng được.

## 7. Đợt 4 — Hoàn thiện vòng đời từng buổi

### Lịch, học viên, bài tập

- Đối chiếu ý nghĩa một tuần: tài liệu cũ dùng đợt `sessionsPerWeek`; xác định rõ ranh giới
  tuần/đợt, timezone và lịch khai giảng trước khi thay đổi cách sinh lịch.
- Chỉ tạo đợt đầu và đợt tiếp theo đúng điều kiện; không tạo hết khóa ngay.
- Chỉ sinh đợt tiếp khi buổi cuối của đợt hiện tại hoàn thành, không sau mỗi buổi bất kỳ.
- Không quá totalSessions, không trùng sequence khi scheduler chạy đồng thời/chạy lại.
- Lịch rỗng/sai, lớp hết hạn/hủy, nghỉ lịch phải dừng có lý do; không vòng lặp vô hạn.
- Chỉ học viên được enrollment hợp lệ mới vào roster; kiểm tra nhánh fallback ACCEPTED
  để không cho học khi funding chưa được xác nhận. Xử lý học viên được kích hoạt sau khi roster đã sinh.
- Tutor sở hữu lớp được soạn topic, assignment và file cho các buổi đã sinh.
- Kiểm tra việc khóa bài tập theo điểm danh cả API và UI theo quy tắc đã đối chiếu.

### Điểm danh và chốt kết quả

- Hai bên check-in trong thời gian hợp lệ; lưu thời điểm và người thực hiện.
- Điểm danh hộ phải có quyền và audit riêng; không cho sửa kết quả đã chốt/đã quyết toán.
- Xử lý rõ biên endTime để check-in và scheduler chốt không tranh chấp.
- Chạy bù sau khi server ngừng phải idempotent, không ghi lại kết quả hoặc giải ngân hai lần.
- Session COMPLETED là kết thúc học; không đồng nghĩa SETTLED trên blockchain.

### Cầu nối sang Contract

- Learning sở hữu attendance; phát sự kiện phiên bản hóa, lưu bền với outbox cùng transaction.
- Contract nhận idempotently, xác minh enrollment/agreement, ánh xạ classSessionId và
  sequenceNumber sang sessionId on-chain. Không dùng global DB ID như số thứ tự buổi.
- Mỗi học viên có agreement và settlement riêng; lớp nhiều học viên không dùng chung payout.
- Lưu evidence hash và snapshot bất biến, chống event giả/trùng/đến trễ.
- Pending tx chỉ là đang xử lý; trạng thái giải ngân/hoàn tiền cập nhật khi có event xác nhận.

## 8. Đợt 5 — Quyết toán và khiếu nại

Theo Solidity hiện tại (USDC là tiền ký quỹ, ETH là gas):

| Kết quả mỗi buổi | Tutor | Nền tảng | Hoàn Student |
|---|---:|---:|---:|
| Cả hai có mặt | 85% | 15% | Phần dư làm tròn |
| Tutor có, Student vắng | 45% | 10% | Phần còn lại, khoảng 45% |
| Tutor vắng | 0% | 0% | 100% |
| Khiếu nại được chấp nhận | 0% | 0% | 100% |
| Khiếu nại bị bác | 85% | 15% | Phần dư làm tròn |

- Deadline 24 giờ lấy từ proposal on-chain, không tự đếm từ lúc frontend bấm/chốt DB.
- V1 Solidity chỉ mở TUTOR_FRAUD cho BOTH_PRESENT. Tài liệu legacy nhắc các loại khác
  không tự mở rộng thành tính năng đang hỗ trợ; thay đổi phạm vi cần quyết định riêng.
- Đã DISPUTED thì không finalize dù quá 24 giờ; chờ phán quyết.
- Tutor giải trình, Staff/Admin xem hai bên, lưu resolver/reason/timestamp/tx hash.
- Phán quyết chỉ tác động agreement/session được chọn; không hoàn cả lớp.
- Tổng tutor + platform + studentRefund bằng giá một buổi, không âm/quá escrow;
  không refund hoặc payout lặp sau retry/restart.
- Kiểm tra hết khóa, hủy hoàn phần chưa dùng, pending/disputed chưa giải quyết,
  thiếu gas, RPC mất kết nối, tx revert, receipt trễ, operator tắt.
- Đối chiếu ABI gồm tuple getter/event với Solidity, không chỉ fundAgreement;
  xác minh bytecode/token/roles/deployment trước test Sepolia bằng ví.

Điều kiện hoàn tất: test tự động trên môi trường local/Anvil và test ví Sepolia có
bằng chứng riêng; không tuyên bố Sepolia qua chỉ nhờ cấu hình địa chỉ.

## 9. Ma trận nghiệm thu và điều kiện đưa main

| Nhóm | Ca kiểm tra bắt buộc |
|---|---|
| Hồi quy | Đăng ký/duyệt gia sư, tạo/duyệt lớp, yêu cầu học, hai chữ ký, funding, vào lớp |
| Lịch | Một tuần/đợt, tuần cuối ít buổi, lịch rỗng, restart, chạy scheduler trùng |
| Bài tập | Tutor đúng lớp soạn trước; Student đúng quyền; truy cập file trực tiếp |
| Điểm danh | Cả hai có; chỉ Tutor có; chỉ Student có; cả hai vắng; ngoài giờ; sau chốt |
| Tiền | Ba tỷ lệ, số lẻ, đủ số buổi, retry/event trùng, sai agreement/session |
| Khiếu nại | Đúng/sai deadline, đúng Student, đúng Staff, duyệt/bác, pending lâu, xử lý nhiều học viên |
| Realtime | Bell/chat đúng người; reconnect; RabbitMQ tạm ngắt; không lặp thông báo |
| Dữ liệu | DB mới và clone DB cũ, migration lặp, row count/constraints/history, phục hồi backup |

Các đợt sửa nên thành commit nhỏ theo thứ tự: build/startup, migration compatibility,
authorization/API, sessions, settlement integration, notification/regression, docs.

Trước main:

1. Working tree sạch, không chứa secrets/backup/bundle/dist ngoài chính sách repo.
2. Fetch main mới nhất khi chuẩn bị hợp nhất; refs origin/main hiện chỉ là snapshot local.
3. Merge origin/main vào integrate-final nếu có commit mới, xử lý conflict theo flow và
   chạy lại kiểm thử liên quan. Không chọn ours/theirs cho cả service.
4. Xác nhận các commit gốc main và quocthai2 vẫn là ancestor của integrate-final.
5. Push integrate-final và mở PR có migration runbook, kiểm thử, rủi ro/giới hạn rõ ràng.
6. Dùng merge commit để bảo toàn lịch sử; không squash/rebase merge nếu yêu cầu giữ SHA.
7. Chỉ merge main khi ma trận đạt và quy trình rollout DB đã được kiểm chứng.

## 10. Tiến độ hiện tại

- [x] Đối chiếu Git và tài liệu session của quocthai2.
- [x] Sao lưu Git/DB, kiểm tra phục hồi và số dòng toàn bộ bảng.
- [x] Xác định JDK 21 và Maven wrapper hoạt động.
- [x] Chạy typecheck, ghi nhận 13 lỗi cần sửa.
- [x] Chạy backend test-compile bằng JDK 21, ghi nhận 3 lỗi Contract controller/test.
- [x] Kiểm tra main và quocthai2 đều là ancestor của HEAD hiện tại.
- [x] Hoàn tất build/test và sửa source tích hợp (Đợt 1: commit dab0b10).
- [x] Migration tương thích, đã thử trên DB clone và DB mới (Đợt 2: commit bbcd6e2).
- [x] API/authorization/session/settlement/realtime regression (Đợt 3 & 4: commit 3106178, 458db96, 6c52f18).
- [x] Áp dụng migration trực tiếp lên DB live `kltn-postgres` (bảo toàn 100% dữ liệu, schema Flyway đồng bộ V27 Learning, V8 Contract, V2 Notification).
- [x] Cầu nối tự động quyết toán (Settlement Auto-Bridge) và bảo vệ nội dung bài tập theo điểm danh (learning-service 47/47 pass, contract-service 96/96 pass).
- [x] Toàn bộ Maven Reactor (7/7 modules) và Frontend Web Vite/TypeScript build sạch 100%.
- [ ] Kiểm thử ví và luồng end-to-end trên Sepolia / runtime qua ./run-local.sh từng service.
- [ ] Đồng bộ trạng thái các docs cũ với bằng chứng mới.
- [ ] PR và merge main.

Các mục chưa đánh dấu không phải đã hoàn thành; bản kế hoạch này không chứng nhận
integrate-final sẵn sàng main.

## 11. Đợt 6 — Catch-up settlement cho buổi không có người check-in

Không bổ sung quy tắc nghiệp vụ mới. Áp dụng đúng ma trận P0 hiện có:

- Tutor không check-in, Student có hoặc không check-in -> `TUTOR_ABSENT`.
- `TUTOR_ABSENT` -> Tutor 0%, Platform 0%, hoàn Student 100% giá buổi.
- Không có `session_attendance` sau khi buổi đã `COMPLETED` được hiểu là cả hai
  không check-in, không phải là lý do bỏ qua settlement.
- Mỗi agreement Student nhận một proposal riêng theo `sequenceNumber` của buổi.
- Deadline 24 giờ chỉ bắt đầu khi `SessionSettlementProposed` được xác nhận on-chain.
- Khi service khởi động lại, proposal đã xác nhận và quá deadline phải được quét bù;
  chỉ `SessionSettled` xác nhận mới là bằng chứng giải ngân/hoàn tiền thành công.

Tasks:

- [x] Delivery worker gửi cả buổi `COMPLETED` có attendance rỗng sang Contract Service
  và chỉ acknowledge khi Contract Service chấp nhận.
- [x] Contract Service ánh xạ agreement không có row check-in thành `TUTOR_ABSENT`,
  không còn mặc định sai thành `BOTH_PRESENT`.
- [x] Migration một lần đưa mọi buổi `COMPLETED` cũ về hàng đợi delivery để các
  buổi từng bị acknowledge khi attendance rỗng cũng được đối soát lại.
- [x] Giữ outcome đã finalize trong attendance làm nguồn có thẩm quyền khi row tồn tại.
- [x] Thêm regression test cho attendance rỗng và catch-up scheduler sau restart.
- [x] Lịch sử ví bỏ synthetic `SUCCESS`, chỉ tính payout/refund từ settlement final
  đã xác nhận, kèm phân bổ Tutor/Platform/Student và tx hash.
- [x] Đồng bộ ABI event frontend với Solidity.
- [x] Đọc mật khẩu keystore từ secret file để khởi động không cần nhập tương tác;
  script operator chỉ hỏi nếu chưa cấu hình nguồn mật khẩu.
- [x] Kiểm tra chain ID và mô phỏng calldata trước khi ký; intent revert không
  broadcast, không tốn gas. Có regression test cho sai chain và revert.
- [x] Gom môi trường về `.env` gốc; xác minh mật khẩu, bật operator và restart
  Learning/Contract. Quét thực tế 5 buổi tạo 10 proposal, chưa có payout on-chain.
- [x] Sửa API tạo agreement bỏ ví Anvil hard-code, lấy deployment đã xác minh.
- [ ] Thay thế điều khoản legacy có platform wallet sai bằng version được Tutor/
  Student xác nhận; giữ nguyên lịch sử cũ. Student cần ký giao dịch funding hợp lệ.
- [ ] Reconcile bốn agreement `ACTIVE` cũ đang `NONE` on-chain và ba intent
  `PROPOSE/CREATED` trước khi bật operator; không broadcast intent sai trạng thái.
- [ ] Tạo/fund agreement hợp lệ bằng `fundAgreement(bytes32)` và chạy một E2E Sepolia
  từ attendance -> proposal -> 24h -> finalize -> `SessionSettled`.
