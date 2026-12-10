# P4-FIX – Điều kiện chuyển P5 sau adjudication

**Adjudication gate PASS:** Nguyễn Tấn Thịnh xác nhận ngày 05/12/2026 đã đọc, kiểm tra và đồng ý toàn bộ 33 đề xuất AI. Workbook ghi đúng 33 `finalLabel`, reviewer và một thời điểm ghi nhận chung `2026-12-05T07:50:41.214Z`. Kết hợp 667 cặp A/B đồng thuận tạo đủ 700 nhãn trong `P4_FINAL_RELEVANCE_LABELS.csv`; kiểm tra key, nhãn, snapshot và provenance PASS. Nguồn 33 cặp là `AI_ASSISTED_HUMAN_APPROVED`; 667 cặp còn lại là `AB_AGREEMENT_AI_ASSISTED_REVIEWED`. Đây không phải bằng chứng A/B được chấm độc lập hoàn toàn.

**P5 confirmatory gate vẫn chưa đạt.** B4 NDCG@5 ALL=0.9964, B2=0.9881; family-clustered Δ=0.0083, CI95 [0, 0.0218], Holm p=1.0000. TEST cũ có 25 query/5 family, đã được quan sát trong P3/P4 và có B2=B4 NDCG@5=1.0000. Không kết luận B4 vượt B2.

Để chuyển sang đánh giá confirmatory ở P5:

1. Khóa version source/JAR, ranking, nhãn cuối và manifest duyệt. Nếu thay scoring hoặc λ, tạo run mới và kiểm thử lại; không ghép nhãn cũ với ranking khác mà không ghi phiên bản.
2. Thu thập family holdout mới chưa dùng khi xem prompt, sửa thuật toán hoặc chọn cấu hình. Giữ phân tách TUNING/TEST theo family và lưu provenance người đánh giá, mức dùng AI, cách họ xem/duyệt.
3. Tăng ca có đủ ứng viên hợp lệ và độ phân biệt nhãn: 400/700 cặp hiện bị HARD loại, chỉ 78/100 query có relevant, NDCG@5 gần trần.
4. Định nghĩa trước so sánh chính, ngưỡng kết luận và cách xử lý phụ thuộc theo family. Báo cáo CI, hiệu ứng và p-value đã hiệu chỉnh cùng coverage/Recall; không chỉ chọn metric có lợi sau khi nhìn kết quả.

Không cần gọi lại Gemini/Match, reindex Qdrant hay sửa dataset cho bước chốt 33 nhãn này. [Báo cáo P4-FIX](P4_FIX_REPORT.md) và `P4_FIX_ADJUDICATION_FINAL_MANIFEST.json` lưu kết quả cùng hash nguồn.
