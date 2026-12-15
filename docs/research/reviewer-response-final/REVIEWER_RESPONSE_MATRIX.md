# Ma trận trả lời phản biện A/C

| Yêu cầu phản biện | Bằng chứng/việc đã làm | Trạng thái | Nội dung cần đồng bộ vào KLTN Word trước, rồi Overleaf |
|---|---|---|---|
| Độ nhạy λ và trọng số | 15 cấu hình TUNING tái dựng offline, `SENSITIVITY_RESULTS.csv`, `SENSITIVITY_ANALYSIS.md`; 15/15 rank counts khớp artifact lịch sử | PARTIAL: chỉ biến thiên trọng số specialty, chưa quét toàn bộ trọng số | Phương pháp: định nghĩa λ chỉ cho rank boost; Kết quả: bảng 15 cấu hình; Thảo luận: không suy ra λ=3 tối ưu. |
| Nguồn A/B và mức độc lập | `ANNOTATION_PROVENANCE.md`; tái tính 667/700, κ=0,9112, weighted κ=0,9362 | PARTIAL: xác nhận riêng từ người dùng, thiếu log ngoài; model/prompt A/B toàn bộ UNKNOWN | Thiết kế gán nhãn: AI hỗ trợ và A/B tự xem/chấp nhận; không viết “hoàn toàn độc lập/thuần người”. |
| Phân xử 33 cặp | Proposals, workbook và manifest P4-FIX; model/prompt v2 riêng cho 33 | PASS đối với provenance lưu | Gán nhãn: phân biệt adjudication AI đề xuất, Nguyễn Tấn Thịnh duyệt. |
| Accuracy Analyze/Ground | `GEMINI_EXTRACTION_AUDIT.md`, response P3-FIX, gold RULE_DRAFT, workbook 100 dòng chờ duyệt | BLOCKED cho human-validated accuracy; exploratory PASS | Phương pháp/Kết quả: raw 29/100, normalized 80/100, strict 71/100, Ground 95/90 nhưng chỉ so với gold quy tắc; chưa dùng chữ “độ chính xác chuyên gia”. |
| HARD đủ nhưng nhãn 0 | P5 30/108 cặp nhãn 0 đều qua HARD, bảng ca B2/B4 | PASS cho hiện tượng trên snapshot | Thảo luận: eligibility không bảo đảm đúng chuyên đề. |
| B4 thắng/thua B2 | `B2_B4_CASE_ANALYSIS.md`: 5/11/4, từng Top-5/nhãn/điểm/bằng chứng | PASS cho số học và bằng chứng lưu; giải thích nhân quả PARTIAL | Kết quả: ca Q05-2 cải thiện, Q07-1/Q07-2 suy giảm; không suy rộng. |
| So sánh baseline BM25/RRF | Ranking cùng snapshot, bảng từng query; P5 NDCG@5 0,9240/0,9217 so B4 0,8790 | PASS mô tả; ưu thế thống kê sau Holm chưa xác lập | Kết quả/Thảo luận: nêu cả baseline có trung bình cao hơn. |
| Kiểm định B4–B2 | P5 Δ=0,00133454, family CI95 [−0,03633094;0,03260315], Holm p=1 | PASS cho tái đối chiếu số học; không có ưu thế | Abstract, Kết quả, Kết luận: không khẳng định B4 vượt B2. |
| HARD, latency, reproducibility | P4 runtime assertions, P5 runtime/latency/manifest, hash mới | PARTIAL: P5 không có ca bị riêng HARD budget loại, không đo production | Thiết kế/Kết quả: P4 400/700 loại; P5 0 HARD violation, Match P50/P95 1371,5/2368,7 ms localhost; nêu giới hạn. |
| Khả năng giải thích/lý do gợi ý | Response lưu `criteria`, `matchingReasons`, `mismatchReasons`; bảng case | PARTIAL: chưa có đánh giá người riêng cho chất lượng diễn giải | Thảo luận: trình bày lý do được xuất, không tuyên bố đã kiểm chứng chất lượng lý do. |

Chưa chỉnh trực tiếp KLTN Word vì không có tệp/vị trí cập nhật trong nhiệm vụ. Chưa chỉnh Overleaf theo ràng buộc phase này. Ma trận này là mapping để đồng bộ theo thứ tự yêu cầu.
