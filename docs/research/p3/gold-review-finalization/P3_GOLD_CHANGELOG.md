# Changelog Gold P3

Nguyễn Tấn Thịnh đã xác nhận chung rằng phần lớn Gold hợp lý và góp ý rà các ca chưa rõ. Ghi nhận này không bị quy về “chưa có người xem”; các trạng thái PENDING dưới đây chỉ nói về **quyết định theo dòng trong workbook**.

| Hạng mục | Trạng thái | Ghi nhận |
|---|---|---|
| `P3_GOLD_REFERENCE.json` lịch sử | UNCHANGED | Hash bảo toàn trong `P3_GOLD_REVIEW_AUDIT.json`; vẫn là gold quy tắc chưa duyệt. |
| 5 query Spring Boot Q19 | PROPOSED, PENDING | Người duyệt cần quyết định “làm dự án” là `levelHint` theo catalog hay `learningGoal`; chưa sửa nhãn. |
| 10 query TOEIC Q14/Q15 | PROPOSED, PENDING | Đề xuất giữ raw mục tiêu 650/750, tách mã catalog 650+/750+; chưa sửa nhãn. |
| Topic 19 query Q04/Q15/Q16/Q19 | REVIEW FLAG, PENDING | Giữ nguyên câu gốc/Gold; kiểm tra chỗ Analyze bỏ hoặc tách ý. |
| 60 query max-only | GOLD UNCHANGED | `target=null` vẫn đúng câu; 59 output Analyze tự tạo target được ghi là sai lệch hệ thống. |
| HARD/SOFT 100 query | GOLD UNCHANGED | Kiểm tra theo từ ngữ câu gốc khớp 100/100. |
| Gold FINAL | NOT CREATED | Đã có xác nhận chung; 25 ca được gắn cờ còn cần xử lý, 0/100 quyết định theo dòng đã ghi trong workbook. |
| Accuracy human-validated | NOT CALCULATED | Chờ 100 quyết định và Gold FINAL khóa hash. |

Đây là changelog **đề xuất và kiểm tra**, không phải lịch sử chỉnh nhãn đã phê duyệt. Không có hàng Gold nào được tự ý cập nhật.
