# P4-FIX – Hồi quy và runtime

## Red → Green

Trước khi sửa, chạy `HybridTutorMatchingServiceTest` có **10 test, 2 FAIL**: `compositeWeakTopicDoesNotTurnLimitationIntoPositiveEvidence` thấy semantic vẫn được dùng cho P2-02; `validSemanticHitUpdatesSpecialtyWithinSharedThreePointBudget` thấy đóng góp specialty không đổi (31.5509). Sau sửa, cùng lớp test **10/10 PASS**. Toàn bộ AI Service **356 test, 0 failure, 0 error, 4 skipped**.

## Request và response thật

JAR SHA-256 `42ba8559da084016f9e445d63df8cd5839d36aa28b31b9542253c5bb9c8957e5`, PID 12132, cổng 8085. Student dev đăng nhập bằng CSRF/JWT qua Account Service, rồi gọi `POST /api/ai/matching/tutors`; cookie, JWT và mật khẩu không lưu trong capture. Request mẫu P2-Q01-1: môn Toán, lớp 12, ONLINE, lịch thứ 2 19:00–21:00 HARD, `budgetMax=260000` HARD, `budgetMin=null`, weak topic “hình học không gian và khoảng cách đến mặt phẳng”. Response HTTP 200.

| Kiểm tra | Kết quả | Bằng chứng |
| --- | --- | --- |
| 100 query, 100 HTTP 200 | PASS | `P4_FIX_RUNTIME_CAPTURE.json` |
| 300 kết quả snapshot hợp lệ; 400 HARD excluded | PASS | `P4_FIX_RUNTIME_ASSERTIONS.json` và `P4_FIX_BENCHMARK.json` |
| Thứ tự B4 tái dựng khớp API | PASS 100/100 | `P4_FIX_BENCHMARK.json` so với capture |
| Semantic specialty dương P2-01 | PASS | rawScore 94.9576 → 95.9576; specialty contribution 34.04 → 35.04; rankBoost 3 → 2; match 98% |
| Chủ đề ghép phủ định P2-02 | PASS | semantic.used=false; rankBoost 1.6668 → 0; match 87% → 85%; mismatch nêu đúng toàn bộ weak topic |
| Giới hạn semantic | PASS 300/300 | specialty delta ≤1; rankBoost ≤2; tổng delta ≤3 |
| Qdrant và dữ liệu | PASS | 161 point, digest bất biến; Search V2 có 60 gia sư; manifest `DATA_SNAPSHOT_VERIFIED` |

Capture vẫn lưu 27 kết quả API ngoài candidate snapshot để kiểm toán; evaluator loại chúng khỏi cùng bộ 7 ứng viên/query như P4 gốc. Không có mock API. Không chạy lại Analyze/Ground vì P4-FIX chỉ thay scoring Match. Không thay PostgreSQL, Qdrant, benchmark P4 gốc hoặc P5.

## Phân loại lỗi

Hai FAIL ở lượt red là **lỗi sản phẩm**, không phải test harness: test dùng candidate và semantic hit xác định để kiểm tra trực tiếp nhánh source. Lượt green và 100 request API xác nhận trên binary mới. Công cụ formatter XLSX trên Windows thiếu `os.fchmod`; bản sao tạm trong `target` dùng `os.chmod`, sau đó saved-workbook style/formula check PASS. Đây là lỗi công cụ kiểm tra workbook, không ảnh hưởng AI Matching.
