# P3 – Điều kiện vào P4

Ngày 2026-12-05. Trạng thái **PARTIAL / NOT READY FOR CLAIMS OF EXTRACTION ACCURACY OR RANKING QUALITY**.

| Gate | Kết quả | Điều kiện tiếp theo |
| --- | --- | --- |
| Gold 100 query độc lập output | PASS cho bản nháp quy tắc; chưa human verified | Người đánh giá độc lập duyệt hoặc adjudicate gold; giữ version mới, không sửa âm thầm gold P3. |
| Runtime Analyze→Ground | 100/100 Analyze và 100/100 Ground HTTP 200 | Bổ sung các query chưa chạy nếu còn; kiểm lại lỗi field-level, không đồng nhất HTTP 200 với accuracy. |
| Gemini raw vs Java normalization | BLOCKED | Instrument raw structured extraction và model response metadata ở harness an toàn, lưu riêng trước normalization; version prompt/source. |
| Mode & lịch | FAIL trên mẫu | Tránh tự sinh ONLINE/OFFLINE khi text thiếu; kiểm HARD “chỉ học được” và regression. Người học xác nhận mode trong Review. |
| Catalog grounding | PARTIAL | Giải quyết các tên môn trùng catalog bằng context/clarification; không tự chọn ID sai. |
| Phủ định chuyên môn | FAIL | Regression 5 dạng phủ định/đối chứng dương; sửa explanation có kiểm chứng, đo riêng ảnh hưởng scoring/semantic. |
| Budget và dạng câu | PASS trên max-only/target-only đã chạy; chưa đủ bao phủ | Giữ P0 budget semantics, thêm mẫu độc lập min-only/range/no-budget trước khẳng định tổng quát. |
| Relevance ranking | BLOCKED | Hai annotation A/B và adjudication cần provenance người duyệt; khóa split, candidate/Qdrant/model; không dùng nhãn AI như nhãn người độc lập. |

P3 dùng cả query TEST để mô tả extraction; vì vậy khi chọn prompt/heuristic cho P4 phải bảo vệ TEST bằng dataset hoặc split mới, ghi version quyết định và không tune trực tiếp trên những lỗi TEST đã quan sát. P4/P5 lịch sử giữ nguyên.
