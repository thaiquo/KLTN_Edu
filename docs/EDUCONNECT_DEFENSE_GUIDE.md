# Cẩm nang Lý thuyết chuẩn & Ôn thi Bảo vệ Khóa luận — EduConnect

> Tài liệu này tổng hợp **đúng 100% theo mã nguồn hiện tại** của dự án EduConnect để bạn nắm trọn luồng từ lúc dựng Database → tạo Lớp học → viết, kiểm thử, deploy và vận hành Smart Contract → đến cách trả lời câu hỏi xoáy của Hội đồng.

---

## Phần 1. Tổng quan dự án & Kiến trúc hệ thống (Trả lời trong 1 phút đầu)

### 1.1. EduConnect giải quyết bài toán gì?
EduConnect là nền tảng kết nối **Học viên (Student)** và **Gia sư (Tutor)**, giải quyết 3 nỗi đau lớn của thị trường gia sư truyền thống:
1. **Thiếu minh bạch tài chính & rủi ro ôm tiền/bùng học phí:** Giải quyết bằng **Hợp đồng điện tử ký số EIP-712** + **Smart Contract Escrow (ký quỹ USDC)** trên mạng Ethereum Sepolia, giải ngân tự động theo từng buổi học sau cửa sổ khiếu nại 24 giờ.
2. **Tìm kiếm gia sư/lớp học mất thời gian:** Giải quyết bằng **AI Matching (Hybrid V2/V3)** kết hợp lọc cứng (deterministic) + phân tích ngôn ngữ tự nhiên (Gemini) + tìm kiếm ngữ nghĩa (Qdrant vector store) có giải thích lý do phù hợp.
3. **Quản lý lớp học, điểm danh, tranh chấp rời rạc:** Giải quyết bằng quy trình điểm danh độc lập 2 phía (khóa link phòng học/bài tập trước khi điểm danh), lưu bằng chứng minh bạch (S3 + SHA-256) và vận hành phân ca Staff rõ ràng.

### 1.2. Kiến trúc hệ thống: **Service-Based Architecture**
> [!IMPORTANT]
> **Lưu ý sống còn khi bảo vệ:** Luôn gọi kiến trúc của EduConnect là **Service-Based Architecture** (Kiến trúc hướng dịch vụ), **KHÔNG gọi là Microservices Architecture**.
> *Lý do:* Các service tách biệt rõ trách nhiệm nghiệp vụ và sở hữu logic dữ liệu riêng (Service-owned schemas), nhưng dùng chung một cụm PostgreSQL 16 (`kltn_db`) và quy mô 6 service nghiệp vụ gắn chặt theo domain giáo dục — đây chính xác là đặc trưng của Service-Based Architecture (theo Mark Richards & Neal Ford).

```mermaid
flowchart TD
    Client["Web (React 19 + Vite :5173)\n& Mobile (Expo - Partial)"]
    GW["API Gateway (:8080)\nSpring Cloud Gateway WebFlux\nCORS, Cookie forwarding, REST & WS Routing"]

    Client -->|"HttpOnly Cookie JWT + X-XSRF-TOKEN + WS"| GW

    GW --> ACC["Account Service (:8081)\nAuth/JWT/OTP, Roles, Profile,\nTutor KYC, Staff Duty Roster"]
    GW --> LRN["Learning Service (:8082)\nCatalog, Availability, Classrooms,\nEnrollment, Sessions, Homework, Community"]
    GW --> CTR["Contract Service (:8083)\nE-Contract, EIP-712, PDF,\nEscrow, Settlement, Dispute, Termination"]
    GW --> NTF["Notification Service (:8084)\nBell Notifications & Human Chat\nREST + WebSocket"]
    GW --> AI["AI Service (:8085)\nGemini Analyzer, Grounding,\nQdrant Semantic Matching, Chatbot RAG"]

    ACC & LRN & CTR & NTF --> PG[("PostgreSQL 16 (kltn_db)\nFlyway riêng từng service")]
    ACC & LRN & CTR & NTF --> RMQ[("RabbitMQ 3.13\nExchange: kltn.edu.events")]
    ACC & LRN & CTR & NTF --> S3[("AWS S3 / Local Storage\nKYC, Tài liệu, PDF, Evidence")]
    CTR --> GTB["Gotenberg / LibreOffice\nDOCX → PDF"]
    AI --> QDR[("Qdrant Vector DB\nDerived Semantic Index")]
    CTR <-->|"Web3j (Operator/Arbitrator)\nAlchemy Primary + PublicNode Fallback"| BC[["Ethereum Sepolia (11155111)\nEduConnectEscrow + Test USDC"]]
    Client <-->|"ethers.js + MetaMask/Reown\nEIP-712 Sign + approve/fundAgreement"| BC
```

### 1.3. 5 Tác nhân (Actors) chuẩn của hệ thống
1. **Guest:** Xem dữ liệu công khai (danh sách gia sư, lớp tuyển sinh, cộng đồng), đăng ký/đăng nhập.
2. **Student:** Tìm kiếm/AI Matching, gửi yêu cầu học, ký hợp đồng, **tự quản lý thanh toán/ký quỹ USDC**, tự điểm danh, học & nộp bài tập, nhắn tin với Gia sư, gửi khiếu nại/chấm dứt hợp đồng của riêng mình.
3. **Tutor:** Hoàn thiện hồ sơ định danh (KYC), đăng ký môn dạy, cài lịch rảnh, mở lớp, chấp nhận yêu cầu học (kèm ký hợp đồng), tự điểm danh, giao/chấm bài, **theo dõi thu nhập/giải ngân**, nhắn tin với Học viên.
4. **Staff:** Đăng ký ca rảnh, check-in nhận ca trực (`08:00–15:00`, `15:00–22:00`), duyệt hồ sơ Gia sư/môn dạy/lớp học, giám sát lớp thuộc phạm vi phụ trách và xử lý khiếu nại. Ngoài ca trực chỉ có quyền **đọc (Read-only)**.
5. **Admin:** Quản trị người dùng, danh mục môn/cấp học, phân công & công bố lịch trực Staff, giám sát Blockchain & giao dịch tài chính toàn hệ thống, xem báo cáo tổng hợp và ra quyết định cuối cùng cho các hồ sơ chấm dứt hợp đồng/hủy lớp.

---

## Phần 2. Thiết kế Database & Quy trình viết code DB chuẩn (Flyway + JPA)

Đây là phần đầu tiên trong hành trình xây dựng hệ thống của bạn. Khi Hội đồng hỏi *"Em thiết kế và quản lý Database như thế nào trong kiến trúc nhiều service?"*, hãy trả lời theo 4 nguyên tắc cốt lõi sau:

### 2.1. Hạ tầng và Ownership
- **Database engine:** PostgreSQL 16 (chạy qua [docker-compose.yml](file:///d:/KL/khoaluan/KLTN_Edu/docker-compose.yml)).
- **Logical Data Ownership (Sở hữu dữ liệu theo Service):** Dù chạy chung một database `kltn_db` để tối ưu tài nguyên triển khai, **mỗi service chỉ được phép đọc/ghi các bảng thuộc quyền sở hữu của mình**, tuyệt đối không query chéo bảng của service khác. Khi cần dữ liệu từ service khác, phải giao tiếp qua **REST nội bộ (có Service JWT)** hoặc **RabbitMQ events**.
- **AI Service** không có DB quan hệ riêng; nó dùng **Qdrant** làm **derived semantic index** (chỉ mục phái sinh từ dữ liệu công khai của Account/Learning, không phải nguồn sự thật).

### 2.2. Quản lý Schema bằng **Flyway** + Hibernate `validate`
- **Tại sao không dùng `hibernate.ddl-auto=update`?**
  - Trong dự án thực tế, để Hibernate tự sửa bảng rất nguy hiểm (không kiểm soát được thứ tự migration, dễ mất dữ liệu, không rollback/audit được).
  - EduConnect cấu hình `spring.jpa.hibernate.ddl-auto=validate` ở tất cả các service ([account](file:///d:/KL/khoaluan/KLTN_Edu/backend/account-service/src/main/resources/application.properties#L8), [learning](file:///d:/KL/khoaluan/KLTN_Edu/backend/learning-service/src/main/resources/application.properties#L8), [contract](file:///d:/KL/khoaluan/KLTN_Edu/backend/contract-service/src/main/resources/application.properties#L11)): **Flyway** là công cụ duy nhất tạo/nâng cấp bảng từ các file SQL phiên bản (`V1__...sql`, `V2__...sql`...), sau đó Hibernate khởi động lên chỉ **kiểm tra khớp** giữa Java `@Entity` và bảng thật trong PostgreSQL.
- **Mẹo kỹ thuật ăn điểm với Hội đồng:** Vì 4 service cùng kết nối vào `kltn_db`, nếu dùng chung bảng lịch sử mặc định `flyway_schema_history` sẽ bị xung đột version ngay lập tức! EduConnect giải quyết bằng cách **tách riêng bảng lịch sử Flyway cho từng service**:

| Service | Bảng lịch sử Flyway | Chuỗi Migration hiện tại | Các bảng nghiệp vụ cốt lõi |
| --- | --- | --- | --- |
| `account-service` | `flyway_account_schema_history` | `V1` → `V6` | `users`, `roles`, `refresh_sessions`, `otp`, `students`, `tutors`, `tutor_applications`, `wallet_ownership_challenges`, `staff_duty_roster` |
| `learning-service` | `flyway_learning_schema_history` | `V1` → `V20` | `catalog_subjects/levels`, `tutor_subject_registrations`, `tutor_availabilities`, `class_rooms`, `enrollment_requests`, `class_sessions`, `attendance`, `homework`, `reviews`, `community_posts`, `tutor_follows`, `learning_termination_command_inbox` |
| `contract-service` | `flyway_contract_schema_history` | `V1` → `V23` | `contract_agreements`, `contract_acceptances`, `contract_document_artifacts`, `escrow_payments`, `session_settlements`, `disputes`, `blockchain_transactions`, `processed_events`, `termination_cases`, `agreement_trial` |
| `notification-service` | `flyway_notification_schema_history` | `V1` → `V6` | `notifications`, `chat_conversations`, `chat_messages`, `chat_attachments` |

### 2.3. Chuẩn thiết kế DB nâng cao đã áp dụng (Để khoe kỹ năng Engineering)
- **Pessimistic Locking (`SELECT ... FOR UPDATE`) & PostgreSQL Advisory Lock:** Dùng để chống Race Condition (tranh chấp đồng thời) ở các điểm nóng:
  - Hai Staff bấm duyệt cùng một lớp/hồ sơ cùng lúc.
  - Học viên đăng ký hai lớp trùng lịch cùng lúc (khóa advisory theo `studentId`).
  - Đăng ký agreement lên Blockchain bị gọi đồng thời bởi scheduler và sự kiện sau khi ký.
  - Học viên cuối cùng opt-out làm hủy lớp đồng thời với một học viên khác vừa kích hoạt vào lớp.
- **Transactional Outbox & Command Inbox Pattern:** Lưu lệnh/sự kiện liên service vào DB (ví dụ `learning_termination_command_inbox` ở V18 Learning, `termination_notification_outbox` ở V18 Contract) để đảm bảo retry an toàn và **lũy đẳng (idempotent)** — không gửi trùng hay xử lý lặp khi mạng chập chờn.
- **Public Share UUID:** Tách `publicShareId` (UUID ẩn danh) khỏi khóa chính `id` tăng dần khi chia sẻ link lớp học/bài viết để tránh bị dò đoán ID (IDOR/enumeration).

---

## Phần 3. Luồng nghiệp vụ từ Đăng ký → Tạo lớp học → Điểm danh

Để trả lời mạch lạc câu hỏi *"Luồng tạo lớp học và vận hành lớp học của em diễn ra như thế nào?"*, hãy nhớ chuỗi 5 chặng liền mạch dưới đây:

### Chặng 1: Xác thực & Duyệt Gia sư (`account-service` + `learning-service`)
1. **Đăng ký & Xác thực:** User đăng ký → nhận **OTP qua email** → đăng nhập nhận cặp cookie **HttpOnly** (`access_token` 15 phút + `refresh_token` 7 ngày, lưu hash SHA-256 dưới DB, có token rotation) + cơ chế chống **CSRF** (`XSRF-TOKEN` / `X-XSRF-TOKEN`).
2. **Hồ sơ định danh Gia sư (KYC):** Tài khoản Gia sư mới có `TutorApplication.status = DRAFT` (chưa được mở lớp). Gia sư upload CCCD/Hộ chiếu lên S3 → nộp hồ sơ (`PENDING`) → **Staff đang trong ca trực** kiểm duyệt → `APPROVED`. Lúc này Account Service phát sự kiện qua RabbitMQ để đồng bộ quyền dạy sang Learning Service.
3. **Đăng ký chuyên môn (`TutorSubjectRegistration`):** Gia sư đã `APPROVED` chọn Môn học + Cấp học thuộc danh mục (Catalog) để đăng ký quyền dạy → Staff/Admin duyệt `APPROVED`.

### Chặng 2: Thiết lập lịch rảnh & Tạo lớp học (`learning-service`)
1. **Khai báo lịch rảnh (`tutor_availabilities`):** Gia sư cài đặt các khung giờ rảnh trong tuần.
2. **Tạo lớp học ([ClassRoomService.java](file:///d:/KL/khoaluan/KLTN_Edu/backend/learning-service/src/main/java/iuh/fit/learning_service/service/ClassRoomService.java)):** Khi Gia sư tạo lớp, hệ thống kiểm tra đồng thời 5 lớp ràng buộc cứng:
   - Gia sư phải có trạng thái định danh `APPROVED`.
   - Môn học & Cấp học phải nằm trong danh sách `TutorSubjectRegistration` đã được duyệt.
   - Lịch học của lớp phải **nằm gọn trong lịch rảnh** và **không trùng lịch** với các lớp đang hoạt động/đang giữ chỗ thanh lý của chính Gia sư đó.
   - **Quy tắc an toàn 48 giờ (CanonicalSessionPlanner):** Buổi học #1 bắt buộc phải cách thời điểm tạo lớp **≥ 48 giờ** để đảm bảo Học viên có đủ cửa sổ nạp cọc on-chain (> 24.5 giờ) ngay cả khi bật chính sách học thử (`ESCROW_TRIAL_ENABLED=true`).
   - Đính kèm đề cương/lộ trình (`Syllabus` lưu S3), học phí/buổi, số buổi, hình thức Online/Offline.
3. **Duyệt & Công bố lớp:** Lớp mới tạo ở trạng thái `PENDING_APPROVAL` → RabbitMQ báo Staff → Staff đang trực duyệt → lớp chuyển sang `PUBLISHED` và xuất hiện trên **Class Marketplace** (có thể tìm thủ công hoặc qua **AI Class Matching**).

### Chặng 3: Học viên tìm lớp & Gửi yêu cầu tham gia
1. Học viên tìm kiếm thủ công hoặc dùng **AI Matching**:
   - **Bước 1 (`Analyze`):** Gemini trích xuất nhu cầu tiếng Việt tự nhiên thành JSON có cấu trúc (môn, cấp, ngân sách, mục tiêu, điểm yếu...). Gemini **không** tự bịa ID môn hay điểm số.
   - **Bước 2 (`Ground`):** Logic Java chuẩn hóa (deterministic) ánh xạ môn/cấp sang ID thật của Learning và địa chỉ sang mã tỉnh/xã của Account.
   - **Bước 3 (`Match`):** Lọc cứng theo điều kiện hợp lệ (hard filters) → chấm điểm deterministic V1 → tăng cường bằng tìm kiếm ngữ nghĩa từ **Qdrant** (embedding 768 chiều từ `gemini-embedding-2`, boost tối đa `+3.0` điểm để AI không bao giờ đẩy một lớp/gia sư không đủ điều kiện lên đầu). Nếu Gemini/Qdrant lỗi, hệ thống **tự động fallback** về tìm kiếm chuẩn V1.
2. Học viên gửi **Yêu cầu tham gia (`PENDING`)**:
   - Ngay từ lúc `PENDING`, Learning Service dùng **PostgreSQL Advisory Lock theo `studentId`** để kiểm tra và giữ chỗ lịch học của Học viên, chống đăng ký trùng khung giờ (`409 STUDENT_SCHEDULE_CONFLICT`).

### Chặng 4: Ký hợp đồng & Ký quỹ (Chuyển giao sang `contract-service` + Blockchain)
- Gia sư **không được bấm "Chấp nhận" suông**. Khi chấp nhận yêu cầu học, Gia sư bắt buộc phải đọc điều khoản và **ký số EIP-712 bằng ví MetaMask** (miễn phí gas) → yêu cầu chuyển `ACCEPTED` và sinh hợp đồng (`contract_agreements`).
- Học viên đọc hợp đồng → **ký số EIP-712** → Backend đăng ký hợp đồng lên Blockchain → Học viên nạp tiền **USDC** vào Smart Contract → Khi event `AgreementFunded` xác nhận trên Blockchain, hợp đồng thành `ACTIVE`, học viên thành `ENROLLED` (chính thức vào lớp).

### Chặng 5: Học tập, Điểm danh độc lập & Bài tập
- Hệ thống sinh buổi học cuốn chiếu theo lịch.
- **Điểm danh độc lập:** Trong đúng khung giờ `[startTime, endTime)`, Gia sư và từng Học viên tự bấm điểm danh bằng tài khoản của mình (Gia sư không thể điểm danh hộ).
- **Cơ chế khóa phòng học & bài tập theo điểm danh:**
  - Tài liệu cấp lớp (`Classroom Materials`) & Đề cương (`Syllabus`): Học viên `ENROLLED` tải được ngay.
  - Link Google Meet/Zoom và Đề bài tập/Slide từng buổi (`Session Files`): **Chỉ mở khóa sau khi Học viên tự điểm danh thành công (`studentChecked = true`)** → giảm tình trạng học chui hoặc quên điểm danh dẫn đến tranh chấp tiền.
- Hết giờ học, scheduler tự chốt kết quả buổi học (`BOTH_PRESENT`, `STUDENT_ABSENT_TUTOR_PRESENT`, hoặc `TUTOR_ABSENT`) và gửi sang `contract-service` bằng Service JWT (`contract-settlement`) để bắt đầu quyết toán tiền trên Blockchain.

---

## Phần 4. Smart Contract: Viết bằng gì? Test & Deploy ra sao? Vận hành thế nào?

Đây là phần trọng tâm kỹ thuật mà Hội đồng chắc chắn sẽ hỏi sâu!

### 4.1. Viết Smart Contract bằng gì?
Toàn bộ mã nguồn nằm trong thư mục [blockchain/](file:///d:/KL/khoaluan/KLTN_Edu/blockchain):
- **Ngôn ngữ:** **Solidity `0.8.36`** ([EduConnectEscrow.sol](file:///d:/KL/khoaluan/KLTN_Edu/blockchain/src/EduConnectEscrow.sol)).
- **Thư viện bảo mật chuẩn công nghiệp:** **OpenZeppelin Contracts `5.7.0`**:
  - `AccessControl`: Phân quyền rõ 3 vai trò on-chain (`DEFAULT_ADMIN_ROLE`, `OPERATOR_ROLE`, `ARBITRATOR_ROLE`).
  - `ReentrancyGuard`: Chống tấn công tái nhập (reentrancy attack) trên mọi hàm chuyển tiền (`fundAgreement`, `finalizeSession`, `resolveTutorFraudDispute`, `cancelAgreementAndRefundUnused`).
  - `SafeERC20`: Chuyển token ERC-20 an toàn, kiểm tra số dư thực nhận (`balanceBefore / balanceAfter`) chống token lỗi hoặc token có phí chuyển.
  - `Pausable`: Cơ chế tạm dừng khẩn cấp khi phát hiện sự cố bảo mật.
- **Bộ công cụ phát triển (Framework):** **Foundry `1.7.1`** (nhanh hơn và chuẩn hiện đại hơn Hardhat/Truffle, viết test & deploy script ngay bằng Solidity):
  - `forge`: Biên dịch (compile), chạy unit/fuzz/invariant test, chạy script deploy và verify Etherscan.
  - `anvil`: Mạng Ethereum chạy local trên máy (`chainId = 31337`) để test end-to-end miễn phí, hỗ trợ tua thời gian (`evm_increaseTime`) để test cửa sổ khiếu nại 24 giờ chỉ trong 1 giây!
  - `cast`: Công cụ CLI gọi đọc/ghi trực tiếp vào smart contract khi debug.

### 4.2. Kiến trúc bên trong `EduConnectEscrow.sol` (Tại sao thiết kế như vậy?)
1. **Mô hình One Master Escrow (1 hợp đồng trung tâm cho toàn nền tảng):**
   - Thay vì mỗi lớp hay mỗi học viên lại deploy một Smart Contract mới (rất tốn gas deploy và cực khó theo dõi event), EduConnect chỉ deploy **1 Smart Contract duy nhất** (`EduConnectEscrow`).
   - Dữ liệu mỗi hợp đồng học viên được cô lập tuyệt đối bằng 2 bảng băm (mapping):
     - `mapping(bytes32 agreementId => Agreement)`
     - `mapping(bytes32 agreementId => mapping(bytes32 sessionId => SessionSettlement))`
   - **Lợi ích:** Cô lập rủi ro theo từng Học viên (**per-Student isolation**). Trong một lớp 5 học viên, nếu Học viên A khiếu nại buổi 3 thì **chỉ tiền buổi 3 của Học viên A bị giữ lại**, 4 học viên còn lại vẫn giải ngân bình thường cho Gia sư!
2. **Tài sản ký quỹ vs Phí Gas (Tuyệt đối không nhầm khi bảo vệ!):**
   - **Tiền học phí ký quỹ:** **USDC (ERC-20, 6 decimals)** — ổn định giá (stablecoin), không bị biến động giá như ETH. Trên Sepolia dùng **Circle Sepolia Test USDC** (`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`). Trên Anvil local dùng mock token `EduTestUSDC`.
   - **Sepolia ETH:** **CHỈ DÙNG LÀM PHÍ GAS** để trả cho mạng Ethereum thực thi giao dịch.
3. **Quy tắc chia tiền cứng trên Smart Contract (Basis Points `/ 10,000`):**
   - Không ai (kể cả Admin hay Backend) có thể tự ý sửa tỷ lệ ăn chia hay rút trộm tiền ký quỹ ra ví cá nhân! Smart Contract chỉ chuyển tiền theo đúng bảng công thức:

| Kết quả buổi học (`Outcome`) | Gia sư (`Tutor`) | Nền tảng (`Platform`) | Hoàn Học viên (`Student`) |
| --- | ---: | ---: | ---: |
| `BOTH_PRESENT` (Cả 2 có mặt) | **85%** (`8,500 bps`) | **15%** (`1,500 bps`) | **0%** |
| `STUDENT_ABSENT_TUTOR_PRESENT` (HV vắng, GS có mặt) | **45%** (`4,500 bps`) | **10%** (`1,000 bps`) | **45%** |
| `TUTOR_ABSENT` (GS vắng — bất kể HV có mặt hay không) | **0%** | **0%** | **100%** |
| Khiếu nại `BOTH_PRESENT` được duyệt (`complaintApproved=true`) | **0%** | **0%** | **100%** |
| Khiếu nại bị bác bỏ (`complaintApproved=false`) | **85%** | **15%** | **0%** |

> [!TIP]
> **Chi tiết làm tròn chống mất 1 wei:** Solidity không có số thập phân. Hợp đồng tính phần Tutor và Platform bằng phép chia nguyên làm tròn xuống (`floor`), sau đó `studentRefund = sessionAmount - tutorAmount - platformAmount`. Do đó bất biến kế toán `tutorAmount + platformAmount + studentRefund == sessionAmount` luôn đúng 100%.

### 4.3. Quy trình 5 bước từ Code Solidity → Deploy lên mạng Ethereum Sepolia

Toàn bộ lệnh chuẩn được đóng gói trong [blockchain/makefile](file:///d:/KL/khoaluan/KLTN_Edu/blockchain/makefile) và [DeployEduConnectEscrow.s.sol](file:///d:/KL/khoaluan/KLTN_Edu/blockchain/script/DeployEduConnectEscrow.s.sol):

1. **Bước 1 — Biên dịch & Kiểm tra chuẩn code:**
   ```bash
   cd blockchain
   forge fmt --check      # Kiểm tra format code Solidity
   forge lint             # Quét cảnh báo bảo mật/lint
   forge build            # Biên dịch .sol -> EVM bytecode & artifact trong out/
   ```
2. **Bước 2 — Kiểm thử tự động (Unit + Fuzz + Invariant Testing):**
   ```bash
   forge test -vvv        # Chạy toàn bộ test (V1: 35 tests; tổng V1+V2: 44 tests)
   ```
   *Giải thích với Hội đồng:* Ngoài Unit Test các luồng đúng/sai, em còn viết **Invariant Test** (`EduConnectEscrow.invariant.t.sol`) cho Foundry tự sinh hàng trăm chuỗi hành động ngẫu nhiên để chứng minh tổng số dư USDC trong contract không bao giờ nhỏ hơn tổng nghĩa vụ ký quỹ còn lại.
3. **Bước 3 — Xuất file ABI (Application Binary Interface):**
   ```bash
   ./scripts/export-abi.sh
   # Bên trong chạy: forge inspect src/EduConnectEscrow.sol:EduConnectEscrow abi --json > abi/EduConnectEscrow.json
   ```
   *ABI là gì?* Là bản mô tả JSON danh sách tất cả các hàm, tham số, kiểu dữ liệu và Event của Smart Contract để Backend (Java/Web3j) và Frontend (TypeScript/ethers.js) biết cách mã hóa (encode) lệnh gọi và giải mã (decode) event log từ Blockchain.
4. **Bước 4 — Deploy & Test End-to-End trên mạng Local (Anvil `31337`) trước:**
   ```bash
   # Terminal 1: Khởi động node Ethereum cục bộ
   anvil --silent --port 8545

   # Terminal 2: Chạy script deploy
   make deploy-anvil
   ```
   Script [DeployEduConnectEscrow.s.sol](file:///d:/KL/khoaluan/KLTN_Edu/blockchain/script/DeployEduConnectEscrow.s.sol#L22-L31) tự nhận diện `block.chainid == 31337` → deploy mới đồng tiền giả lập `EduTestUSDC` → deploy `EduConnectEscrow` trỏ vào token đó. Nhờ có Anvil, em có thể chạy lệnh `cast rpc evm_increaseTime 86401` để tua nhanh 24 giờ và kiểm tra luồng tự động giải ngân.
5. **Bước 5 — Deploy chính thức lên Ethereum Sepolia (`11155111`) & Verify Etherscan:**
   - **Chuẩn bị trước khi deploy:**
     - Tạo ví Deployer/Admin trên MetaMask và xin **Sepolia ETH** (từ faucet) để trả gas deploy.
     - Nhập Private Key vào **Foundry Encrypted Keystore** (`cast wallet import ...`) để **tuyệt đối không lưu raw private key trong code hay Git**.
     - Chuẩn bị RPC endpoint (Alchemy Sepolia), `PLATFORM_WALLET`, `ADMIN_WALLET`, và `ETHERSCAN_API_KEY`.
   - **Chạy lệnh deploy:**
     ```bash
     make deploy-sepolia
     # Chạy: forge script script/DeployEduConnectEscrow.s.sol:DeployEduConnectEscrow \
     #   --rpc-url "$SEPOLIA_RPC_URL" --account "$ACCOUNT" \
     #   --broadcast --verify --etherscan-api-key "$ETHERSCAN_API_KEY" -vvv
     ```
   - **Chuyện gì xảy ra khi lệnh chạy?**
     1. Script kiểm tra `block.chainid == 11155111` → **KHÔNG deploy mock token**, mà dùng trực tiếp địa chỉ **Circle Sepolia Test USDC** (`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`).
     2. Foundry ký giao dịch tạo contract bằng Keystore, gửi qua Alchemy RPC (`--broadcast`) lên mạng Sepolia.
     3. Mạng Sepolia đào block và trả về **địa chỉ hợp đồng thật trên chain**: `0x984bEc42561BBC9f63BEE4BA1469872cD369d3b3`.
     4. Cờ `--verify` tự động đẩy mã nguồn Solidity lên **Sepolia Etherscan** để bất kỳ ai (Học viên, Gia sư, Hội đồng) đều đọc được code công khai và kiểm chứng minh bạch.

### 4.4. Đưa Smart Contract vào hoạt động cùng Web & Backend như thế nào?

Sau khi có **Địa chỉ Contract** và **ABI**, hệ thống kết nối 3 thành phần (**Frontend — Backend — Blockchain**) theo mô hình phân quyền cực chặt:

```mermaid
sequenceDiagram
    autonumber
    actor Tutor
    actor Student
    participant Web as Frontend Web (ethers.js + MetaMask)
    participant BE as Contract Service (Java + Web3j)
    participant SC as EduConnectEscrow (Sepolia)
    participant LRN as Learning Service

    Note over Tutor,BE: 1. Ký hợp đồng Off-chain (0 Gas)
    Tutor->>Web: Ký EIP-712 Typed Data
    Web->>BE: Gửi chữ ký Tutor (recover signer khớp tutorWallet)
    Student->>Web: Ký EIP-712 Typed Data
    Web->>BE: Gửi chữ ký Student (recover signer khớp studentWallet)
    BE->>BE: Sinh PDF chính thức (poi-tl + Gotenberg) & lưu S3

    Note over BE,SC: 2. Đăng ký & Ký quỹ On-chain
    BE->>SC: [OPERATOR] registerAgreement(agreementId, student, tutor, termsHash, ...)
    SC-->>BE: Event AgreementRegistered (Poller ingest mỗi 15s)
    BE->>BE: Chuyển trạng thái WAITING_PAYMENT

    Student->>Web: Bấm Nạp cọc USDC
    Web->>SC: 1) USDC.approve(escrowAddress, totalAmount)
    Web->>SC: 2) escrow.fundAgreement(agreementId)
    SC-->>BE: Event AgreementFunded (Poller xác nhận đủ confirmations)
    BE->>BE: Agreement = ACTIVE, Escrow = LOCKED
    BE->>LRN: RabbitMQ contract.activated.v1 → Enrollment = ENROLLED

    Note over LRN,SC: 3. Học tập → Đề xuất quyết toán → Cửa sổ khiếu nại 24h → Giải ngân
    LRN->>BE: Gửi kết quả điểm danh buổi học (Service JWT)
    BE->>SC: [OPERATOR] proposeSessionSettlement(agreementId, sessionId, outcome, evidenceHash)
    SC-->>BE: Event SessionSettlementProposed (Mở đồng hồ 24h theo block.timestamp)

    alt Không có khiếu nại sau 24h
        BE->>SC: [OPERATOR] finalizeSession(agreementId, sessionId)
        SC->>Tutor: Chuyển 85% USDC (nếu BOTH_PRESENT)
        SC->>SC: Chuyển 15% USDC về platformWallet
        SC-->>BE: Event SessionSettled → Cập nhật ví & thông báo
    else Student khiếu nại trong 24h (với BOTH_PRESENT)
        BE->>SC: [OPERATOR] openTutorFraudDispute(agreementId, sessionId, evidenceHash)
        Note right of SC: Tiền bị đóng băng, không thể auto-finalize!
        BE->>SC: [ARBITRATOR] resolveTutorFraudDispute(approved/rejected, resolutionHash)
        SC-->>BE: Event SessionSettled → Hoàn 100% Student hoặc Trả 85/15
    end
```

#### Chi tiết kỹ thuật kết nối ở từng đầu:
1. **Phía Frontend ([web3Config.ts](file:///d:/KL/khoaluan/KLTN_Edu/frontend-web/src/web3/web3Config.ts)):**
   - Dùng **ethers.js + MetaMask / Reown AppKit (WalletConnect)**.
   - Khai báo `CONTRACT_ADDRESSES` (`0x984bEc...d3b3` và USDC `0x1c7D...7238`) và `ESCROW_ABI` / `ERC20_ABI`.
   - Đọc RPC công khai PublicNode qua biến `VITE_SEPOLIA_RPC_URL` — **tuyệt đối không nhúng Alchemy API key của Backend vào bundle JS trình duyệt**.
   - Trình duyệt chỉ thực hiện đúng 2 thao tác của người dùng cuối: **Ký EIP-712** (off-chain, 0 gas) và **Approve + Fund USDC** (`fundAgreement`).

2. **Phía Backend ([contract-service/application.properties](file:///d:/KL/khoaluan/KLTN_Edu/backend/contract-service/src/main/resources/application.properties)):**
   - Dùng thư viện **Web3j (Java)** kết nối Sepolia với cơ chế **Multi-RPC Failover** (ưu tiên **Alchemy**, tự động chuyển sang **PublicNode** nếu lỗi mạng/throttle `429`, sau 60s tự thử lại primary).
   - Cầm ví **Operator / Arbitrator** (`0x10dd719B6a13e9d275990d706C2640ab6F1CA28e`) thông qua biến môi trường bí mật `BLOCKCHAIN_OPERATOR_PRIVATE_KEY` (hoặc keystore cục bộ).
   - **Transaction Pipeline chống lỗi & mất gas:**
     - Mọi giao dịch gửi lên chain đều lưu xuống bảng `blockchain_transaction` (`CREATED → DISPATCHING → SUBMITTED → CONFIRMED | FAILED`).
     - Dùng **Pessimistic Lock theo địa chỉ người gửi** để xếp hàng tuần tự hóa `nonce`, tránh 2 luồng gửi cùng 1 nonce gây kẹt giao dịch.
     - Chạy **`eth_call` preflight** (mô phỏng trước khi ký) — nếu lệnh chắc chắn revert thì dừng ngay để không mất phí ETH gas oan!
   - **Event Poller (15 giây) & Receipt Reconciliation (90 giây):**
     - Liên tục quét log từ Smart Contract (chia nhỏ mỗi request `eth_getLogs` tối đa 10 blocks để tương thích gói Alchemy Free).
     - Chống xử lý lặp bằng bảng `processed_events` với khóa duy nhất `(chainId, transactionHash, logIndex)`.
     - **Nguyên tắc vàng (Blockchain Event-Driven Source of Truth):** Mọi chuyển trạng thái tài chính (`ACTIVE`, `SETTLED`, `REFUNDED`, `CANCELLED`) **CHỈ được ghi nhận sau khi Contract Service đọc và xác nhận Event phát ra từ Smart Contract**. Không bao giờ tin một cái `txHash` do trình duyệt gửi lên hay một lệnh chuyển raw ERC-20 `transfer` vào ví contract!

---

## Phần 5. Các điểm nổi bật nâng cao (Tạo ấn tượng mạnh với Hội đồng)

1. **Biên giới On-chain / Off-chain rõ ràng (Privacy & Cost):**
   - **On-chain:** Chỉ lưu địa chỉ ví, số tiền, hạn chót, trạng thái và các mã băm `bytes32` (`termsHash`, `evidenceHash`, `resolutionHash`). **KHÔNG đưa dữ liệu cá nhân (PII), CCCD, toàn văn hợp đồng hay file bằng chứng lên Blockchain** → vừa tuân thủ quyền riêng tư vừa tiết kiệm gas cực lớn.
   - **Off-chain:** Toàn văn hợp đồng PDF, ảnh/video bằng chứng tối đa 50MB lưu trên **AWS S3**, kèm mã băm **SHA-256** trong PostgreSQL để bất kỳ lúc nào cũng kiểm chứng được file không bị chỉnh sửa.
2. **Bảo chứng thực tế trên Ethereum Sepolia (Live Evidence):**
   - Hợp đồng thật đã verify: `0x984bEc42561BBC9f63BEE4BA1469872cD369d3b3`.
   - Đã có các giao dịch thật chạy qua VPS production: nạp cọc `4.80 USDC`, quyết toán `BOTH_PRESENT` (`0.51` Tutor + `0.09` Platform), hoàn tiền `TUTOR_ABSENT` (`0.60` Student), và thanh lý chấm dứt hợp đồng hoàn cọc `4.80 USDC`.
3. **Chính sách nâng cao & Rollout an toàn (Feature Flags):**
   - **Học thử / Cooling-Off (`ESCROW_TRIAL_ENABLED=true`):** Cho phép học viên trải nghiệm buổi 1 và rút lui tự động trước buổi 2 nếu không phù hợp (tự hủy lớp nếu là học viên cuối cùng).
   - **Quản trị gia sư vắng 3 buổi liên tiếp (`TUTOR_ABSENCE_GOVERNANCE_MODE=SHADOW`):** Đã code và chạy chế độ quan sát (`SHADOW`) trên production, chưa bật cưỡng chế (`ENFORCE`) cho tới khi hoàn tất canary — thể hiện tư duy vận hành hệ thống thực tế, cẩn trọng.
   - **Smart Contract V2 (`EduConnectEscrowV2.sol`):** Đã hoàn thiện code & pass 44/44 Foundry test (thêm `rescueERC20` có bảo vệ `totalEscrowLiability` không đụng tiền học viên, `batchCancelAgreementsAndRefundUnused` hủy cả lớp trong 1 tx tiết kiệm gas, và mở rộng khiếu nại đa kịch bản), sẵn sàng lộ trình nâng cấp tương lai.
4. **Full Auto-CD lên VPS Production:**
   - Nhánh làm việc `feature/quocthai` → tạo Pull Request vào `main` (có Branch Protection) → **GitHub Actions CI** chạy test toàn bộ backend + build frontend → Merge → tự động build & push **7 Docker images** lên GHCR → SSH deploy tự động lên VPS Ubuntu có backup DB và healthcheck.

---

## Phần 6. Bộ 10 câu hỏi "xoáy" Hội đồng hay hỏi & Cách trả lời chuẩn điểm 10

### Câu 1: *"Tại sao dự án em dùng 1 database PostgreSQL chung mà lại gọi là kiến trúc nhiều service? Đây có phải Microservices không?"*
> **Trả lời chuẩn:** Dạ không phải Microservices mà là **Service-Based Architecture**. Chúng em tách 5 service nghiệp vụ + 1 Gateway theo ranh giới domain để dễ phát triển và mở rộng, nhưng dùng chung một PostgreSQL instance để phù hợp tài nguyên vận hành khóa luận. Tuy dùng chung DB vật lý, chúng em vẫn giữ chặt kỷ luật **Logical Data Ownership**: mỗi service chỉ sở hữu các bảng của riêng mình, dùng bảng lịch sử **Flyway riêng** (`flyway_account_schema_history`, `flyway_learning_schema_history`...) kết hợp `ddl-auto=validate`, và tuyệt đối không query SQL chéo bảng giữa các service mà giao tiếp qua REST nội bộ có Service JWT hoặc RabbitMQ.

### Câu 2: *"Tại sao em chọn USDC làm tiền ký quỹ mà không dùng thẳng ETH trên Sepolia?"*
> **Trả lời chuẩn:** Dạ vì ETH có biến động tỷ giá rất mạnh — nếu học viên đóng 1 khóa học kéo dài 1-2 tháng bằng ETH, chỉ cần ETH giảm 20% thì gia sư hoặc học viên sẽ chịu thiệt hại ngay. Do đó EduConnect dùng **USDC (ERC-20 stablecoin neo theo USD, 6 chữ số thập phân)** làm tài sản ký quỹ để ổn định giá trị học phí; còn **Sepolia ETH chỉ dùng làm phí gas** cho mạng Ethereum.

### Câu 3: *"Vì sao học viên nạp tiền lại phải gọi 2 bước `approve` rồi mới `fundAgreement`, sao không chuyển thẳng USDC vào địa chỉ Smart Contract cho nhanh?"*
> **Trả lời chuẩn:** Dạ đây là chuẩn bảo mật của ERC-20 (`approve` + `transferFrom`). Nếu người dùng tự chuyển thẳng (raw ERC-20 `transfer`) vào địa chỉ hợp đồng thì hàm `fundAgreement` không được thực thi, hợp đồng không biết khoản tiền đó của `agreementId` nào, không kiểm tra được hạn thanh toán và không phát ra event `AgreementFunded`. Thực tế trong quá trình thử nghiệm chúng em từng gặp 4 giao dịch nạp nhầm dạng raw transfer và đã phải cách ly (`legacy_excluded`), đồng thời ở bản **Smart Contract V2** chúng em đã thiết kế hàm `rescueERC20` đi kèm biến `totalEscrowLiability` để xử lý lượng tiền gửi nhầm mà tuyệt đối không đụng vào tiền ký quỹ của các hợp đồng hợp lệ.

### Câu 4: *"Nếu Backend của em bị hack hoặc Admin nổi lòng tham, có thể lấy Private Key Operator để rút hết tiền USDC trong Smart Contract không?"*
> **Trả lời chuẩn:** Dạ **KHÔNG THỂ**. Trong `EduConnectEscrow.sol` V1 hoàn toàn không có hàm `withdraw` tự do nào cho Admin hay Operator. Mọi luồng tiền ra khỏi hợp đồng đều bị khóa cứng vào 3 địa chỉ đã chốt bất biến từ đầu (`student`, `tutor`, `platformWallet`) theo đúng tỷ lệ cứng (`85/15`, `45/10/45`, `0/0/100`) và đúng máy trạng thái (chỉ giải ngân sau 24 giờ không khiếu nại, hoặc hoàn 100% về ví `student` khi hủy/duyệt khiếu nại).

### Câu 5: *"Tại sao ký hợp đồng không ghi lên Blockchain mà dùng EIP-712 off-chain?"*
> **Trả lời chuẩn:** Dạ nếu bắt Gia sư và Học viên mỗi lần ký hợp đồng phải gửi giao dịch on-chain thì cả hai đều phải tốn phí ETH gas và chờ đào block rất phiền hà. Nhờ chuẩn **EIP-712 Typed Data**, hai bên ký bằng ví MetaMask hoàn toàn **miễn phí gas (gasless)** và tức thì; Backend dùng thuật toán mật mã (`ecrecover`) xác minh chữ ký khớp đúng địa chỉ ví, băm toàn bộ điều khoản thành `termsHash` (`bytes32`) rồi mới đưa mã băm này lên Blockchain ở bước `registerAgreement`. Vừa tiết kiệm chi phí, vừa giữ bằng chứng chống chối bỏ (non-repudiation).

### Câu 6: *"Cửa sổ khiếu nại 24 giờ tính từ lúc nào? Nếu server backend bị sập đúng lúc hết 24 giờ thì tiền có bị mất không?"*
> **Trả lời chuẩn:** Cửa sổ 24 giờ được Smart Contract khóa bằng **`block.timestamp` tính từ lúc đề xuất quyết toán (`proposeSessionSettlement`) được xác nhận on-chain**, không tính từ giờ tan học hay giờ máy chủ local. Nếu server backend sập thì không có giao dịch nào được gửi đi trong lúc tắt; khi server khởi động lại, các **scheduler quét bền vững** (Learning 60s, Contract 60s, Event Poller 15s, Receipt Reconciliation 90s) tự động bắt kịp (catch-up) và hoàn tất giải ngân mà không mất tiền hay bỏ sót giao dịch. Đặc biệt, bất kỳ buổi nào đang bị khiếu nại (`DISPUTED`) sẽ bị Smart Contract chặn cứng, **không bao giờ bị tự động giải ngân**.

### Câu 7: *"Một lớp có 5 học viên, 1 bạn khiếu nại thì 4 bạn kia có bị treo tiền không?"*
> **Trả lời chuẩn:** Dạ không ạ. EduConnect áp dụng mô hình **per-Student Escrow**: mỗi học viên có một `agreementId` riêng biệt. Trong Smart Contract, trạng thái quyết toán được lưu theo cặp `(agreementId, sessionId)`. Nên khi Học viên A khiếu nại, chỉ tiền của Học viên A bị đóng băng chờ phân xử; 4 học viên còn lại vẫn tự động giải ngân bình thường cho Gia sư sau 24 giờ.

### Câu 8: *"AI Matching của em có bị hiện tượng LLM 'ảo giác' (hallucination) — ví dụ bịa ra môn học hay giới thiệu nhầm gia sư chưa được duyệt không?"*
> **Trả lời chuẩn:** Dạ chúng em thiết kế kiến trúc **3 bước tách biệt `Analyze → Ground → Match`** để triệt tiêu hoàn toàn rủi ro này:
> 1. **Gemini LLM** chỉ đóng vai trò đọc ngôn ngữ tự nhiên để trích xuất ý định (`Analyze`), tuyệt đối không sinh ID, không chấm điểm và không quyết định kết quả.
> 2. **Grounding** bằng code Java thuần ánh xạ về danh mục môn/cấp/địa phương thật trong DB.
> 3. **Hard Filtering & Matching** luôn chạy bộ lọc cứng từ dữ liệu gốc của Account/Learning (bắt buộc Gia sư `APPROVED`, lớp `PUBLISHED`, còn chỗ, khớp lịch). **Qdrant Semantic Search** chỉ được phép cộng tối đa `+3.0` điểm ưu tiên thứ hạng trên tập ứng viên đã vượt qua lọc cứng — nếu Gemini hoặc Qdrant lỗi, hệ thống tự động fallback về công thức chấm điểm chuẩn V1.

### Câu 9: *"Tại sao trình duyệt của em lưu JWT trong HttpOnly Cookie thay vì `localStorage`? Có sợ bị tấn công CSRF không?"*
> **Trả lời chuẩn:** Dạ lưu JWT ở `localStorage` rất dễ bị đánh cắp nếu dính lỗ hổng XSS (JavaScript đọc được trực tiếp). EduConnect lưu cả `access_token` (15 phút) và `refresh_token` (7 ngày, lưu hash SHA-256 và xoay vòng trên server) trong **HttpOnly Cookie** để JavaScript hoàn toàn không chạm tới được. Và vì dùng cookie nên chúng em chủ động bật bảo vệ **CSRF** (`CookieCsrfTokenRepository` phát `XSRF-TOKEN`, frontend gửi kèm header `X-XSRF-TOKEN` cho mọi request ghi) cùng chính sách CORS chặt chẽ theo từng origin.

### Câu 10: *"Vì sao phải tách khóa ví Blockchain với khóa SSH deploy VPS? Và triển khai thực tế của em chạy ở đâu?"*
> **Trả lời chuẩn:** Dạ để tuân thủ nguyên tắc phân tách đặc quyền (Separation of Privileges): khóa SSH `ed25519` nằm trong GitHub Secrets chỉ phục vụ GitHub Actions tự động triển khai Docker containers lên VPS Ubuntu qua script `/usr/local/sbin/educonnect-release`; còn khóa ví Operator Blockchain (`BLOCKCHAIN_OPERATOR_PRIVATE_KEY`) chỉ nằm cục bộ trong `.env` bảo mật trên VPS để Contract Service ký giao dịch Sepolia — không hề lưu trên GitHub. Hai khóa hoàn toàn độc lập để giảm thiểu bán kính ảnh hưởng nếu một trong hai kênh bị lộ.
