# Phân tích độ nhạy P4-FIX trên TUNING

**Trạng thái: PASS cho tái dựng offline; PARTIAL cho lựa chọn tham số.** `SENSITIVITY_RESULTS.csv` có 15 cấu hình (hệ số trọng số specialty 0,5/1/1,5 × λ rank boost 0/1,5/3/4,5/6) trên đúng 75 query TUNING P4. Đây là các cấu hình đã định nghĩa trong `scripts/research/p4-fix-benchmark.mjs`; λ ở đây chỉ nhân `semantic.rankBoost`, còn specialty semantic nằm trong criterion specialty. Vì vậy không diễn giải λ=0 là tắt mọi tín hiệu semantic. λ production vẫn bằng 3.

Nguồn score là `P4_FIX_RUNTIME_CAPTURE.json`; candidate và HARD từ snapshot P2 KLTN v2; nhãn từ `P4_FINAL_RELEVANCE_LABELS.csv`. Điểm mỗi cấu hình được tính lại theo `100 Σ(weight_i × factor_i × normalizedScore_i) / Σ(weight_i × factor_i) + rankBoost × λ/3`, rồi xếp theo score, rating, số review và alias như evaluator P4. Việc nhân trọng số specialty giữ quy tắc chuẩn hóa; tập đủ HARD giữ nguyên. Đối chiếu độc lập với `P4_FIX_SENSITIVITY.json`: Top-1 và số truy vấn đổi thứ tự khớp **15/15**; cấu hình (1,3) khớp B4 **75/75**. Không gọi lại Match/Gemini.

| Cấu hình | NDCG@5 | Recall@5 | Top-1 đổi | Thứ tự đổi |
|---|---:|---:|---:|---:|
| specialty 0,5; λ 0 | 0,995140 | 0,943350 | 2 | 18 |
| specialty 1; λ 3 (production) | 0,995140 | 0,943350 | 0 | 0 |
| specialty 1; λ 6 | 0,998888 | 0,943350 | 2 | 10 |
| specialty 1,5; λ 6 | 0,995383 | 0,943350 | 3 | 14 |

Đây là vài hàng tiêu biểu; bảng đầy đủ và nguồn từng cấu hình nằm trong CSV. NDCG/Recall có mẫu số **58/75** query có nhãn liên quan; 17 query không có nhãn ≥1 được loại khỏi macro metric theo evaluator P4. Recall không đổi ở mọi cấu hình vì hoán vị trong cùng tập ứng viên; NDCG thay đổi nhẹ. Tất cả 15 cấu hình có **0 HARD violation** do chỉ xếp lại ứng viên đã qua lọc.

Các metric mới là **tái dựng offline hồi cứu** với final labels được chốt sau quá trình tuning, không phải phép đo runtime mới và không phải phép chọn hyperparameter tiền đăng ký. Mức NDCG gần trần ở TUNING làm độ phân giải thấp; giá trị λ=6 cao hơn một ít trong vài cấu hình không chứng minh tối ưu hay khả năng ngoại suy. Không dùng P4 TEST hoặc P5 để chọn lại λ. Chưa khảo sát riêng các trọng số môn/lịch/ngân sách/khu vực; yêu cầu độ nhạy toàn bộ vector trọng số vì vậy còn **PARTIAL**. `P4_FIX_ABLATION.json` đã có ablation kỹ thuật không nhãn trên 100 query, được giữ làm chứng cứ riêng, không trộn với bảng NDCG hồi cứu này.
