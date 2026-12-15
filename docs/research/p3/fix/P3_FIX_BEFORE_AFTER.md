# P3-FIX – So sánh trước/sau

Baseline P3 không chỉnh sửa: [P3 original](../P3_GEMINI_EXTRACTION_REPORT.md), [metrics original](../P3_FIELD_METRICS.json), SHA manifest [baseline hashes](P3_FIX_BASELINE_HASHES.json), xác minh PASS.

## 2. Runtime trước/sau và mẫu số

| Chỉ số | P3 trước sửa | P3-FIX sau sửa |
| --- | ---: | ---: |
| Analyze/Ground HTTP 200 | 100/100; 100/100 | 100/100; 100/100 |
| Raw Gemini full tương đương | Chưa quan sát | 29/100 |
| Raw Gemini strict | Chưa quan sát | 27/100 |
| Analyze sau Java full tương đương | 69/100 | 80/100 |
| Analyze sau Java strict | 64/100 | 71/100 |
| Ground subject ID đúng | 83/100 | 95/100 |
| Ground level ID đúng | 78/100 | 90/100 |
| Ground coreMatchingReady | 5/100 (có mode tự sinh) | 0/100 |
| Ground bảo toàn budget/lịch | 100/100; 100/100 | 100/100; 100/100 |

Accuracy dùng cùng gold bản nháp và phép đo P3 (subject/level chuẩn hóa, chuyên đề token F1 ≥ 0,7; target của max-only không chấm). **Mẫu số raw và normalized khác nhau nếu thiếu capture**, phải đọc trực tiếp. CoreMatchingReady thấp khi câu không nêu mode là hành vi đúng; Student phải chọn trong Review. Sau sửa, Analyze trung bình 7151 ms, Ground 175 ms.

| Field | P3 normalized | P3-FIX raw | P3-FIX normalized |
| --- | ---: | ---: | ---: |
| subject | 100/100 | 100/100 | 100/100 |
| level | 93/100 | 85/100 | 95/100 |
| teachingMode | 89/100 | 89/100 | 100/100 |
| scheduleDay | 100/100 | 100/100 | 100/100 |
| scheduleTime | 100/100 | 100/100 | 100/100 |
| budgetMin | 100/100 | 100/100 | 100/100 |
| budgetMax | 100/100 | 73/100 | 100/100 |
| budgetTarget | 40/40 | 40/40 | 40/40 |
| weakTopic | 80/100 | 81/100 | 81/100 |
| location | 100/100 | 100/100 | 100/100 |
| scheduleMode | 90/100 | 57/100 | 100/100 |
| budgetMode | 100/100 | 100/100 | 100/100 |

Các query vẫn sai full normalized:

| Query | Field sai |
| --- | --- |
| P2-Q04-1 | weakTopic |
| P2-Q04-2 | weakTopic |
| P2-Q04-3 | weakTopic |
| P2-Q04-4 | weakTopic |
| P2-Q04-5 | weakTopic |
| P2-Q15-1 | weakTopic |
| P2-Q15-2 | weakTopic |
| P2-Q15-3 | weakTopic |
| P2-Q15-4 | weakTopic |
| P2-Q15-5 | weakTopic |
| P2-Q16-1 | weakTopic |
| P2-Q16-2 | weakTopic |
| P2-Q16-3 | weakTopic |
| P2-Q16-4 | weakTopic |
| P2-Q16-5 | weakTopic |
| P2-Q19-1 | level, weakTopic |
| P2-Q19-2 | level, weakTopic |
| P2-Q19-3 | level, weakTopic |
| P2-Q19-4 | level, weakTopic |
| P2-Q19-5 | level |

## 3. Match và UI

Match tutor 920033: trước sửa `matchPercentage=97`, `semantic rankBoost=1.6668`, lý do sai “Hồ sơ giảng dạy nhấn mạnh hình học không gian”; sau sửa HTTP 200, điểm **81**, semantic used **false**, rank boost **0**, lý do ["Đã được duyệt dạy Toán - Lớp 12.","Lịch rảnh trùng Thứ 2 với lịch bạn mong muốn.","Có hỗ trợ học online theo đúng hình thức bạn chọn.","Mức nhận dạy nằm trong khoảng ngân sách bạn đã nêu."], mismatch ["Hồ sơ nêu hạn chế hoặc chưa đủ bằng chứng về “hình học không gian”.","Hồ sơ chưa nêu rõ “hình học không gian”."]. Đây là ablation runtime cho một candidate trên cùng request/candidate store, không phải NDCG toàn bộ ranking. [Evidence API](P3_FIX_RUNTIME_RESULTS.json). Empty-result HARD: HTTP 200, eligible 0, resultCount 0; gợi ý nới điều kiện trong JSON.

Frontend Playwright headless, API thật: **PASS**. Playwright Chromium headless: login, Analyze, Ground clarification, Review confirmation and real Match PASS (1/1). [Evidence UI](P3_FIX_E2E_EVIDENCE.json); [ảnh Review](e2e/03-review-confirmed.png), [ảnh Match](e2e/04-results.png). Không dùng desktop automation hay Chrome cá nhân. Trace được cấu hình lưu khi FAIL; lần PASS này không có trace.



Scoring thay đổi có điều kiện cho candidate chỉ nhắc chủ đề trong mệnh đề hạn chế; kết quả của tutor 920033 trước/sau ở bảng trên. Qdrant retrieval không bị xóa hay reindex, λ và base weights giữ nguyên. So sánh không tách riêng ảnh hưởng lexical khỏi thứ hạng toàn bộ vì P3 baseline không lưu đủ điểm specialty chi tiết cho candidate này; cần snapshot chạy hai binary để làm ablation đầy đủ trước khi đưa vào bài nghiên cứu.
