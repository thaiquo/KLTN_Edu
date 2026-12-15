# EduConnect — Tổng quan dự án

> Cập nhật theo source và dữ liệu kiểm chứng ngày **2026-11-03**.
> Đây là trang bắt đầu để đọc dự án. Trạng thái chi tiết nằm ở [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## 1. Mục tiêu

EduConnect là nền tảng kết nối Học viên và Gia sư, hỗ trợ tìm kiếm lớp/gia sư, xét duyệt hồ sơ, quản lý lớp và buổi học, hợp đồng điện tử, ký quỹ USDC, điểm danh độc lập, quyết toán theo buổi, khiếu nại và thông báo.

Hai năng lực kỹ thuật nổi bật:

- Blockchain/Smart Contract bảo toàn tiền ký quỹ và thực hiện payout/refund minh bạch trên Sepolia.
- AI Matching hỗ trợ tìm kiếm/xếp hạng Tutor/Class; hiện có Gemini requirement analyzer, catalog/location grounding, Qdrant semantic retrieval, Hybrid/Matching V3 explainability và chatbot RAG/tool foundation. Production evaluation và runtime smoke với dịch vụ ngoài vẫn cần được thực hiện riêng.

## 2. Kiến trúc được xác nhận

EduConnect dùng **Service-Based Architecture**, không gọi là Microservices Architecture khi chưa có quyết định mới.

| Thành phần | Port | Trách nhiệm hiện tại |
| --- | ---: | --- |
| `api-gateway` | 8080 | Spring Cloud Gateway, CORS, REST/WebSocket routing. |
| `account-service` | 8081 | JWT/OTP/session, user/role, hồ sơ Student/Tutor, hồ sơ xét duyệt Tutor, S3. |
| `learning-service` | 8082 | Danh mục, chuyên môn/lịch rảnh, lớp, enrollment, lịch học, buổi học, điểm danh, bài tập, lưu trữ S3 (tài liệu lớp, file buổi học, bài nộp học viên, giáo trình). |
| `contract-service` | 8083 | Hợp đồng, EIP-712, DOCX/PDF, escrow, transaction pipeline, settlement, dispute, evidence, chấm dứt hợp đồng đơn phương & đề xuất hủy lớp. |
| `notification-service` | 8084 | Notification lưu bền, Bell REST/WebSocket; chat persistence/API/WebSocket. |
| `ai-service` | 8085 | Tutor/Class Matching, Gemini natural-language analyzer, catalog/location grounding, Qdrant semantic retrieval, Matching V3 explainability và chatbot RAG/tools. |
| `frontend-web` | 5173 | React/Vite cho Guest, Student, Tutor, Staff, Admin. |
| `mobile-app` | Expo | Auth/Profile, Tutor discovery và Tutor/Class AI Matching theo Analyze → Ground → clarification/review → Match; Community/Teaching Registration; Student class/learning workspace cho gửi/thu hồi enrollment, điểm danh/mở phòng, tìm kiếm/theo dõi và nộp-thay-gỡ bài tập bằng file/ảnh/text/link, đọc tài liệu-ghi chú và xem đánh giá. Tutor learning workspace chủ đích giữ thao tác cơ bản: danh sách lớp/buổi, tự điểm danh, giao bài kèm ảnh/file, hạn/nộp trễ, theo dõi bài nộp và chấm/nhận xét; phần nâng cao có chỉ dẫn mở Web. Bell dùng chung Notification REST/WebSocket với Web, có badge, trung tâm thông báo, toast foreground và điều hướng theo vai trò. AI Chatbox native dùng cùng `/api/ai/chat` với Web, hỗ trợ kho tri thức, nguồn, action, thẻ kết quả Tutor/Class và dữ liệu riêng theo quyền; lịch sử được cô lập theo tài khoản/vai trò. Tất cả dùng chung API/dữ liệu với Web. Auth xóa query cache khi mất/chuyển phiên; Wallet boundary ngắt và thử ngắt lại ví khi đổi tài khoản. Wallet Identity dùng Reown/WalletConnect + MetaMask challenge. M9.0–M9.4 đã có immutable-wallet/chain gate, ký EIP-712, exact approve USDC, preflight `fundAgreement`, receipt recovery và ví/ledger funding-settlement-refund. Một happy path Android thật/Sepolia đã đi qua gửi yêu cầu, ký quỹ và backend kích hoạt hợp đồng; full device/failure matrix vẫn pending. M9.5a đã có Student session dispute với eligibility từ server, lý do/file minh chứng, lịch sử và chi tiết tiến trình; backend operator sở hữu giao dịch on-chain nên mở đơn không yêu cầu MetaMask. Termination Mobile chưa làm. |

Luồng liên service hiện dùng kết hợp REST đồng bộ, RabbitMQ event, WebSocket và blockchain event polling. Chi tiết: [ARCHITECTURE.md](ARCHITECTURE.md).

## 3. Actor và quyền nghiệp vụ

- Guest: đăng ký/đăng nhập và xem dữ liệu công khai.
- Student: tìm lớp/gia sư, gửi yêu cầu học, ký hợp đồng, ký quỹ, tham gia lớp, tự điểm danh, học/nộp bài, theo dõi ví và khiếu nại của chính mình.
- Tutor: hoàn thiện hồ sơ xét duyệt, quản lý chuyên môn/lịch/lớp/yêu cầu học, cập nhật link lớp, tự điểm danh, giao/chấm bài, ký hợp đồng, theo dõi payout và phản hồi khiếu nại.
- Staff: đăng ký lịch rảnh/nhận ca trực, xét duyệt và giám sát trạng thái/tiến độ các lớp do chính mình xử lý, xử lý khiếu nại thuộc phạm vi; ngoài ca chỉ đọc và trạng thái trực không mở rộng thành quyền Admin. Admin có thể tự phân công hoàn toàn. Nếu hết hạn mà Admin chưa công bố, scheduler tự hoàn tất và công bố lịch: ưu tiên bình chọn ca rảnh, cân bằng tải, không xếp hai ca cùng ngày và có fallback có audit để không bỏ trống ca. Tuần đang chạy được phép phục hồi các ca chưa kết thúc; ca đã kết thúc được đánh dấu `SKIPPED`, không ghi nhận Staff vắng. Phân ca Staff không dùng AI Service/Gemini.
- Báo cáo nghiệp vụ tổng hợp và nhật ký thao tác liên nhân viên chỉ dành cho Admin; Staff không có menu, route hoặc API đọc báo cáo này.
- Admin: quản trị toàn hệ thống, giám sát trạng thái/tiến độ toàn bộ lớp học, hợp đồng/giao dịch và phân xử toàn cục.

Trình duyệt dùng JWT trong HttpOnly cookie; `activeRole` quyết định ngữ cảnh quyền hiện tại. Xem [AUTH_SECURITY.md](AUTH_SECURITY.md).

## 4. Luồng nghiệp vụ chính đang có

```text
Đăng ký/OTP → đăng nhập → tìm lớp/gia sư → yêu cầu tham gia
→ Tutor chấp nhận → tạo và hai bên ký EIP-712
→ backend đăng ký agreement on-chain → Student fundAgreement bằng USDC
→ AgreementFunded được xác nhận → ACTIVE/ENROLLED
→ sinh buổi học cuốn chiếu → hai bên tự điểm danh
→ chốt outcome → đề xuất settlement on-chain → cửa sổ khiếu nại 24 giờ
→ không khiếu nại: tự finalize; có khiếu nại: giữ tiền đến phán quyết
→ SessionSettled xác nhận → cập nhật lịch sử ví/buổi học và thông báo.
```

Các chuyển trạng thái tài chính chỉ được coi là hoàn tất sau khi Contract Service ingest event xác nhận từ smart contract; receipt hoặc dữ liệu local đơn lẻ không đủ để tuyên bố tiền đã chuyển.

## 5. Quy tắc quyết toán đã xác nhận

Mỗi Student có một agreement/escrow riêng, nên settlement và dispute theo cặp `(agreementId, sessionId)`, không khóa tiền của cả lớp.

| Outcome | Tutor | Platform | Hoàn Student |
| --- | ---: | ---: | ---: |
| `BOTH_PRESENT` | 85% | 15% | 0% |
| `STUDENT_ABSENT_TUTOR_PRESENT` | 45% | 10% | 45% |
| `TUTOR_ABSENT` (kể cả cả hai cùng vắng) | 0% | 0% | 100% |

Tỷ lệ được tính theo base unit của USDC; Tutor và Platform được làm tròn xuống độc lập, phần dư thuộc Student để bảo toàn tổng tiền.

## 6. Quy tắc buổi học và khiếu nại

- Tutor và từng Student điểm danh độc lập trong đúng ngày và khung giờ buổi học; Tutor không được điểm danh hộ Student.
- Student chỉ thấy link phòng học và nội dung/file bài tập của buổi học sau khi tự điểm danh thành công (`studentChecked = true`). Tài liệu môn học cấp lớp (Classroom Materials) và file lộ trình học (Syllabus) được phép xem/tải trực tiếp không cần điểm danh.
- Học viên nộp bài tập bằng file thật (lưu trữ S3), có quyền gỡ bỏ hoặc thay thế file bài làm khi còn trong hạn nộp (hệ thống tự động xóa file cũ trên S3 để tối ưu dung lượng). Gia sư quản lý bài tập theo các buổi thực tế có giao bài, hỗ trợ 2 chế độ (chấm chi tiết có mẫu nhận xét/tự chuyển học viên và bảng điểm cả lớp), cảnh báo và phân định rõ học viên đã nộp vs chưa làm bài.
- Link nằm ở cấp lớp. Tutor có thể cập nhật khi link hỏng; các buổi sau dùng link mới.
- Hết giờ, scheduler chốt `BOTH_PRESENT`, `STUDENT_ABSENT_TUTOR_PRESENT` hoặc `TUTOR_ABSENT`.
- Cửa sổ khiếu nại 24 giờ bắt đầu từ lúc đề xuất settlement được xác nhận on-chain, không bắt đầu trực tiếp từ giờ tan học.
- Khiếu nại hợp lệ lập tức giữ settlement riêng đó. V1 chỉ hỗ trợ on-chain tutor-fraud dispute cho `BOTH_PRESENT`.
- Student và Tutor xem lịch sử thuộc quyền của mình; Student không được xem khiếu nại do Tutor gửi hoặc evidence/phản hồi riêng của Tutor.
- Với đơn do Student gửi, Tutor có 24 giờ từ lúc nộp đơn để phản hồi. Staff/Admin xử lý ngay nếu Tutor đã phản hồi, hoặc sau khi hết hạn phản hồi; không có hạn phân xử tiếp theo và tiền tiếp tục bị giữ.
- Evidence hỗ trợ text và file ảnh/video/audio/PDF/TXT/Word/Excel, tối đa 50 MB. Cấu hình hiện tại dùng S3 với key `disputes/{agreementId}/sessions/{sessionId}/{role}/...`; metadata và SHA-256 lưu trong PostgreSQL.

## 7. Công nghệ hiện dùng

- Backend: Java 21+, Spring Boot, Spring Security, Spring Data JPA, Flyway, Bean Validation.
- Gateway: Spring Cloud Gateway WebFlux.
- Web: React 19, Vite, TypeScript/JavaScript, React Router, TanStack Query, Tailwind CSS, Recharts.
- Mobile: Expo 57, React Native 0.86, Expo Router, TanStack Query.
- Data/messaging: PostgreSQL 16, RabbitMQ 3.13.
- Storage/document: AWS SDK S3 (Account, Contract, Learning), poi-tl, Gotenberg/LibreOffice.
- Blockchain: Solidity 0.8.36, OpenZeppelin, Foundry, Web3j, ethers.js, MetaMask/Reown AppKit.
- Infra local: Docker Compose cho PostgreSQL, RabbitMQ, Gotenberg và Qdrant.

## 8. Trạng thái ngắn gọn

Audit note (updated 2026-12-04): current compact migration lineages include Learning V1..V21; V19/V20 extend Community manual moderation and V21 adds the authoritative classroom `COMPLETED` database constraint. Account, Contract and Notification retain their owner-service lineages recorded in IMPLEMENTATION_STATUS. Learning V8/V9 own Community and Tutor Follow, V10 normalizes Tutor profile references, V11 adds opaque public share UUIDs, V12..V15 cover community AI moderation/catalog linking, and V16..V18 cover trial/absence/command-inbox safety. Do not restore retired Learning migration history or rewrite applied migrations. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [the termination review](contract/TERMINATION_REVIEWS_2026_10_02.md).

- Đã có luồng chính Web cho Account, Tutor approval, catalog/class/enrollment, session/attendance/homework, contract/escrow/settlement/dispute và notification.
- Sepolia đã có bằng chứng funding, payout 85/15, refund 100% và refund hoàn cọc thanh lý hợp đồng 4.80 USDC thực tế; chi tiết transaction nằm trong [BLOCKCHAIN.md](BLOCKCHAIN.md).
- Chat Student-Tutor có persistence/API/WebSocket, Web Messages đã dùng dữ liệu thật. Mobile đã có source local cho danh sách/phòng chat, tin văn bản, nhóm 1-5 ảnh, video, read/unread, realtime/reconnect, chat-view presence và mở thẻ Class/Community Post; vẫn cần device smoke với hai tài khoản trước khi xác nhận parity runtime.
- AI Matching đã có luồng Tutor/Class Analyze -> Ground -> Match, Qdrant semantic retrieval, Matching V3 explainability và chatbot RAG/tools; production evaluation vẫn còn là việc vận hành tiếp theo.
- Đã hỗ trợ Student post tìm gia sư trên Community; violation/support ticket, báo cáo quản trị nâng cao và mobile feature parity chưa có.
- Bốn agreement legacy nạp sai bằng raw ERC-20 transfer đã được `legacy_excluded`; không tham gia KPI hoặc tự quyết toán.
- Đã hoàn thành Full Auto-CD qua GitHub Actions: quy trình Pull Request -> CI kiểm tra -> 1 approval -> merge `main` -> tự động build và publish 7 Docker images lên GHCR -> tự động SSH deploy lên VPS Ubuntu bằng `/usr/local/sbin/educonnect-release` với database backup và container healthcheck. Ngày 2026-11-03, `main`, `feature/quocthai` và production release đã cùng ở commit `b519528`; public health check trả `ok`. Classic Branch Protection đang bật trên `main`.
- Trạng thái production được đối soát ngày 2026-11-03: (1) Escrow Cooling-Off đã bật cho lớp/hợp đồng mới bằng `ESCROW_TRIAL_ENABLED=true` ở cả Learning và Contract; (2) quản trị vắng mặt gia sư vẫn chỉ quan sát với `TUTOR_ABSENCE_GOVERNANCE_MODE=SHADOW` và allowlist trống; (3) chưa có `agreement_trial` thực tế, nên lần tạo lớp mới có ít nhất hai buổi là canary vận hành đầu tiên, không phải bằng chứng E2E đã hoàn tất. Khi học viên cuối cùng opt-out, Learning có thể tự hủy lớp, hủy buổi tương lai/đơn chờ và chỉ giải phóng lịch sau khi luồng quyết toán-hoàn cọc đóng thành công.
- Phân định rõ ràng hai loại khóa bảo mật: (1) Khóa ví Web3 Sepolia Operator (cấu hình trong .env trên VPS qua BLOCKCHAIN_OPERATOR_PRIVATE_KEY để nạp/giải ngân Escrow) và (2) Khóa mạng SSH deploy (cặp khóa ed25519 educonnect-gh-actions lưu trong GitHub Secrets VPS_SSH_KEY để GitHub Actions tự động deploy). Hai loại khóa này hoàn toàn độc lập.

## 9. Cách đọc tài liệu

- Trạng thái theo feature/UC: [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)
- Quy tắc nghiệp vụ: [BUSINESS_RULES.md](BUSINESS_RULES.md)
- Kiến trúc và ownership: [ARCHITECTURE.md](ARCHITECTURE.md)
- API và tích hợp frontend: [API.md](API.md)
- Auth/security: [AUTH_SECURITY.md](AUTH_SECURITY.md)
- Blockchain/escrow: [BLOCKCHAIN.md](BLOCKCHAIN.md)
- Session/attendance: [session/EDUCONNECT_SESSION_IMPLEMENTATION_STATUS.md](session/EDUCONNECT_SESSION_IMPLEMENTATION_STATUS.md)
- AI: [AI_MATCHING.md](AI_MATCHING.md)
- Notification/realtime: [FEEDBACK_NOTIFICATION_SPEC.md](FEEDBACK_NOTIFICATION_SPEC.md)
- VPS deployment/CI/CD plan: [DEPLOYMENT_CICD_PLAN.md](DEPLOYMENT_CICD_PLAN.md)
- Hồ sơ NCKH AI Matching: [research/README.md](research/README.md)
- Baseline kiến trúc/merge cũ (lưu trữ): [archive/EARLY_PROJECT_BASELINES_2026_09.md](archive/EARLY_PROJECT_BASELINES_2026_09.md)

Các master plan/lịch sử triển khai dài trong thư mục con là tài liệu tham chiếu theo thời điểm. Khi khác với code hoặc tài liệu canonical ở trên, ưu tiên code hiện tại và `IMPLEMENTATION_STATUS.md`.

> **AI handoff hiện tại:** `Plan/PLAN_TUTOR_ABSENCE_GOVERNANCE.md` được cố ý giữ nguyên như đặc tả trước triển khai, nên header/checklist trong file đó không phản ánh trạng thái runtime mới nhất. Với tutor-absence, đọc `IMPLEMENTATION_STATUS.md`, `TUTOR_ABSENCE_GOVERNANCE_RESULT.md` và runbook canary; production hiện là `SHADOW`, chưa được phép chuyển `ENFORCE`. Với escrow trial, cờ production đã bật ngày 2026-11-03 nhưng chưa có agreement trial thực tế; phải hoàn tất canary trình duyệt/on-chain đầu tiên và đối soát lịch hai phía trước khi tuyên bố E2E production đã đạt.

## 10. Quy ước nhánh làm việc

- Nhánh làm việc dài hạn đã được người dùng xác nhận là `feature/quocthai`.
- Mọi thay đổi mới mặc định được đồng bộ từ `origin/main`, commit và push lên `feature/quocthai`; không tự tạo thêm nhánh task/feature nếu người dùng chưa yêu cầu.
- `main` tiếp tục là nhánh bảo vệ và nguồn phát hành. Chỉ merge `feature/quocthai` vào `main` qua Pull Request sau khi CI/review đạt yêu cầu; merge thành công mới kích hoạt publish image và deploy VPS.
- Các nhánh cũ chỉ giữ vai trò lịch sử. AI làm việc lần sau phải đọc quy tắc chi tiết trong `/AGENTS.md` trước khi thao tác Git.
