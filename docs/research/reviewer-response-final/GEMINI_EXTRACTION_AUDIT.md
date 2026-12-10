# Audit Analyze/Ground trên P3-FIX

**Trạng thái human-validated accuracy: BLOCKED.** `P3_GOLD_REFERENCE.json` có 100 query nhưng `labelStatus=RULE_DRAFT_NOT_HUMAN_ADJUDICATED` ở cấp tệp và từng query. Chưa tìm thấy gold có người duyệt. Không tự thay người chấm hoặc gọi lại Gemini. Các tỷ lệ dưới đây là **exploratory so với gold do quy tắc tạo**, không phải độ chính xác được chuyên gia xác nhận hay phép đo người dùng thực.

| Chỉ số so với gold quy tắc | Raw Gemini | Analyze sau Java | Ground |
|---|---:|---:|---:|
| Toàn bộ trường tương đương | 29/100 | 80/100 | — |
| Toàn bộ trường strict | 27/100 | 71/100 | — |
| Môn | 100/100 | 100/100 | subject ID 95/100 |
| Cấp độ | 85/100 | 95/100 | level ID 90/100 |
| Ngày/giờ lịch | 100/100 mỗi trường | 100/100 mỗi trường | preserve 100/100 |
| Budget min | 100/100 | 100/100 | preserve 100/100 |
| Budget max | 73/100 | 100/100 | preserve 100/100 |
| Budget target | 40/40 | 40/40 | preserve 100/100 |
| Schedule mode HARD/SOFT | 57/100 | 100/100 | preserve 100/100 |
| Budget mode HARD/SOFT | 100/100 | 100/100 | preserve 100/100 |
| Weak topic | 81/100 | 81/100 | preserve 100/100 |

Nguồn: `P3_FIX_FIELD_METRICS.json`, `P3_FIX_RUNTIME_RESULTS.json`, `P3_FIX_RAW_GEMINI.json`. 100/100 Analyze và Ground HTTP 200; model P3 được capture là `gemini-3.5-flash-lite`. Các tỷ lệ Ground ID so với gold quy tắc; “preserve” chỉ kiểm tra Ground giữ trường Analyze, không đo chính xác lâm sàng/nghiệp vụ. `coreMatchingReady=0` trong capture này do thiếu thông tin cần xác nhận ở quy trình thử, không được diễn giải thành 0% extraction accuracy.

Để mở khóa accuracy có người duyệt, reviewer cần kiểm tra từng query và sửa gold nếu cần, sau đó **khóa bản gold mới** rồi tính lại theo cùng rubric và phiên bản response đã lưu. Tệp `P3_GOLD_HUMAN_REVIEW.xlsx` là mẫu chờ duyệt, không chứa nhãn “đã duyệt” giả. Cần ghi reviewer, thời điểm xác nhận thực và nguồn sửa, rồi mới tính human-validated accuracy.
