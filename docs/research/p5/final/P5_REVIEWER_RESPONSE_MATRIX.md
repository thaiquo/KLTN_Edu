# P5 – Ma trận đáp ứng phản biện A/C

| Vấn đề cần trả lời | Bằng chứng hiện có | Trạng thái và cách viết trung thực |
|---|---|---|
| Nguồn nhãn, A/B độc lập, AI hỗ trợ | `P5_ANNOTATION_PROVENANCE.md`, manifest P4-FIX, 700 final labels | A/B chấm riêng theo xác nhận người dùng; `USER_REPORTED_INDEPENDENT_ANNOTATION`; chưa kiểm chứng bên ngoài. AI hỗ trợ cả A/B; 33 tranh chấp do AI đề xuất, Nguyễn Tấn Thịnh duyệt. |
| Đồng thuận giữa hai người | `P4_ANNOTATION_AGREEMENT_REPORT.md`, `P5_ANNOTATION_PROVENANCE.md` | 667/700 = 95,2857%; Cohen's kappa 0,9112; weighted kappa 0,9362. Các số này không chứng minh không có AI hỗ trợ. |
| Leakage và holdout mới | `P5_HOLDOUT_PROTOCOL.md`, query/snapshot hash và workbook gốc/trả lại trong manifest P5 | 10 family/20 truy vấn mới, khóa trước runtime; Agent đã xem hồ sơ/source khi thiết kế. Nhãn được gửi sau khi khóa ranking. Không gọi blind đối với người thiết kế hoặc xác nhận độc lập quy trình reviewer khi thiếu log. TEST P2 cũ từng được quan sát. |
| Đối chứng công bằng | `P5_BENCHMARK_RESULTS.json`, `P5_RUNTIME_CAPTURE.json` | B0–B4, BM25, RRF trên cùng 108 cặp và cùng HARD. Cosine trùng thứ tự B3 ở 20/20, không xem là đối chứng độc lập. |
| Nhãn 0 của gia sư đủ HARD và phủ định | `P5_FINAL_HOLDOUT_LABELS.csv`, snapshot, `P3_FIX_REPORT.md` | 30/108 cặp đủ HARD có nhãn 0; phân tích chi tiết phủ định/lý do vẫn phụ thuộc chất lượng nhãn và không được tuyên bố đã có người chấm riêng explanations. |
| Độ chính xác Gemini Analyze | `P3_GEMINI_EXTRACTION_REPORT.md`, `P3_RAW_GEMINI_OBSERVABILITY.md` trong `p3/fix/` | P3 Analyze sau Java normalization đạt 69/100 theo ngưỡng tương đương với gold quy tắc bản nháp, 64/100 strict; **không** phải accuracy Gemini thô. P5 không chạy lại Analyze/Ground hàng loạt hoặc tuyên bố độ chính xác mới. |
| Ablation và sensitivity λ/trọng số | `P4_FIX_ABLATION.json`, `P4_FIX_SENSITIVITY.json`, `P4_FIX_REPORT.md` | Kết quả lịch sử trên P2; λ=3 production. Sensitivity λ khác chỉ offline trên TUNING, chưa có kiểm định trên holdout P5. |
| Ưu thế B4 so B2 | `P5_STATISTICAL_TESTS.json`, `P5_BENCHMARK_RESULTS.json` | P5 B4/B2 NDCG@5 0,8790/0,8776; family CI chạm 0, Holm p=1. Không tuyên bố B4 vượt B2. P4-FIX lịch sử cũng không hỗ trợ ưu thế có ý nghĩa. |
| BM25/RRF trên tập mới | `P5_BENCHMARK_RESULTS.json`, `P5_STATISTICAL_TESTS.json` | NDCG@5 BM25 0,9240, RRF 0,9217, B4 0,8790. BM25/RRF cao hơn về trung bình; chênh lệch với B4 không có ý nghĩa sau Holm, cần báo cả số liệu bất lợi cho B4. |
| Độ trễ và khả năng tái lập | `P5_LATENCY_RESULTS.json`, `P5_REPRODUCIBILITY_MANIFEST.json` | Đo API localhost riêng cho Match/semantic/Search V2, có P50/P95, hash và phiên bản; không đại diện latency frontend hay production. |
| Khả năng giải thích, tính chuyên đề | Runtime capture lưu criteria, semantic signal, matching/mismatch reasons; 30 nhãn 0 đủ HARD | Có bằng chứng response và nhãn relevance, nhưng chất lượng chính lời giải thích chưa được chấm riêng. |
| Giới hạn dữ liệu và ngoại suy | Snapshot 45 gia sư duy nhất/60 hiện có, 161 điểm Qdrant | 108 cặp, 10 scope, mọi cặp đều HARD-eligible; chưa kiểm tra ngoại suy production hoặc HARD exclusion trên tập P5 này. |
| Tài liệu tham khảo và định dạng SSRC | Ghi chú công việc cho bản thảo | Cần rà soát nguồn trích dẫn và format SSRC khi sửa bài báo; P5 không chỉnh Overleaf/Word. |

Ma trận này chỉ định nội dung phản hồi; không tự nhận đã gửi phản biện hoặc chỉnh bản thảo bên ngoài repository.
