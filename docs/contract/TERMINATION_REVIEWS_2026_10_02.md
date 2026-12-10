# Termination reviews - 2026-10-02

The later review is presented first. Both source reports are preserved below. Findings and runtime observations are time-specific; consult current source and `docs/IMPLEMENTATION_STATUS.md` for present behavior.


<a id="later-review"></a>
## Later review

Original file: `TERMINATION_FINAL_REVIEW_2026_10_02.md`; SHA-256: `281cb48a931967ab47e6e77fac92c8ce1157afc7d3a00383391579236dd6b045`.

# Rà soát bổ sung vận hành dừng/hủy lớp — 02/10/2026

Additional whole-system audit: the internal Notification send endpoint previously accepted unauthenticated POSTs with a caller supplied recipient id. Source now validates a scoped `notification-send` JWT and both Contract producers attach it. MockMvc and outbox tests cover rejected and accepted tokens. Account reviewer lookup's earlier HTTP 500 without token is fixed in source and tests, but the running Account process observed during audit had not loaded that fix. The last local port probe found 8080–8084 open, 8085 and 5173 closed. These process observations are time specific; they do not change source feature classifications.

## Phạm vi và quyền

| Vai trò | Phạm vi đã kiểm tra |
| --- | --- |
| Student | Yêu cầu chấm dứt hợp đồng cá nhân, ký ví; xem tiến độ và số tiền của chính mình. Không hủy toàn lớp. |
| Tutor | Đề xuất hủy cả lớp; nhận cảnh cáo, gửi giải trình, minh chứng và lịch bù. Phản hồi không tự khôi phục lớp. |
| Staff | Chỉ xem và theo dõi hồ sơ thuộc lớp được phân công; không có thao tác xử lý. |
| Admin | Dừng toàn lớp hoặc riêng hợp đồng, phê duyệt/từ chối, quyết định khẩn cấp. Hoàn tiền chờ quyết toán và xác nhận blockchain. |

Quy tắc deadline cảnh cáo dùng lịch buổi tiếp theo và thời gian tối thiểu để gia sư
phản hồi theo implementation hiện tại; hết hạn cho phép xử lý, không tự động kết luận
gia sư vi phạm và hoàn tiền. REQUESTED khác APPROVED, APPROVED khác COMPLETED.

## Lỗi phát hiện và sửa trong lần rà soát này

1. **Minh chứng và thao tác đồng thời:** `addEvidence` khóa hồ sơ trước khi kiểm tra
   trạng thái, quyền và hạn mức tệp. Tránh kiểm tra trạng thái cũ khi Admin quyết định
   hoặc hai lượt tải cùng diễn ra. Thêm kiểm thử thứ tự lock → count → save.
2. **HTTP xác thực nội bộ:** gọi API reviewers thiếu token thực tế trả 500 do
   GlobalExceptionHandler bắt ResponseStatusException vào nhánh lỗi chung. Đổi sang
   UnauthorizedException của Account; kiểm thử MockMvc có GlobalExceptionHandler
   xác nhận thiếu/sai token trả 401, không truy vấn danh sách người dùng.
3. **Thông báo lỗi bị mất:** tách lỗi tải danh sách khỏi lỗi thao tác, để polling không
   xóa mất lỗi gửi. Thêm vùng alert/status và nút đóng lỗi.
4. **Gửi minh chứng một phần:** cập nhật danh sách minh chứng từ phản hồi mỗi tệp thành
   công, giữ đúng các tệp chưa gửi; lỗi giải thích cách thử lại và nạp lại trạng thái.
5. **Phản hồi quyết định:** dùng trạng thái thực từ API thay thông báo thành công chung;
   người dùng phân biệt đang khôi phục, đang quyết toán và đã hoàn tất.
6. **Nhãn SYSTEM_REVIEW:** đề nghị xem xét không đồng nghĩa đã dừng lịch; sửa diễn đạt
   trạng thái dùng chung để không thông báo sai.

Các sửa này không thêm bảng/cột, không xóa lịch sử, không thay tài sản escrow hay
quyền quyết định cuối của Admin. Không phát giao dịch hoàn tiền để thử nghiệm.

## Bằng chứng kiểm chứng

- Contract: 54 kiểm thử thuộc Service, Processor, Signals, FlowIntegration và Outbox đạt.
- Frontend: 7 kiểm thử tiện ích đạt; TypeScript và production build đạt. Build vẫn có
  cảnh báo thư viện Web3/import và thời gian plugin.
- Account: chạy lại InternalNotificationRecipientsTest và GlobalExceptionHandlerTest;
  kết quả cuối ghi trong báo cáo trả người dùng và target/surefire-reports.
- HTTP ở lần kiểm tra trước: frontend localhost:5173 trả 200; Contract terminations
  không đăng nhập trả 401; Account reviewers thiếu token trả 500 ở bản trước sửa.
  Lần kiểm tra cổng sau cùng, 5173 đã đóng; kết quả 200 cũ không còn đại diện
  cho trạng thái tiến trình hiện tại.
- Build frontend xuất vào thư mục tạm; không thay dist đang được người dùng quản lý.

## Giới hạn cần phân biệt

Kiểm thử MockMvc xác nhận bản sửa Account, không chứng minh tiến trình Account đang chạy
đã nạp bản sửa. Cần restart/deploy bản mới để áp dụng thay đổi backend. Chưa chạy thao tác
trình duyệt end-to-end với bốn tài khoản; phiên này không có công cụ browser automation.
Kết quả kiểm thử không phải cam kết hệ thống không còn lỗi trong mọi tình huống.

Kiểm tra Maven: Learning 90 đạt, Account 140 đạt, Notification 41 đạt, Contract 200 đạt
và 7 Anvil integration tests skipped. Không ghi các test skipped thành passed.


<a id="earlier-review"></a>
## Earlier review

Original file: `TERMINATION_REVIEW_2026_10_02.md`; SHA-256: `02144888c1e1094d15a28bb4f33a25cf284a1442c61ba4ccde7c6d160fa9eea1`.

# Rà soát hủy lớp và thông báo — 02/10/2026

## Phạm vi và kết quả

Rà soát Contract, phần hold/release của Learning, tra người nhận tại Account,
Bell và giao diện hủy lớp. Đây không phải xác nhận toàn bộ EduConnect hoàn thiện 100%.

- Chỉ Admin xem xét và quyết định duyệt, hủy khẩn cấp, từ chối/khôi phục lớp. Staff chỉ xem và theo dõi hồ sơ trong phạm vi được giao.
- Sửa frontend chặn nhầm FORCE_APPROVE khi còn dispute; tiền vẫn chờ settlement đã xác nhận.
- Giữ hồ sơ HOLD_PENDING khi Learning tạm ngắt lúc tạo lệnh khẩn cấp; UI báo cần Admin duyệt tiếp sau đồng bộ.
- Giữ trạng thái thu gọn thẻ khi polling, sửa ranh giới đúng 6 giờ trong phép tính deadline.
- Sửa bộ lọc lớp dùng sai tên trường, giữ ngữ cảnh đường dẫn Bell khi Portal chuyển trang,
  phân biệt agreement UUID và classroom ID; Student mở ví, các vai trò còn lại mở hồ sơ hủy.
- Sửa hạn nộp bài ở màn hình chấm bài dùng assignmentDueAt theo API.
- Phần tóm tắt Student thể hiện đúng nguồn Admin/hệ thống/Gia sư, không lộ minh chứng riêng.

## Thông báo

V18 thêm termination_notification_outbox để lưu ý định gửi cùng transaction nghiệp vụ.
Worker chốt danh sách người nhận trước khi gửi, giữ eventId khi retry; Notification Service
chống trùng theo eventId/recipientUserId. Không gửi thông báo từ transaction đã rollback.

Account sở hữu ánh xạ người nhận. GET /api/internal/notification-reviewers yêu cầu
X-Service-Token ký JWT, subject contract-service, serviceScope notification-recipients,
có expiration. Trả về Admin đang ACTIVE và Staff đang ACTIVE khớp reviewerEmail;
không truy cập chéo bảng users từ Contract. Cấu hình ACCOUNT_SERVICE_URL mặc định localhost:8081.

Các bước có thông báo: tiếp nhận hồ sơ, hold/release thành công sau retry, phản hồi,
minh chứng mới cho reviewer, kiến nghị/quyết định, hoàn tất từng hợp đồng. Cảnh cáo
vắng học hết hạn mà chưa phản hồi tạo một sự kiện TERMINATION_DEADLINE_EXPIRED duy nhất.
Nội dung không kèm file hay chi tiết giải trình riêng tư. Bell dùng Notification Service
và WebSocket sẵn có; giao diện hồ sơ vẫn đối chiếu trạng thái qua REST.

## Database local

### Kiểm tra bổ sung sau báo cáo và ảnh giao diện (02/10)

Rà soát tiếp các vai trò: API refunds cho học viên hiển thị cả hồ sơ hủy lớp đang chờ
duyệt bằng preview WAITING_APPROVAL của đúng hợp đồng; không ghi thêm termination_item,
không lộ audit/minh chứng của gia sư hoặc tiền của học viên khác. Hồ sơ cá nhân chưa có
item được tìm theo anchorAgreementId. Gia sư có mẫu giải trình kèm lịch bù; gửi giải trình
không tự động khôi phục lớp. Upload nhiều tệp giữ lại đúng tệp chưa gửi khi lỗi giữa chừng.
Nút quyết định Admin và thông báo phân biệt phạm vi toàn lớp/hợp đồng cá nhân. Tổng
settledSessions của nhiều hợp đồng được ghi là lượt học, không gọi là số buổi của lớp.

- Lớp #3: CANCELLED, cutoff 5; có 5 buổi COMPLETED và 1 buổi CANCELLED. Không được tính thành 6 buổi hoàn thành.
- Lớp #5 đã chuyển từ LOCKED sang CANCELLED trong thời gian rà soát; lần truy vấn cuối xác nhận hồ sơ AUTO_TUTOR_ABSENCE COMPLETED, cutoff 3.
- Outbox ở lần truy vấn cuối: 14 delivered, 0 pending. Đây là xác nhận giao từ outbox, chưa phải kiểm thử chuông thông báo trên trình duyệt của từng người dùng.
- Không thêm bảng/cột cho sửa lỗi giao diện: `attendanceStopped` được tính từ trạng thái lớp và learning_termination_stop của đúng học viên.
- API lịch và thông tin đăng ký dùng mốc dừng riêng; các học viên khác không bị khóa theo hồ sơ cá nhân.
- Lịch trực tiếp dùng buổi thực tế; không suy ra LIVE từ lịch tuần khi buổi đã hủy/hoàn tất. Tách số buổi hoàn thành, hủy, đang dừng tham gia.
- Chọn hồ sơ theo đúng agreement, bỏ hồ sơ REJECTED khỏi nhãn đang xử lý; phân biệt hủy cả lớp và chấm dứt hợp đồng cá nhân.
- Sửa thiếu import AlertCircle của AdminClassManagement. Production build không thay thế kiểm tra TypeScript.
- Chạy lại toàn bộ Maven: Learning 90 đạt; Account 139 đạt; Contract 198 đạt, 7 skipped (205 tổng). Không kết luận 205/205 đã chạy thành công.
- Frontend: 6 kiểm thử tiện ích đạt; TypeScript đạt. Chưa kiểm thử thao tác trình duyệt đầy đủ bốn vai trò trong lần rà soát này.

### Ảnh chụp kiểm tra trước đó

Truy vấn chỉ đọc xác nhận Contract Flyway đến V18 thành công; không có termination_item
hoặc termination_evidence mồ côi, không có hồ sơ mở chồng phạm vi. Outbox có 0 bản ghi
tại thời điểm kiểm tra, nên chưa có bằng chứng giao thông báo thật giữa các service.

Phát hiện hồ sơ tự động cũ mang origin PARTY_REQUEST. V19 phân loại theo detection_key;
hồ sơ vắng học REQUESTED/RECOMMENDED chuyển HOLD_PENDING để worker thiết lập hold và
deadline mới. Hồ sơ đã đóng giữ nguyên trạng thái và audit. Cần chạy Flyway V19 với bản mới.

Không xóa bảng hoặc lịch sử: case là hồ sơ, item là kết quả từng agreement, evidence
là metadata tài liệu, outbox là ý định giao thông báo. Đây là bốn trách nhiệm khác nhau.

## Giới hạn kiểm chứng

Kiểm thử tự động kiểm tra quyền, migration, rollback, retry HTTP và dedupe deadline.
Production build chạy được ngoài sandbox; thư viện Web3 còn cảnh báo annotation/import.
Không dùng kết quả build để khẳng định đã kiểm thử trình duyệt cho mọi vai trò hay đã
thực hiện hoàn tiền Sepolia mới trong lần rà soát này.
