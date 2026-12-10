# P4 – Điều kiện chuyển P5

**LABEL_GATE_BLOCKED; chỉ dùng kết quả P4 như phân tích kỹ thuật/exploratory.** [Agreement](P4_ANNOTATION_AGREEMENT_REPORT.md), [benchmark](P4_EVALUATION_REPORT.md), [manifest](P4_REPRODUCIBILITY_MANIFEST.json).

1. Người phân xử cung cấp finalLabel, tên/vai trò và rationale cho đúng 33 cặp bất đồng; đối chiếu labelA/B với hai file reviewed. Không yêu cầu chấm lại 700 cặp.
2. Lưu handoff/provenance hai người A/B và quá trình dùng AI, xác nhận mức độ độc lập và việc họ đã xem/chấp nhận nhãn; không mô tả AI-assisted output là HUMAN_INDEPENDENT nếu thiếu bằng chứng.
3. Chốt cấu hình thuật toán và hash trước đánh giá confirmatory. 25 TEST P2/P3 đã được xem; cần holdout family mới, không dùng để tuning.
4. Điều tra semantic boost còn sai với weak topic ghép và semantic specialty không hoạt động như tài liệu cũ mô tả. Bất kỳ sửa scoring nào phải tạo version/run mới, không ghi đè P4 này.
5. Giảm hiệu ứng trần: 400/700 cặp bị HARD loại, nhiều query chỉ có 2–5 eligible và NDCG@5 gần 1. Cần candidate pool/intent family mới trước tuyên bố chất lượng ranking hay ưu thế B4.

Sau khi qua các gate, tạo P4_FINAL_RELEVANCE_LABELS.csv với provenance AGREEMENT hoặc HUMAN_ADJUDICATED, rồi chạy evaluator confirmatory trên holdout mới. Cho tới đó không công bố B4 thắng baseline dựa trên các p-value exploratory này.
