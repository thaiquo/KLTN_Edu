# P4-FIX – Đối chiếu trước và sau

| Thành phần | P4 trước sửa | P4-FIX |
| --- | --- | --- |
| Specialty semantic | `specialtyScore(..., null)` nên nhánh semantic không chạy | Semantic hit hợp lệ cập nhật đóng góp specialty, tối đa 1 điểm |
| Rank boost ở cấu hình λ=3 | Tối đa 3 điểm, đứng riêng | Tối đa 2 điểm; tổng specialty + rank ≤3 |
| Weak topic ghép | Cả chuỗi dài có thể vượt qua kiểm tra phủ định theo ngưỡng từ khóa | Tách các vế “và”; vế chỉ xuất hiện trong câu hạn chế chặn semantic boost và không thành matching reason |
| P2-Q01-1 / P2-01 | raw 94.9576; specialty 34.04; boost 3; 98% | raw 95.9576; specialty 35.04; boost 2; 98% |
| P2-Q01-1 / P2-02 | raw 85.2274; boost 1.6668; 87% | raw 85.2274; boost 0; 85%; mismatch giải thích hạn chế |
| B4 NDCG@5 A/B trên nhãn reviewed | 1.0000 / 0.9967 | 1.0000 / 0.9967 |
| Bỏ semantic specialty khỏi full | Không đổi ranking do nhánh dormant | 10/100 query đổi thứ tự; 0/100 đổi top-1 |
| Bỏ rank boost khỏi full | 30/100 query đổi thứ tự | 19/100 query đổi thứ tự; 1/100 đổi top-1 |

B0/B1/B2/B3/BM25/RRF giữ nguyên định nghĩa và dữ liệu đầu vào. B4 được tính từ response runtime P4-FIX; 100/100 thứ tự khớp API. Bảng metric A/B phía trên là kết quả trước khi 33 bất đồng được người dùng duyệt. Trên 700 nhãn cuối, B2 NDCG@5=0.9881 và B4=0.9964, nhưng CI family-clustered của hiệu B4–B2 chứa 0, Holm p=1.0000; không có bằng chứng thống kê đủ để tuyên bố B4 vượt B2.

Các file P2/P3/P4 lịch sử trong baseline hash list không đổi. TEST 25 query đã được xem trong P3/P4 nên không phải holdout mù. Sensitivity mới chỉ áp dụng lên 75 TUNING, là phép thay trọng số specialty và rank boost offline, không đổi cấu hình production.
