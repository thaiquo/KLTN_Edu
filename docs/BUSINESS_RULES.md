# EduConnect Business Rules

## 1. Actors

- Guest: người dùng chưa đăng nhập, được đăng ký và tra cứu thông tin công khai.
- Student: học viên sử dụng nền tảng để tìm kiếm, kết nối, học tập, quản lý hợp đồng và thanh toán.
- Tutor: gia sư cung cấp hoạt động giảng dạy, quản lý hồ sơ/lớp học/hợp đồng và theo dõi thu nhập.
- Staff: nhân viên vận hành, kiểm duyệt, giám sát, xử lý vi phạm/khiếu nại và hỗ trợ người dùng.
- Admin: quản trị hệ thống, danh mục, người dùng, Blockchain, thanh toán và báo cáo.

## 2. Role Model

Target baseline có 5 nhóm tác nhân: Guest, Student, Tutor, Staff, Admin.

Student và Tutor là hai vai trò nghiệp vụ chính trong quá trình kết nối và học tập. Một người dùng có thể đi theo luồng học viên hoặc gia sư tùy hồ sơ và trạng thái xét duyệt. Source hiện tại có role model và active role trong JWT, phù hợp với định hướng nhiều vai trò nhưng chi tiết current implementation thuộc `docs/IMPLEMENTATION_STATUS.md`.

## 3. Business Capabilities by Actor

### Guest

- Đăng ký tài khoản.
- Tra cứu thông tin công khai về gia sư, lớp học tuyển sinh và bài đăng tìm gia sư.

### Student

- Quản lý yêu cầu tham gia lớp.
- Quản lý thông tin cá nhân.
- Quản lý hợp đồng với Tutor.
- Quản lý bài đăng tìm gia sư.
- Quản lý tin nhắn với Tutor.
- Xem thông tin lớp học.
- Quản lý bài tập: xem bài tập, nộp bài, xem kết quả.
- Quản lý thanh toán phía học viên: ký quỹ, theo dõi trạng thái ký quỹ, lịch sử thanh toán/giải ngân liên quan.

### Tutor

- Quản lý hồ sơ gia sư và trạng thái xét duyệt.
- Quản lý yêu cầu tham gia lớp.
- Quản lý lịch rảnh.
- Quản lý lớp học.
- Quản lý buổi học và điểm danh.
- Quản lý bài tập: tạo/cập nhật bài tập, xem bài nộp, chấm điểm.
- Quản lý hợp đồng với Student.
- Quản lý tin nhắn với Student.
- Theo dõi thu nhập và các khoản giải ngân phát sinh từ hoạt động giảng dạy.

### Staff

- Kiểm duyệt nội dung như hồ sơ gia sư và bài đăng tìm gia sư theo phạm vi quy định.
- Quản lý vi phạm.
- Giám sát lớp học.
- Xử lý khiếu nại.
- Hỗ trợ người dùng.
- Staff đăng ký ca rảnh như nguyện vọng. Admin có quyền tạo lịch trống và tự phân công dù chưa có đăng ký; thuật toán chỉ gợi ý theo lịch rảnh, chống trùng ngày và cân bằng ca. Admin được chỉnh và là người duy nhất công bố lịch chính thức. Phân ca Staff không gọi AI Service/Gemini.
- Nếu nghỉ đột xuất, Admin trao đổi với Staff khác, cập nhật người nhận thay kèm lý do; mọi thay đổi được audit và người thay vẫn phải bắt đầu ca mới có quyền ghi.
- Với thao tác ghi nghiệp vụ, Staff phải được phân đúng ca, đã bấm bắt đầu ca và ca vẫn đang diễn ra. Nút nhận ca mở từ 15 phút trước giờ bắt đầu và tiếp tục mở xuyên suốt đến ngay trước giờ kết thúc; nhận ca trễ không làm mất quyền của phần thời gian còn lại. Ngoài ca Staff chỉ được xem trong phạm vi hiện có.
- Hàng chờ lớp `PENDING_APPROVAL` là hàng đợi dùng chung. Sau khi một Staff duyệt hoặc từ chối, backend tự giới hạn lớp, chi tiết, thống kê, hợp đồng, khiếu nại và hồ sơ chấm dứt liên quan theo email Staff phụ trách; màn lớp Staff tiếp tục theo dõi trạng thái hiện tại và tiến độ buổi học của chính các lớp này. Phạm vi bảo mật không phụ thuộc frontend gửi `reviewedByMe`.
- Trạng thái đang trực không mở rộng quyền: Staff vẫn không được làm nghiệp vụ Admin-only và vẫn chịu reviewer/assignee/ownership rule.
- Báo cáo nghiệp vụ tổng hợp và nhật ký thao tác liên nhân viên là chức năng Admin-only. Staff chỉ xem hàng đợi, lịch trực và dữ liệu nghiệp vụ trong phạm vi được giao; không được theo dõi báo cáo hiệu suất của Staff khác.
- Khi Admin thay người trực, lý do và lịch sử thay đổi phải được lưu; người cũ mất quyền ghi ngay, người mới phải nhận ca trước khi thao tác.

### Admin

- Quản lý người dùng.
- Quản lý danh mục, bao gồm cấp học và môn học.
- Quản lý Blockchain: tra cứu hợp đồng và xác minh tính toàn vẹn thông tin hợp đồng đã ghi nhận.
- Quản lý thanh toán ở góc độ quản trị/giám sát giao dịch.
- Báo cáo thống kê người dùng, lớp học, hợp đồng và doanh thu.

## 4. Use Case Baseline

| UC | Use Case | Actor | Target |
|---|---|---|---|
| UC001 | Đăng ký | Guest | Tạo tài khoản để tham gia hệ thống. |
| UC002 | Đăng nhập | Student, Tutor, Staff, Admin | Xác thực để truy cập nghiệp vụ theo vai trò. |
| UC003 | Tra cứu | Guest | Tra cứu thông tin công khai. |
| UC004 | Quản lý yêu cầu tham gia lớp | Student | Gửi, theo dõi, hủy yêu cầu tham gia lớp. |
| UC005 | Quản lý thông tin cá nhân | Student | Cập nhật và quản lý thông tin cá nhân. |
| UC006 | Quản lý hợp đồng | Student, Tutor | Hai bên xem, theo dõi trạng thái, ký hoặc từ chối hợp đồng theo nghiệp vụ. |
| UC007 | Quản lý bài đăng tìm gia sư | Student | Tạo và quản lý nhu cầu tìm gia sư. |
| UC008 | Quản lý tin nhắn | Student, Tutor | Trao đổi tin nhắn hai chiều giữa Student và Tutor. |
| UC009 | Xem thông tin lớp học | Student | Xem thông tin lớp mình quan tâm hoặc tham gia. |
| UC010 | Quản lý bài tập | Student | Xem bài tập, nộp bài, xem kết quả. |
| UC011 | Quản lý thanh toán | Student | Thực hiện và theo dõi thanh toán/ký quỹ phía học viên. |
| UC012 | Quản lý hồ sơ gia sư | Tutor | Gửi, cập nhật và theo dõi hồ sơ xét duyệt. |
| UC013 | Quản lý yêu cầu tham gia lớp | Tutor | Xem, chấp nhận hoặc từ chối yêu cầu tham gia lớp. |
| UC014 | Quản lý lịch rảnh | Tutor | Cập nhật thời gian có thể giảng dạy. |
| UC015 | Quản lý lớp học | Tutor | Tạo, cập nhật, quản lý lớp tuyển sinh và danh sách học viên. |
| UC016 | Quản lý buổi học | Tutor | Tạo/cập nhật buổi học và điểm danh. |
| UC017 | Quản lý bài tập | Tutor | Tạo, cập nhật, xem bài nộp và chấm điểm. |
| UC018 | Theo dõi thu nhập | Tutor | Theo dõi khoản giải ngân và lịch sử thu nhập. |
| UC019 | Kiểm duyệt nội dung | Staff | Kiểm duyệt nội dung cần xác minh. |
| UC020 | Quản lý vi phạm | Staff | Tiếp nhận/xem báo cáo vi phạm và đề xuất xử lý. |
| UC021 | Giám sát lớp học | Staff | Theo dõi hoạt động lớp học để phát hiện trường hợp cần can thiệp. |
| UC022 | Xử lý khiếu nại | Staff | Tiếp nhận, xem minh chứng và cập nhật kết quả xử lý. |
| UC023 | Hỗ trợ người dùng | Staff | Hỗ trợ Student/Tutor khi phát sinh vấn đề. |
| UC024 | Quản lý người dùng | Admin | Quản lý thông tin và trạng thái tài khoản. |
| UC025 | Quản lý danh mục | Admin | Quản lý dữ liệu dùng chung như cấp học và môn học. |
| UC026 | Quản lý Blockchain | Admin | Theo dõi, tra cứu, kiểm chứng dữ liệu Blockchain liên quan hợp đồng. |
| UC027 | Quản lý thanh toán | Admin | Theo dõi trạng thái và tra cứu giao dịch ở góc độ quản trị. |
| UC028 | Báo cáo thống kê | Admin | Xem thông tin tổng hợp phục vụ quản trị. |

## 5. Core Business Rules

- Account/Role: người dùng đăng ký, xác thực và sử dụng hệ thống theo vai trò được cấp.
- Tutor approval: Tutor cần hồ sơ định danh đáp ứng điều kiện xét duyệt trước khi dùng đầy đủ chức năng gia sư.
- Tutor application lifecycle: Tutor mới đăng ký và xác thực email có tài khoản/role Tutor nhưng hồ sơ xét duyệt bắt đầu ở `TutorApplication.status=DRAFT`, nghĩa là chưa gửi cho Staff. Hồ sơ xét duyệt hiện chỉ yêu cầu giấy tờ định danh: CCCD/CMND hai mặt hoặc hộ chiếu. `PENDING` chỉ áp dụng cho hồ sơ đã được Tutor submit và đang chờ Staff xét duyệt. `REJECTED` có thể chỉnh sửa/resubmit về `PENDING`; `APPROVED` mở quyền Tutor đầy đủ.
- Tutor teaching setup: đăng ký lớp học, môn/lĩnh vực dạy và các nghiệp vụ giảng dạy đầy đủ thuộc giai đoạn sau khi Tutor đã `APPROVED`, không phải điều kiện bắt buộc của hồ sơ xét duyệt ban đầu.
- Tutor restricted mode: Tutor có hồ sơ `DRAFT`, `PENDING` hoặc `REJECTED` vẫn được đăng nhập/switch sang ngữ cảnh Gia sư để xem trạng thái, cập nhật hồ sơ, upload tài liệu và gửi/gửi lại hồ sơ theo flow hiện có. Chỉ Tutor `APPROVED` mới được dùng đầy đủ các chức năng giảng dạy.
- Tutor profile: hồ sơ gia sư cung cấp thông tin để hệ thống và Staff xác minh.
- Search: Guest và user có thể tra cứu thông tin công khai; thao tác nghiệp vụ yêu cầu đăng nhập.
- Join request: Student gửi yêu cầu tham gia lớp; Tutor xử lý tập trung tại màn hình **Yêu cầu học** theo trạng thái và điều kiện lớp. Chấp nhận không phải là thao tác đổi trạng thái trực tiếp: Tutor phải xem điều khoản và ký hợp đồng EIP-712 thành công trước khi hệ thống liên kết `agreementId` và chuyển yêu cầu sang `ACCEPTED`. Các màn hình Tổng quan/Quản lý lớp chỉ hiển thị hoặc dẫn tới luồng tập trung này, không được cung cấp đường chấp nhận trực tiếp bỏ qua chữ ký.
- Class: Tutor tạo/quản lý lớp tuyển sinh; Student xem thông tin lớp; Admin giám sát toàn bộ lớp và Staff giám sát các lớp do chính mình xử lý, bao gồm trạng thái hoàn thành và tiến độ số buổi thực tế theo phạm vi.
- Contract: khi Student và Tutor đạt thỏa thuận, hai bên cùng tham gia quản lý hợp đồng.
- Learning: quá trình học gồm lớp học, buổi học, điểm danh và các hoạt động theo dõi tiến độ.
- Session: dữ liệu buổi học là cơ sở quan trọng phục vụ theo dõi tiến độ và settlement.
- Homework: Tutor giao/chấm bài; Student nộp bài và xem kết quả.
- Messaging: Student và Tutor trao đổi tin nhắn để hỗ trợ kết nối, thỏa thuận và sử dụng nền tảng.
- Payment: Student thực hiện nghiệp vụ thanh toán/ký quỹ phía học viên.
- Income: Tutor theo dõi khoản thu nhập/giải ngân, không đồng nhất với Student payment.
- Complaint: khi phát sinh vấn đề, Staff tiếp nhận và xử lý khiếu nại theo quy trình.

### Quy tắc khiếu nại và quyết toán theo buổi

- Mỗi học viên có một hợp đồng escrow riêng với gia sư. Vì vậy điểm danh, đề xuất quyết toán, khiếu nại và giải ngân của cùng một buổi được xử lý độc lập theo từng học viên, không khóa toàn bộ lớp.
- Tutor và từng Student tự điểm danh bằng tài khoản của mình trong đúng ngày và khung giờ `[startTime, endTime)`. Tutor không được điểm danh hộ Student; Tutor chỉ được xem danh sách ai đã/chưa điểm danh.
- Nếu Tutor có mặt và Student có mặt: `BOTH_PRESENT`, trả 85% Tutor, 15% Platform.
- Nếu Tutor có mặt và Student vắng: `STUDENT_ABSENT_TUTOR_PRESENT`, trả 45% Tutor, 10% Platform và hoàn 45% Student.
- Nếu Tutor vắng, không phụ thuộc Student có mặt hay vắng: `TUTOR_ABSENT`, hoàn 100% Student.
- Tỷ lệ được tính theo USDC base units: phần Tutor và Platform làm tròn xuống riêng; phần còn lại hoàn Student để tổng payout/refund luôn bằng đúng giá một buổi.
- Cửa sổ khiếu nại 24 giờ bắt đầu khi đề xuất settlement được xác nhận on-chain. Nếu hệ thống tắt trước khi đề xuất được xác nhận thì 24 giờ chưa bắt đầu.
- Học viên và gia sư chỉ được gửi khiếu nại cho hợp đồng của chính mình khi đề xuất quyết toán còn trong cửa sổ 24 giờ và chưa giải ngân.
- Ngay khi yêu cầu khiếu nại hợp lệ được ghi nhận, settlement của học viên liên quan chuyển sang trạng thái giữ tiền; tác vụ giải ngân hết hạn 24 giờ không được chọn settlement này.
- Khi học viên khiếu nại, gia sư của lớp được thông báo ngay và được xem nội dung, bằng chứng của học viên; gia sư có thể gửi giải trình/bằng chứng riêng cho Staff/Admin.
- Với khiếu nại do học viên gửi, gia sư có 24 giờ tính từ `submittedAt` của đơn để nộp hoặc cập nhật giải trình. Admin/Staff phụ trách được phân xử ngay khi gia sư đã phản hồi; nếu chưa có phản hồi thì chỉ được phân xử từ lúc hết 24 giờ.
- Sau khi hết hạn giải trình, gia sư không được nộp/cập nhật thêm. Admin/Staff không có hạn chót bắt buộc phải phân xử; settlement tiếp tục ở trạng thái giữ tiền cho đến khi phán quyết on-chain hoàn tất.
- Khi gia sư chủ động khiếu nại, nội dung, bằng chứng và kết quả xử lý là báo cáo riêng cho Staff/Admin; học viên liên quan không được xem hồ sơ khiếu nại này.
- Admin hoặc Staff phụ trách lớp là bên phân xử. Với Smart Contract V1 hiện tại, luồng phân xử on-chain chỉ áp dụng an toàn cho đề xuất `BOTH_PRESENT`; các loại kết quả điểm danh khác cần phiên bản hợp đồng mới trước khi mở rộng khiếu nại on-chain.
- Lý do khiếu nại dạng text là bắt buộc. File evidence là tùy chọn và hỗ trợ ảnh, video, audio, PDF, TXT, Word và Excel tối đa 50 MB; object lưu trên storage/S3, metadata và SHA-256 lưu trong PostgreSQL.
- Khóa link phòng học trực tuyến và bài tập buổi học trước khi điểm danh: Student chỉ được đọc link Google Meet/Zoom/Teams và nội dung/file bài tập sau khi đã tự điểm danh thành công (`studentChecked = true`) trong khung giờ học. Đây là ràng buộc giảm trường hợp vào học nhưng không ghi nhận attendance.
- **Tài liệu môn học cấp lớp (Classroom Materials)**: Gia sư có thể tải lên nhiều tài liệu học tập cấp lớp (PDF, slide, giáo trình, bài tập lớn...). Lưu trữ trên AWS S3 (`classroom_materials`). Học viên đã tham gia lớp (enrolled) và Gia sư có quyền xem danh sách và tải trực tiếp tài liệu về máy bất kỳ lúc nào **mà không cần phải điểm danh**.
- **Lộ trình học (Syllabus)**: Gia sư có thể tải lên 1 file tài liệu lộ trình / đề cương môn học khi tạo hoặc cập nhật lớp. Lưu trên S3 (`class_rooms.syllabus_file_key`). Học viên có nút tải trực tiếp về máy.
- **Tài liệu & Đề bài tập theo từng buổi học (Session Files - Gated by Check-in)**: Gia sư tải lên tối đa 5 file bài tập (`ASSIGNMENT`) và các file slide bài giảng (`MATERIAL`) theo từng buổi học. Lưu trên S3 (`session_files`). Học viên **bắt buộc phải điểm danh vào học thành công** thì mới mở khóa xem đề bài và tải các file tài liệu / bài tập của buổi học đó.
  - Khi lưu bài tập của buổi học, **tiêu đề, mô tả và hạn nộp** là ba trường bắt buộc; giá trị chỉ gồm khoảng trắng không hợp lệ. Hạn nộp phải bằng hoặc sau thời điểm bắt đầu buổi học. File đính kèm, link ngoài, slide/bài giảng và ghi chú tài liệu vẫn là tùy chọn.
- **Nộp bài tập của học viên & Chấm điểm của gia sư**:
  - Học viên nộp bài làm bằng **file thật (lưu trữ trên S3)**: `classes/{classId}/sessions/{sessionId}/submissions/{studentId}/...`. Đường link ngoài (Google Drive, GitHub...) chỉ là tùy chọn ghi chú bổ sung.
  - Học viên nộp bài theo hạn nộp (deadline) gia sư đã đặt. Nộp muộn sau deadline sẽ được hệ thống gắn nhãn `NỘP MUỘN`.
  - Trong thời gian còn hạn nộp, học viên có quyền gỡ bỏ hoặc tải lên file bài làm mới thay thế. Khi thay thế hoặc gỡ bỏ, hệ thống tự động xóa file cũ trên AWS S3 (`s3Client.deleteObject`) để tránh rác và tiết kiệm dung lượng lưu trữ.
  - Giao diện người dùng sử dụng thuật ngữ nghiệp vụ thân thiện ("Đã nộp bài thành công", "Tải bài nộp"...), loại bỏ hoàn toàn thuật ngữ kỹ thuật hạ tầng (như S3 bucket, S3 key).
  - Gia sư và chính học viên đó có nút tải file bài nộp từ S3 về máy bằng Presigned URL bảo mật.
  - Gia sư chấm điểm (dạng điểm 0-10, hoặc Đạt/Chưa đạt) và gửi nhận xét chi tiết cho từng học viên.
- **Màn hình Quản lý bài tập trên Sidebar**:
  - Phía Gia sư có mục **Quản lý bài tập** (`/portal/tutor/homework`): 
    - Thống kê chuẩn xác 4 chỉ số nghiệp vụ: `Buổi đã giao bài tập`, `Tổng bài học viên đã nộp`, `Bài đang chờ chấm điểm`, `Bài đã chấm điểm xong` (chỉ tính toán trên các buổi thực tế có bài tập, không đếm sai các buổi không giao bài).
    - Mặc định chỉ hiển thị các buổi học có bài tập, có tùy chọn xem tất cả buổi để giao bài mới khi cần.
    - Hỗ trợ 2 chế độ xem khi chấm: **Chế độ Chấm chi tiết (Split View)** với tìm kiếm/lọc học viên, mẫu nhận xét nhanh và nút "Lưu & Sang học viên tiếp theo"; **Chế độ Bảng điểm cả lớp (Classroom Table View)** hiển thị dạng bảng tổng hợp toàn bộ sĩ số, điểm danh, nộp bài, điểm số và nhận xét.
  - Phía Học viên có mục **Bài tập về nhà** (`/portal/student/homework`): lọc theo lớp, hiển thị trạng thái nộp bài, cảnh báo khóa nếu chưa điểm danh, modal nộp bài hỗ trợ chọn file, gỡ bỏ, thay thế file và tải về xem lại.
- Link phòng học thuộc classroom. Tutor có thể cập nhật khi link hỏng; lần đọc tiếp theo và các buổi kế tiếp dùng link mới, nhưng Student vẫn phải điểm danh từng buổi để mở khóa.
- Nếu service tắt qua deadline, scheduler không thể chuyển tiền trong lúc tắt. Khi Learning/Contract được mở lại, các session/settlement lưu bền được quét bù theo chu kỳ; dispute đang mở không bao giờ tự finalize.
- Staff moderation: Staff kiểm duyệt nội dung, giám sát lớp, quản lý vi phạm, hỗ trợ người dùng.
- Admin management: Admin quản lý người dùng, danh mục, Blockchain, thanh toán và thống kê.

### Quy tắc chấm dứt hợp đồng và hủy lớp học trước thời hạn

- **Điều kiện kích hoạt nút Hủy hợp đồng:**
  - Nút **"Hủy hợp đồng"** trong văn bản hợp đồng chỉ hiển thị và có hiệu lực khi hợp đồng đã ở trạng thái **`ACTIVE`** (cả hai bên đã ký số EIP-712 và học viên đã thanh toán nạp cọc Smart Contract Escrow thành công).
  - Khi hợp đồng chưa được kích hoạt (`DRAFT`, `PENDING_SIGNATURE`, `SIGNED`, `AWAITING_PAYMENT`), các bên chưa nạp cọc tài chính nên nút hủy hợp đồng bị ẩn / vô hiệu hóa; không cho phép kích hoạt quy trình giải ngân/hoàn cọc khi chưa có tài sản ký quỹ on-chain.
  - Với agreement có chính sách trải nghiệm, khi `trialDeadline` kết thúc thì chỉ nút/quyền **dừng học thử tự động** đóng lại. Agreement vẫn `ACTIVE`; Học viên vẫn có thể gửi **yêu cầu chấm dứt thông thường** nhưng phải chờ Admin trực tiếp xem xét và quyết định, không còn được tự động chấp thuận theo chính sách trải nghiệm. Giao diện phải phân biệt rõ hai hành động này và không dùng chung nhãn gây hiểu nhầm.
  - Từ snapshot `contract-terms-v5`, Học viên chỉ được gửi yêu cầu chấm dứt sau **thời điểm kết thúc buổi học đầu tiên theo lịch đã ký**. Trước mốc này nút phải bị vô hiệu hóa và API phải từ chối, để cửa sổ điểm danh của buổi đầu tiên diễn ra đầy đủ. Các buổi trước cutoff vẫn phải hoàn tất quyết toán/khiếu nại; chỉ số dư ký quỹ chưa sử dụng mới được hoàn. Snapshot `v2`-`v4` tiếp tục giữ nguyên quy tắc đã ký, không bị hồi tố bởi chính sách `v5`.
- **Phân định trách nhiệm và phạm vi theo Actor:**
  - **Phía Học viên (Student):** Mỗi học viên chỉ có **1 hợp đồng duy nhất** ở 1 lớp học. Vì vậy, khi gia sư vi phạm cam kết hoặc học viên gặp sự cố bất khả kháng, học viên có quyền gửi **yêu cầu đơn phương chấm dứt hợp đồng** của chính mình (`wholeClass = false`). Thao tác được thực hiện trực tiếp trong văn bản hợp đồng cá nhân.
  - **Phía Gia sư (Tutor):** Gia sư quản lý **toàn bộ lớp học** gồm nhiều học viên (nhiều hợp đồng). Gia sư **không được phép tự ý chấm dứt riêng lẻ từng hợp đồng** của từng học viên vì lý do cá nhân không thể tiếp tục giảng dạy. Nếu gia sư gặp sự cố bất khả kháng (sức khỏe, tai nạn, bận đột xuất...), gia sư phải vào mục **"Lớp học của tôi"** để gửi **"Đề xuất dừng giảng dạy & Hủy lớp học"** cho toàn bộ lớp (`wholeClass = true`).
- **Xác thực chữ ký số Web3 EIP-712:**
  - Mọi yêu cầu chấm dứt hoặc đề xuất hủy lớp bắt buộc phải ký số xác nhận Typed Data EIP-712 bằng chính địa chỉ ví đã ghi nhận trên hợp đồng (`studentWallet` cho học viên, `tutorWallet` cho gia sư).
  - Hệ thống kiểm tra đối chiếu ví kết nối MetaMask: nếu địa chỉ ví không khớp với ví đã ký hợp đồng và nạp cọc ban đầu, yêu cầu sẽ bị từ chối ngay lập tức để chống giả mạo danh tính và gian lận tài chính.
  - Quá trình ký EIP-712 hoàn toàn gasless (0 Sepolia ETH).
- **Quy trình Admin xem xét và xử lý hồ sơ:**
  - Hệ thống cảnh cáo khi Learning đã chốt **3 buổi liên tiếp** có kết quả gia sư vắng ở cấp lớp. Contract lưu tín hiệu theo `(classroomId, sessionSequence)` một cách idempotent; không suy ra việc gia sư vắng cả lớp từ settlement của riêng một Student và không nhân số lần theo số học viên. Settlement theo agreement vẫn quyết định dòng tiền từng học viên. Ngay khi lập hồ sơ `AUTO_TUTOR_ABSENCE`, Learning giữ các buổi sau sequence vi phạm cuối để buổi kế tiếp không diễn ra trong lúc chờ xử lý.
  - Quy tắc áp dụng cho chuỗi vi phạm kết thúc ở Buổi `N`; buổi thử thách là buổi kế tiếp `N+1` theo snapshot Learning, không hard-code Buổi 4.
  - **Thời hạn nộp minh chứng & Cửa sổ Admin xem xét:** với `T0` là thời điểm Contract nhận xác nhận Learning đã áp dụng HOLD và `S` là giờ bắt đầu Buổi `N+1`, hạn Gia sư giải trình là $\min(T0 + 24\text{h}, S - 12\text{h})$; hạn Admin cho tiếp tục là trước `S`. Thời điểm phát hiện được lưu riêng để audit; cửa sổ giải trình không âm thầm chạy khi HOLD liên dịch vụ còn lỗi. Minh chứng được lưu trên S3 kèm SHA-256. Nếu tại `T0` đã không còn đủ 12 giờ trước `S`, governance v1 không được release buổi đó muộn hoặc tự dời lịch; hệ thống chuyển sang nhánh hủy vì không còn cửa sổ xem xét an toàn.
  - **Quyền quyết định của Admin & Hủy tự động:**
    - Hồ sơ cảnh báo vắng học chỉ hiển thị hai quyết định **Duyệt chấm dứt (`APPROVE`)** hoặc **Từ chối chấm dứt (`REJECT`)** sau khi đủ điều kiện xem xét. Không hiển thị và không chấp nhận `FORCE_APPROVE` ngay trong hồ sơ cảnh báo/đề xuất để tránh lẫn với quyền can thiệp chủ động của Admin.
    - Nếu Gia sư có minh chứng bất khả kháng hợp lệ: Admin bấm **Cho tiếp tục (`REJECT` hủy)** trước hạn để release lịch và đặt Buổi `N+1` vào diện thử thách. Chỉ coi release thành công khi Learning xác nhận trước giờ buổi đó.
    - Nếu hết hạn nộp mà Gia sư không phản hồi, hoặc đến giờ Buổi `N+1` mà chưa release thành công: hệ thống tự phê duyệt hủy lớp và khởi động pipeline thanh lý Escrow.
  - **Quy tắc probation & Không sinh lịch bù trên Blockchain:**
    - Buổi `N+1` là cơ hội duy nhất. Nếu Gia sư tiếp tục vắng (`TUTOR_ABSENT`), hệ thống quyết định hủy tức thì (`AUTO_TUTOR_ABSENCE_RELAPSE`), không cấp vòng giải trình thứ hai.
    - Khi Admin cho lớp tiếp tục (`REJECT` hồ sơ cảnh báo), Learning phải trả về cả sequence và giờ bắt đầu của **buổi thực tế kế tiếp** sau khi khôi phục lịch; Contract không được tự suy diễn `N+1` từ mã buổi hoặc cộng số thứ tự. Chỉ khi snapshot đầy đủ và còn ở tương lai mới tạo probation `ACTIVE`. Nếu lớp thật sự không còn buổi tương lai thì không tạo một probation giả.
    - Probation đã `ACTIVE` là hậu quả đang thực thi của quyết định cho tiếp tục mà Admin đã xác nhận. Việc đổi rollout mode sau đó không được bỏ lửng quyết định này: Gia sư có mặt thì probation chuyển `PASSED` và lớp tiếp tục bình thường; Gia sư vắng thì probation chuyển `FAILED` và hệ thống tự mở hồ sơ chấm dứt toàn lớp đã phê duyệt. Cờ `OFF`/`SHADOW` chỉ ngăn mở hồ sơ cảnh báo 3 buổi mới, không vô hiệu hóa probation đang hoạt động.
    - `TUTOR_ABSENT` có tỷ lệ `0/0/100`, nhưng chỉ được thông báo “đã hoàn tiền” sau khi settlement và event blockchain xác nhận. Quyết định hủy có thể có hiệu lực ngay trong hệ thống; cancel/refund on-chain vẫn bất đồng bộ và phải chờ mọi open settlement kết thúc.
    - Hệ thống **không chèn buổi học bù**, không tăng `totalSessions` và không sửa lịch/terms đã ký. Việc phụ đạo ngoài nền tảng không thuộc Escrow hoặc trách nhiệm tài chính của EduConnect.
  - Admin có thể chủ động tạo hồ sơ quản trị riêng cho toàn lớp hoặc một agreement/học viên. Hold vận hành có hiệu lực ngay khi Learning xác nhận; Admin có thể chỉ tạm dừng để xem xét hoặc chọn hủy khẩn cấp trong chính biểu mẫu tạo hồ sơ này. Chỉ hồ sơ được đánh dấu `ADMIN_DIRECT` mới được dùng `FORCE_APPROVE`; Admin không ký thay Student/Tutor.
  - Khi có yêu cầu chấm dứt hoặc đề xuất hủy lớp, hệ thống đồng bộ hold với Learning (`HOLD_PENDING` nếu cần retry, sau đó `REQUESTED`). Với governance v1 do vắng liên tiếp, cutoff là sequence vi phạm cuối đã persist và không được tính lại khi retry; các luồng legacy còn lại dùng snapshot hold hiện hữu, không lấy theo thời gian Admin xử lý.
  - Student hold chỉ chặn các buổi tương lai của hợp đồng đó; lớp và các Student khác tiếp tục bình thường. Tutor hold chặn các buổi tương lai của toàn lớp, đóng băng đăng ký mới và hiển thị `Chờ duyệt hủy lớp`.
  - Trong khi hồ sơ dừng/hủy còn chờ Admin hoặc đang quyết toán/hoàn cọc, lịch học tương lai ngừng theo cutoff nhưng khung giờ đã cam kết vẫn được giữ khi kiểm tra trùng lịch của Tutor và Student. Admin có thể từ chối và khôi phục lớp; chỉ khi enrollment hoặc lớp chuyển trạng thái kết thúc `CANCELLED`/`CLOSED` mới giải phóng khung giờ để đăng ký lịch trùng. Danh sách lịch rảnh Tutor đã đăng ký không bị tự sửa; giao diện tính giờ còn trống từ lịch rảnh trừ các lớp còn hiệu lực.
  - Hold không gửi giao dịch blockchain và không hoàn tiền. Buổi đã bắt đầu trước cutoff vẫn hoàn tất attendance, settlement và cửa sổ dispute như bình thường.
  - Khiếu nại chỉ giữ quyết toán của buổi học và agreement liên quan; các buổi tương lai vẫn diễn ra bình thường nếu không có yêu cầu chấm dứt/hủy lớp riêng. Với luồng xem xét thông thường, trước khi Admin duyệt/từ chối yêu cầu chấm dứt, mọi khiếu nại còn mở trên các agreement bị ảnh hưởng phải được phân xử trước. `FORCE_APPROVE` chỉ thuộc hồ sơ `ADMIN_DIRECT` do Admin chủ động tạo; worker vẫn chờ kết quả dispute và settlement của từng buổi được xác nhận trước khi hoàn cọc dư.
  - **Phân định thẩm quyền:**
    - **Nhân viên (Staff):** Chỉ được xem và theo dõi hồ sơ thuộc lớp do mình được phân công duyệt (`classroomReviewerEmail`). Staff không được gửi `RECOMMEND`, không yêu cầu bổ sung trong luồng này, không phê duyệt, không từ chối/khôi phục lớp và không ra lệnh giải ngân hoặc hoàn cọc Escrow.
    - **Quản trị viên (Admin):** Có quyền xem tất cả hồ sơ và trực tiếp quyết định. Với hồ sơ do Học viên/Gia sư gửi hoặc cảnh báo vắng học, Admin chỉ phê duyệt (`APPROVE`) hoặc từ chối (`REJECT`); giao diện không đặt hành động hủy khẩn cấp trong khu vực xử lý đề xuất. `FORCE_APPROVE` chỉ dành cho luồng Admin chủ động tạo hồ sơ `ADMIN_DIRECT`. Đề xuất thông thường và hồ sơ `ADMIN_DIRECT` có thể được quyết định khi còn `HOLD_PENDING`, nhưng backend phải đồng bộ HOLD và xác nhận cutoff hợp lệ trước khi tạo thanh lý. `RECOMMENDED` được giữ để đọc dữ liệu/audit cũ, không còn được tạo mới.
    - Các hồ sơ `TRIAL_OPT_OUT`, `SYSTEM_LATE_FUNDING` và `AUTO_TUTOR_ABSENCE_RELAPSE` thuộc quy trình tự động, Admin chỉ theo dõi và không phê duyệt/từ chối thủ công. Hồ sơ cảnh báo `AUTO_TUTOR_ABSENCE` ở `HOLD_PENDING` phải chờ Learning xác nhận tạm giữ lịch và chuyển sang `REQUESTED` rồi Admin mới được quyết định.
- **Tài liệu minh chứng đính kèm & Tính bất biến (Evidence Staging & Immutability):**
  - Học viên và Gia sư có thể đính kèm tối đa 5 file minh chứng (ảnh, video, ghi âm, tài liệu PDF, Word, Excel, TXT) với dung lượng tối đa 50 MB mỗi file.
  - **Khu vực đệm (Staging Area):** Khi chọn file hoặc soạn thảo nội dung giải trình, người dùng có thể xem trước và tùy ý xóa bỏ (`[✕ Xóa]`) các file chọn nhầm trước khi nhấn gửi chính thức.
  - **Tính bất biến sau khi nộp (Post-submission Immutability):** Ngay khi nhấn nút gửi, tài liệu được tải lên S3 (`terminations/{caseId}/{role}/{uuid}-{filename}`) kèm kiểm tra mã băm SHA-256 và whitelist MIME. Toàn bộ nội dung và minh chứng đã nộp sẽ được lưu vĩnh viễn vào hệ thống (audit trail), **không thể chỉnh sửa hay xóa bỏ**. Các lần bổ sung giải trình tiếp theo được phân tách và đánh số thứ tự rõ ràng (`LẦN 1`, `LẦN 2`...) kèm mốc thời gian gửi để đảm bảo tính minh bạch, khách quan trong phân xử.
  - Phân quyền truy cập minh chứng: Chỉ các bên trong hợp đồng/lớp học, Staff phụ trách duyệt lớp và Admin mới có quyền xem nội dung minh chứng qua streaming bảo mật.
- **Thanh lý và hoàn tiền Smart Contract Escrow khi Phê duyệt (`APPROVE`):**
  - **Cơ chế thời hạn 24 giờ và quyết toán:** Thời hạn 24 giờ là cửa sổ khiếu nại của từng buổi học đã dạy trước cutoff, **không phải là thời hạn chờ cố định sau khi Admin duyệt**. Khi Admin phê duyệt, worker kiểm tra các buổi học liên quan: nếu các buổi trước cutoff đã quyết toán xong (hoặc đã kết thúc 24h khiếu nại không có tranh chấp), worker lập tức kích hoạt giao dịch on-chain `cancelAgreementAndRefundUnused` để hoàn trả phần cọc còn dư (`remainingDeposit`) về ví học viên mà không cần chờ thêm.
  - **Trường hợp Học viên đơn phương chấm dứt (`wholeClass = false`):** Giữ nguyên cutoff đã chụp khi gửi yêu cầu. Các buổi đã diễn ra hợp lệ được quyết toán cho gia sư, và Smart Contract Escrow hoàn trả tiền cọc chưa sử dụng về ví MetaMask của học viên.
  - **Trường hợp Gia sư hủy toàn bộ lớp học (`wholeClass = true`):** Chuyển hold thành đóng lớp, hủy lịch tương lai sau cutoff và xử lý từng agreement độc lập bằng Escrow V1. Các buổi đã dạy được quyết toán; tiền chưa sử dụng được hoàn về ví từng học viên.
  - Khi hoàn tiền thành công trên Blockchain (`AgreementCancelled` confirmed): Cả hợp đồng (`contract_agreements`) và lượt đăng ký học (`enrollments`) đều chuyển sang trạng thái kết thúc `CANCELLED`; mốc dừng học chính thức đóng.
  - Khi Admin duyệt hủy cả lớp, lớp chuyển `LOCKED` trong thời gian từng agreement đang settlement; Gia sư không thể tự mở lại hoặc nhận học viên mới. Lớp chỉ chuyển `CANCELLED` sau khi tất cả agreement đã đóng và refund/settlement được xác nhận.
- **Bảng giám sát hoàn tiền (Refund Tracking):**
  - Tích hợp bảng "Hoàn tiền hủy hợp đồng / hủy lớp" tại:
    - **Admin → Quản lý Tài chính:** Giám sát toàn bộ tiến độ từng hợp đồng, mã lỗi phát sinh, số tiền hoàn trả và liên kết giao dịch blockchain (Sepolia Etherscan).
    - **Học viên / Gia sư → Quản lý Ví:** Xem các hồ sơ thuộc quyền hạn của mình; hiển thị rõ ràng số tiền hoàn về địa chỉ ví học viên.
  - Bảng tự động đồng bộ mỗi 15 giây, phân định 4 trạng thái tiến độ: Chờ duyệt (`WAITING_APPROVAL`), Chờ quyết toán (`WAITING_SETTLEMENT`), Chờ blockchain (`BLOCKCHAIN_PENDING`), và Hoàn tất (`COMPLETED`).
  - Giao diện hồ sơ hiển thị cụ thể bước đang chờ: xử lý lịch học, quyết toán buổi trước cutoff, xác nhận giao dịch, xác nhận sự kiện hoàn tiền hoặc lỗi cần nhân viên kiểm tra. Số tiền hoàn trong hồ sơ hoàn tất lấy từ `UnusedAmountRefunded` đã xác nhận; trước đó mọi số tiền chỉ là ước tính.

## 6. Contract & Payment Business Relationship

- Student và Tutor cùng tham gia Contract.
- Student quản lý Payment của mình, gồm ký quỹ và theo dõi trạng thái thanh toán.
- Tutor theo dõi Income, gồm các khoản được giải ngân từ hoạt động giảng dạy.
- Admin quản lý Payment ở góc độ quản trị và giám sát giao dịch.

Ba nghiệp vụ Student Payment, Tutor Income và Admin Payment Administration là khác nhau, không được gộp thành một chức năng giống nhau.

## 7. AI Matching in Business Flow

AI Matching hỗ trợ gợi ý và xếp hạng trong nghiệp vụ tìm kiếm/kết nối. AI không thay thế core search, business rules, hoặc quyết định cuối cùng của người dùng. AI Matching không bắt buộc xuất hiện như một Use Case độc lập trong Use Case Diagram.

Hệ thống vẫn có business flow hợp lệ khi AI chưa triển khai; khi đó tìm kiếm/lọc thủ công vẫn là luồng nghiệp vụ nền.

## 8. Community Survey to Class

- Tutor đăng khảo sát để tham khảo nhu cầu theo 21 lựa chọn cố định `7 ngày x 3 buổi`: Sáng `[07:00,13:00)`, Chiều `[13:00,18:00)` và Tối `[18:00,23:00)`. Ca khảo sát không giữ chỗ trong lịch rảnh, không phải giờ học chính thức và không tự tạo lớp.
- Student có thể chọn tối đa số lựa chọn bằng số buổi dự kiến mỗi tuần. Số học viên duy nhất, số vote và mốc quan tâm chỉ hỗ trợ Tutor ra quyết định; mốc này không phải điều kiện bắt buộc để mở lớp.
- Khi Tutor yêu cầu đề xuất, hệ thống riêng tư đối chiếu thứ/buổi được vote với lịch rảnh và các lớp đang chiếm lịch của chính Tutor. API công khai không trả toàn bộ lịch rảnh.
- Tutor mở wizard tạo lớp đã được điền trước bằng lịch đề xuất, nhưng có quyền chỉnh toàn bộ thông tin và lịch chính thức trước khi xác nhận. Hệ thống chỉ liên kết bài khảo sát và thông báo cho người đã vote sau khi tạo lớp thành công.
- Lớp chính thức vẫn phải tuân thủ đăng ký giảng dạy đã duyệt, học phí hợp lệ, lịch rảnh và quy tắc chống trùng lịch của `ClassRoomService`.

## 9. Community Class Share and Interaction

- Tutor chỉ được gắn lớp của chính mình khi lớp đang `PUBLISHED`, chưa có cutoff thanh lý và có ngày khai giảng sau ngày hiện tại (`startDate >= today`). Bài giới thiệu cũ được giữ làm lịch sử, nhưng thẻ lớp tự chuyển sang trạng thái đóng tuyển sinh khi lớp không còn thỏa điều kiện; không còn điều hướng sang luồng gửi yêu cầu.
- Chỉ active role `STUDENT` hoặc `TUTOR` được like, bookmark và comment bài cộng đồng. Guest chỉ đọc nội dung công khai; Staff/Admin giám sát qua các phân hệ quản trị, không dùng tương tác cộng đồng.
- Tác giả Gia sư và người xem có thể mở popup xem danh sách chi tiết các tài khoản đã thích bài viết (họ tên, avatar, vai trò `STUDENT`/`TUTOR`, thời gian thích).

## 10. Deep Link, Share Validity & Feed Discovery

- **Liên kết chia sẻ (Share Link)**:
  - Liên kết được tạo mới dùng UUID: bài viết `/share/posts/{publicShareId}`, lớp học `/share/classes/{publicShareId}`; không dùng khóa chính số trong URL chia sẻ.
  - Người dùng có thể sao chép URL hoặc gửi danh thiếp trực tiếp vào cuộc trò chuyện Student-Tutor đã tồn tại.
- **Hiệu lực chia sẻ Lớp học**:
  - Endpoint UUID chỉ trả lớp đang `PUBLISHED`; lớp `PRIVATE`, `LOCKED`, `CLOSED`, `CANCELLED` hoặc trạng thái khác được xem là không khả dụng.
  - Lớp đủ sĩ số vẫn được xem thông tin công khai, nhưng thao tác đăng ký phải tuân theo sức chứa, thời gian và vòng đời hiện tại.
  - Meeting link và join key không được trả từ endpoint đọc danh thiếp công khai. Với lớp `INVITE_KEY`, Tutor có thể gửi mã mời dưới dạng caption riêng trong tin nhắn.
- **Hiệu lực chia sẻ Bài viết**:
  - Bài hợp lệ mở lại bằng `CommunityFeedPage`/`PostCard`; bài bị xóa hoặc `HIDDEN` trả 404 và danh thiếp chuyển sang không khả dụng.
- **Tìm kiếm và sắp xếp Bảng tin cộng đồng**:
  - Loại bỏ các dropdown lọc môn học và hình thức tĩnh trên giao diện Bảng tin do danh mục môn học cố định không khớp với danh mục thực tế.
  - Thay thế bằng thanh tìm kiếm từ khóa (`keyword`) duy nhất: Backend tự động so khớp đa chiều qua tiêu đề, nội dung bài viết, tên tác giả, cấp học, tên môn học (`subject.name`) và tên lớp học liên kết (`linkedClass.name`).
  - Mặc định luôn sắp xếp bài đăng mới nhất theo thời gian (`createdAt DESC`), đảm bảo bài viết vừa đăng luôn xuất hiện đầu tiên trên bảng tin.

### Structured Share Cards (2026-10-10)

- Class and Community Post share URLs use a stable, opaque `publicShareId` UUID. Internal numeric primary keys remain database implementation details and are not used in newly generated share URLs.
- Human chat stores a logical reference (`resourceType`, `publicShareId`) rather than copying class/post business data into Notification Service.
- Learning Service is the source of truth whenever a share card is sent, loaded or opened. A non-public class or hidden/deleted post renders as unavailable and cannot be opened.
- A `PUBLISHED` class remains viewable when full so students can inspect its public details; enrollment controls are disabled according to current capacity and lifecycle rules.
- Opening a class card reuses `ClassMarketplacePage` and `PublicClassDetailModal`. Opening a post card reuses `CommunityFeedPage` and `PostCard`.

## 11. 1-Way Tutor Follow & Personalized Priority Feed

Refinement (2026-10-09): Student follow is intentionally one-way from Student account user id to APPROVED Tutor account user id. Do not follow Student accounts, do not use `tutorProfileId` as the follow target, and do not change `community_posts.id`; feed personalization is derived from `community_posts.author_id = tutor_follows.tutor_user_id`.

- **Mô hình Theo dõi 1 chiều (Student -> Tutor)**:
  - Chỉ tài khoản có `activeRole === 'STUDENT'` mới được nhấn Theo dõi/Hủy theo dõi Gia sư.
  - Học viên không thể tự theo dõi chính mình; gia sư được theo dõi phải tồn tại và có trạng thái giảng dạy `APPROVED`.
  - Thao tác là idempotent (`PUT /api/community/tutors/{tutorUserId}/follow` và `DELETE /api/community/tutors/{tutorUserId}/follow`), lưu trữ cặp khóa duy nhất `(student_user_id, tutor_user_id)` trong bảng `tutor_follows`.
- **Cá nhân hóa Bảng tin (Priority Feed)**:
  - Bảng tin công khai vẫn dùng chung cho toàn bộ cộng đồng.
  - Khi Học viên đã đăng nhập:
    * Bài đăng của các Gia sư đang theo dõi được đánh dấu cờ `isAuthorFollowed = true` và hiển thị huy hiệu `⭐ Đang theo dõi`.
    * Cung cấp Tab bộ lọc **"⭐ Gia sư đang theo dõi"** (`followingOnly = true`) để học viên chỉ xem các bài chia sẻ, khảo sát mở lớp và giới thiệu lớp từ những gia sư mình quan tâm.
- **Điểm chạm trải nghiệm (Touchpoints)**:
  - Trên thẻ bài viết `PostCard`: Tác giả Gia sư có nút bấm nhanh `+ Theo dõi` / `Bỏ theo dõi` cho Học viên.
  - Trên `TutorMarketplacePage` & `PublicTutorProfilePage`: Hiển thị số lượng Followers và nút Theo dõi gia sư.
  - Trong Portal Học viên (`StudentCommunityManagement`): Có Tab quản lý danh sách "Gia sư đang theo dõi" với thao tác hủy theo dõi và điều hướng nhanh.
  - Trong Portal Gia sư (`TutorCommunityManagement`): Có KPI thẻ thống kê "Người theo dõi".

## 12. Trial Opt-Out Last Student Classroom Auto-Cancellation (2026-10-29)

Quy tắc thanh lý và đồng bộ trạng thái lớp học khi Học viên dừng học sau buổi trải nghiệm (Trial Opt-Out / Escrow Cooling-Off):

- **Đơn quyền quyết định (Authoritative Service)**:
  - Contract Service truyền ý định qua command `CLOSE` với cờ `cancelClassIfEmpty: true`, `origin: 'TRIAL_OPT_OUT'`, `commandId: <caseId>` sau khi refund on-chain được xác nhận và không còn agreement nào khác trong lớp ở trạng thái tài chính chưa kết thúc (`ACTIVE`, `WAITING_PAYMENT`, `PREPARING_BLOCKCHAIN`,...).
  - Learning Service giữ quyền quyết định cuối cùng trong cùng transaction với khóa bi quan (`SELECT FOR UPDATE`) trên bảng `class_rooms`.
- **Quy tắc chuyển đổi trạng thái**:
  - Khi nhận `CLOSE` với `cancelClassIfEmpty = true`:
    1. Đổi enrollment của học viên mục tiêu sang `CANCELLED`.
    2. Đếm số học viên còn hiệu lực (`ACCEPTED` hoặc `ENROLLED`) trong lớp.
    3. Nếu `activeRemaining > 0`: giữ nguyên lớp học, lịch học tương lai và quyền tham gia của các học viên còn lại.
    4. Nếu `activeRemaining == 0`:
       - Chuyển `class_rooms.status = 'CANCELLED'`.
       - Thiết lập `terminationCutoffSession` bằng mốc cutoff của buổi trải nghiệm.
       - Chuyển toàn bộ các buổi học sau mốc cutoff (`sequenceNumber > cutoff`) sang `ClassSessionStatus.CANCELLED`.
       - Xóa điểm danh tương lai của các buổi sau cutoff.
       - Chuyển toàn bộ yêu cầu đăng ký đang `PENDING` sang `CANCELLED`.
       - Gia sư không thể mở lại lớp học đã hủy.
- **Bảo vệ chống tương tranh (Concurrency Guardrail)**:
  - Thao tác kích hoạt học viên `activateEnrollment()` thực hiện khóa bi quan (`PESSIMISTIC_WRITE`) trên bản ghi `class_rooms` nhằm tuần tự hóa các giao dịch giữa việc đóng lớp rỗng và sự kiện kích hoạt học viên mới, ngăn chặn việc kích hoạt học viên vào lớp đã hủy, đóng hoặc đang trong quá trình chấm dứt.
- **Bảo toàn tính lũy đẳng qua Command Inbox (Flyway V18 Replay Idempotency)**:
  - Bảng `learning_termination_command_inbox` lưu trữ kết quả snapshot của từng lệnh, bao gồm cờ `class_cancelled BOOLEAN NOT NULL DEFAULT FALSE`.
  - Khi Contract Service retry hoặc replay cùng một command (cùng `commandId` và `action`): Learning Service đọc và trả về trực tiếp giá trị snapshot từ inbox thay vì đọc trạng thái động hiện tại của lớp học. Điều này ngăn ngừa trường hợp lệnh của học viên A (lớp không hủy) bị trả nhầm thành `classCancelled=true` khi sau đó học viên B rời lớp khiến lớp bị hủy.
- **Ràng buộc an toàn tham số (Parameter Safety Guardrails)**:
  - Cờ `cancelClassIfEmpty` chỉ được phép sử dụng khi thỏa mãn đồng thời: `action = 'CLOSE'`, `origin = 'TRIAL_OPT_OUT'`, `wholeClass = false`, có đầy đủ `commandId`, `requestedCutoffSession` và `effectiveRequestedAt`. Bất kỳ lệnh nào vi phạm đều bị từ chối với `IllegalArgumentException`.
  - Lệnh `CLOSE` xác thực nghiêm ngặt rằng `requestedCutoffSession` và `effectiveRequestedAt` khớp hoàn toàn với bản ghi `LearningTerminationStop` đã lưu từ bước `HOLD`. Mọi sai lệch đều bị từ chối với `IllegalStateException`.
  - Snapshot chỉ ưu tiên cutoff cấp lớp (`room.getTerminationCutoffSession()`) khi lệnh là `wholeClass = true`. Các lệnh chấm dứt cá nhân luôn giữ đúng cutoff của bản ghi stop cá nhân của học viên.
- **Thông báo & Hiển thị**:
  - Thông báo tới Học viên opt-out: "Yêu cầu dừng sau buổi trải nghiệm đã hoàn tất; khoản hoàn tiền đã được xác nhận."
  - Thông báo tới Gia sư khi lớp tự hủy: "Lớp đã tự động hủy vì không còn học viên hiệu lực."
  - Giao diện trạng thái `CANCELLED` sử dụng câu chữ trung tính: "Lớp đã hủy và hoàn tất thanh lý", không quy chụp mặc định cho Admin.



## 13. Bảng trạng thái vòng đời lớp và chính sách chiếm lịch (2026-11-03)

| Tình huống | Trạng thái cuối | Chiếm lịch Gia sư | Ghi chú |
|---|---|---|---|
| Lớp PUBLISHED tới ngày khai giảng, không có ACCEPTED/ENROLLED | CLOSED | Không | Chưa có học viên hiệu lực nên không có hợp đồng cần thanh lý |
| Lớp PUBLISHED tới ngày khai giảng, có ACCEPTED/ENROLLED | LOCKED | Có | Đóng tuyển sinh, hủy yêu cầu chờ và sinh buổi tuần đầu |
| Lớp ACTIVE cũ đã vận hành | ACTIVE | Có | Không tự đóng chỉ dựa trên enrollment của Learning Service |
| Đủ `totalSessions`, mọi buổi đều đã chốt COMPLETED | COMPLETED | Không | Hoàn thành bình thường; giữ lịch sử học tập và tiếp tục quyết toán buổi cuối độc lập |
| Lớp đang thanh lý (terminationCutoffSession khác null) | LOCKED | Có | Chờ hoàn tất settlement/refund trước khi giải phóng |
| Học viên trial cuối cùng opt-out hoàn tất | CANCELLED | Không | Giải phóng sau khi refund được xác nhận |
| Admin/Gia sư hủy toàn lớp, settlement hoàn tất | CANCELLED | Không | Chờ toàn bộ agreement hoàn tất thanh lý |

CLOSED dành cho lớp chưa vận hành và không có hợp đồng tài chính phải thanh lý. COMPLETED dành cho khóa học vận hành bình thường và đã chốt đủ toàn bộ buổi. CANCELLED dành cho lớp đã có luồng hợp đồng và đã hoàn tất quy trình chấm dứt/quyết toán/hoàn cọc.

Các trạng thái chiếm lịch Gia sư là PENDING_APPROVAL, ACTIVE, PRIVATE, PUBLISHED, LOCKED. COMPLETED, CLOSED và CANCELLED không chiếm lịch. Với Học viên, enrollment vẫn được giữ để tra cứu lịch sử nhưng lớp COMPLETED không còn tạo lịch định kỳ hoặc xung đột lịch mới.

### 13.1. Xử lý lớp khi đến ngày khai giảng

ClassroomLifecycleScheduler xử lý từng lớp trong transaction riêng và khóa bi quan bản ghi lớp. Luồng duyệt enrollment cũng khóa cùng bản ghi lớp trước khi đọc/cập nhật yêu cầu, do đó scheduler và Gia sư không thể đồng thời hoàn tất hai quyết định mâu thuẫn.

1. Lớp có terminationCutoffSession không được xử lý bởi lifecycle khai giảng.
2. Lớp ACTIVE cũ chỉ tiếp tục cơ chế sinh buổi lũy tiến; không tự đóng từ dữ liệu enrollment cục bộ.
3. Với lớp PUBLISHED, hệ thống đếm đúng ACCEPTED + ENROLLED:
   - Nếu bằng 0: chuyển lớp sang CLOSED, hủy các yêu cầu PENDING, chỉ hủy buổi SCHEDULED từ ngày xử lý trở đi, xóa attendance của chính các buổi tương lai đó và không sinh buổi mới.
   - Nếu lớn hơn 0: chuyển lớp sang LOCKED, hủy các yêu cầu PENDING còn lại và sinh tuần học đầu.
4. Mỗi yêu cầu bị hệ thống hủy phát sự kiện bền vững ENROLLMENT_SYSTEM_CANCELLED cho Học viên. Lớp rỗng đồng thời phát realtime CLASS_AUTO_CLOSED cho Gia sư.
5. Frontend tải lại lịch Gia sư khi nhận sự kiện lớp; chính sách chiếm lịch dùng chung một utility để tránh hai màn hình hiểu trạng thái khác nhau.

### 13.2. Bảo toàn lịch sử

Không được xóa attendance hoặc đổi trạng thái của buổi COMPLETED, IN_PROGRESS hay buổi SCHEDULED trong quá khứ khi tự đóng lớp rỗng. Việc dọn dữ liệu chỉ áp dụng cho buổi tương lai chưa bắt đầu.

### 13.3. Hoàn thành khóa học bình thường

1. Sau mỗi lần tự chốt buổi và theo lịch đối soát định kỳ, Learning khóa bi quan lớp rồi chỉ chuyển sang `COMPLETED` khi số buổi đã sinh đúng bằng `totalSessions` và tất cả đều ở trạng thái `COMPLETED`.
2. Việc chuyển trạng thái giải phóng lịch định kỳ của cả Gia sư và Học viên, khóa thao tác sửa lớp/phòng học/điểm danh mới, nhưng không đổi enrollment và không xóa buổi học, attendance, bài tập hoặc tài liệu. Lịch tuần không vẽ lại buổi của lớp đã hoàn tất; các buổi này vẫn ở mục lịch sử. Học viên dừng tham gia riêng một lớp cũng không còn thấy buổi của lớp đó trong lịch tuần, dù lớp tiếp tục hoạt động cho người khác.
3. Quyết toán buổi cuối, cửa sổ khiếu nại 24 giờ và xác nhận on-chain vẫn do Contract Service xử lý độc lập; trạng thái lớp `COMPLETED` không được dùng để bỏ qua các bước tài chính này.
4. Học viên chỉ được tạo đánh giá Gia sư sau khi lớp `COMPLETED`, vẫn thuộc enrollment `ENROLLED`, và có ít nhất một buổi hoàn tất với kết quả `BOTH_PRESENT`. Đánh giá đã gửi vẫn được phép cập nhật theo API hiện hành.
5. Learning phát realtime `CLASS_COMPLETED` cho Gia sư và các Học viên đang `ENROLLED` để giao diện tải lại; sự kiện này hiện không phải Bell notification bền vững.

## 14. Quy tắc thời gian tạo lớp học, nạp cọc On-chain và Chu kỳ Học thử (2026-11-04)

### 14.1. Ràng buộc thời gian tạo lớp học (Buổi học #1 ≥ 48 giờ)
- Khi Gia sư tạo lớp học, hệ thống sử dụng `CanonicalSessionPlanner` để tính toán chính xác ngày và giờ của Buổi học đầu tiên (Buổi #1) dựa trên `startDate` và thời khóa biểu trong tuần.
- Khoảng cách từ thời điểm tạo lớp đến giờ bắt đầu của Buổi #1 bắt buộc phải **≥ 48 giờ**.
- Mục đích: Dành tối thiểu 24 giờ cho quá trình tuyển sinh, gửi đơn và duyệt đơn, đảm bảo khi bước vào khâu thanh toán thì hợp đồng luôn còn **> 24.5 giờ** trước buổi học đầu tiên (đáp ứng đúng yêu cầu cửa sổ nạp cọc của Smart Contract Escrow).
- Kiểm soát: Giao diện hiển thị Hộp đánh giá trực quan (Assessment Box) theo thời gian thực và khóa nút tạo lớp; Backend ném `BadRequestException` nếu vi phạm.

### 14.2. Chặn quyền vào học đối với học viên chưa nạp cọc
- Khi Gia sư duyệt đơn và hai bên đã ký hợp đồng điện tử EIP-712, trạng thái đơn của học viên là `ACCEPTED`, chưa chuyển sang `ENROLLED`.
- `SessionAccessControl` quy định: Chỉ học viên có trạng thái `ENROLLED` (đã nạp cọc Escrow on-chain thành công) mới được phép tham gia buổi học.
- Học viên chưa nạp cọc bị chặn hoàn toàn: không nhìn thấy link Google Meet/Zoom, không được điểm danh, không được xem tài liệu hay đề bài tập.
- Nếu học viên không nạp cọc đến hạn chót (hoặc sát giờ học < 24.5h), giao dịch nạp cọc bị từ chối; lớp học không có học viên nạp cọc sẽ tự động đóng (`CLOSED`/`CANCELLED`) để giải phóng lịch cho Gia sư.

### 14.3. Quy trình Học thử và Quyền Dừng học thử (Trial Opt-Out)
- **Xác định Buổi học thử**: Buổi học thử chính là **Buổi học số 1** của khóa học. Sau khi buổi #1 kết thúc và điểm danh hoàn tất, Gia sư được hưởng 85% tiền buổi học (theo quy tắc `BOTH_PRESENT`).
- **Hạn chót quyết định dừng học thử (`trialDeadline`)**: Được xác định chính xác bằng **Thời điểm bắt đầu của Buổi học số 2** (`nextSessionStartAt`). Học viên có toàn bộ khoảng thời gian từ sau buổi 1 đến trước buổi 2 để trải nghiệm và đưa ra quyết định.
- **Thao tác Dừng học thử (Trial Opt-Out)**:
  - Học viên bấm nút "Dừng học thử" trong chi tiết hợp đồng và ký xác nhận bằng ví MetaMask (EIP-712 gasless).
  - Dòng tiền: Buổi #1 đã diễn ra được quyết toán cho gia sư; Smart Contract Escrow tự động hoàn trả 100% tiền cọc chưa sử dụng của các buổi còn lại (từ Buổi 2 đến hết khóa) về ví MetaMask của học viên.
  - Lịch học của gia sư từ Buổi 2 trở đi được giải phóng hoàn toàn.
- **Tự động chuyển tiếp khóa học (`AUTO_DEADLINE`)**:
  - Nếu học viên không bấm dừng trước thời điểm Buổi #2 bắt đầu, đúng giờ Buổi #2 hệ thống tự động chốt trạng thái `CONTINUED`.
  - Quyền dừng học thử tự động khép lại; khóa học tiếp tục diễn ra bình thường cho đến khi kết thúc.

## 15. Ràng buộc chống trùng lịch học viên (2026-11-07)

- Ngay khi Student gửi yêu cầu tham gia thành công, enrollment `PENDING` giữ khung giờ và xuất hiện trên lịch với trạng thái chờ duyệt. `ACCEPTED` tiếp tục giữ chỗ trong lúc hoàn tất hợp đồng/ký quỹ; `ENROLLED` là lịch học chính thức.
- Student chỉ được chủ động thu hồi yêu cầu khi còn `PENDING`; thao tác phải xác nhận và chuyển sang `CANCELLED`, đồng thời giải phóng lịch giữ chỗ. `ACCEPTED` đã bước sang hợp đồng/ký quỹ nên không dùng API thu hồi yêu cầu. Khi lớp đủ chỗ, các đơn chờ còn lại thành `REJECTED`; khi lớp khóa/đóng ở ngày khai giảng, hệ thống chuyển đơn chờ thành `CANCELLED` kèm lý do hệ thống. Bản ghi legacy/race còn `PENDING` trên lớp `LOCKED` vẫn được phép thu hồi, nhưng giao diện phải cảnh báo rằng đơn không còn khả năng được duyệt và không được giả mạo đây là thu hồi tự nguyện trước khi Student xác nhận.
- Student không được gửi thêm yêu cầu vào chính classroom nếu đã có enrollment `PENDING`, `ACCEPTED` hoặc `ENROLLED`; chỉ các trạng thái kết thúc như `CANCELLED`, `REJECTED` hoặc `EXPIRED` mới cho phép một yêu cầu mới theo quy tắc tuyển sinh hiện hành.
- Student không được tạo yêu cầu mới có khoảng ngày giao nhau, cùng thứ và thời gian thỏa `startA < endB && startB < endA` với enrollment `PENDING`, `ACCEPTED` hoặc `ENROLLED`. Hai ca sát biên, ví dụ `13:00-14:30` và `14:30-16:00`, được phép vì không giao nhau.
- Backend kiểm tra tại lúc gửi yêu cầu, Tutor duyệt và lúc escrow kích hoạt enrollment. Các thao tác giữ lịch được tuần tự hóa theo Student để hai classroom khác nhau không thể cùng thắng khi đăng ký/duyệt đồng thời.
- `studentId` là định danh chính khi đối chiếu lịch; email chỉ là fallback cho enrollment lịch sử chưa có `studentId`. Dữ liệu thứ/giờ của lớp bị thiếu hoặc sai định dạng phải fail-closed và yêu cầu quản trị viên sửa, không được âm thầm bỏ qua kiểm tra. Giá trị Chủ nhật cũ `1` được chuẩn hóa tương đương giá trị hiện hành `8`.
- `REJECTED`, `EXPIRED`, `CANCELLED` không giữ lịch. Classroom `COMPLETED/CANCELLED/CLOSED` giải phóng lịch; HOLD/chờ quyết toán hoặc hoàn cọc vẫn giữ lịch cho đến trạng thái cuối theo quy tắc tại Mục 13.
- Lịch `PENDING/ACCEPTED` chỉ hiển thị thông tin reservation an toàn; không cấp session, attendance hoặc link phòng học trước khi enrollment thành `ENROLLED`.

## 16. Change Policy

Business rules có thể thay đổi trong quá trình phát triển. Khi người dùng xác nhận business rule mới:

1. Rule mới thay thế rule cũ trong phạm vi được xác nhận.
2. Phải kiểm tra ảnh hưởng tới architecture, API, code và documentation.
3. Phải cập nhật các docs liên quan khi được yêu cầu.
