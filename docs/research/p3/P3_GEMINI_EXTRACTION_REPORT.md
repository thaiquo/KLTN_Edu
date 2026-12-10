# P3 – Độ chính xác Analyze và Ground trên 100 truy vấn P2

Ngày 2026-12-05. Trạng thái **PARTIAL**: thực nghiệm API thật có lỗi trường thông tin; đây không phải chứng nhận độ chính xác Gemini thô hoặc chất lượng ranking. Source HEAD `7fb2628` cộng worktree local chưa commit; binary AI đang chạy không có provenance build tuyệt đối. Không sửa source sản phẩm, dataset, A/B, Qdrant hoặc benchmark.

## A. Nghiên cứu cũ dùng làm nền

Đã đối chiếu `docs/PROJECT.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/AI_MATCHING.md`, `docs/research/P0_AI_MATCHING_REVIEW_AUDIT.md` mục J.5–J.6, `docs/research/p1/P1_BASELINE_FREEZE_REPORT.md`, `P2_READINESS_CHECKLIST.md`, `experiment-data-protocol.md`, `docs/research/p2/P2_KLTN_DATA_INTEGRATION_REPORT.md`, `docs/research/p2/P2_QUERIES.json`, `docs/research/p2/kltn-v2/manifest.json` và candidate/Qdrant snapshots, `docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-03`, `docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-04`, `p5-run-1.json`, `p5-run-2.json`. Tái sử dụng kết luận P0 budget max-only và P1/P2 provenance; P4/P5 chỉ là bằng chứng lịch sử, không chạy lại. Thư mục `docs/research/research-audit/` nêu trong yêu cầu không tồn tại; thư mục thực tế là `docs/research/archive/initial-audit/`.

## B. Source, model, prompt

Luồng: `GeminiService.java` prompt extraction/JSON → `NaturalLanguageRequirementAnalyzer.java` chuẩn hóa level, time, budget, HARD/SOFT → `CatalogGroundingService.java` resolve Learning catalog và tạo clarification → Review của Student mới xác nhận HARD/SOFT → Match. Gemini prompt yêu cầu chỉ lấy thông tin tường minh, HARD khi nêu ràng buộc, SOFT khi nói ưu tiên/khoảng. `NaturalLanguageRequirementAnalyzer.java:91–104` giữ mode do Gemini trả nếu không null; Java fallback chỉ chạy khi thiếu mode và hiện không nhận diện trực tiếp mẫu “chỉ học được”. Vì không lưu output Gemini thô, mode SOFT sai trên mẫu này **chưa thể quy riêng** cho Gemini hay Java fallback. Budget min/max là biên; target là mức mong muốn, không tự thành khoảng Match. Config local `.env`: `GEMINI_MODEL=gemini-3.5-flash-lite`; embedding `gemini-embedding-2`. Analyze response không có provider model ID, nên tên model là **config**, chưa xác thực ở từng response. SHA-256 của file source chứa prompt: `56ea8be9d6538f145e9b020566f5c8763810411ead437df8d6d88dd1381e6926`.

## C. Gold reference

[Gold](P3_GOLD_REFERENCE.json) có 100 ID, 20 intent families, 75 TUNING/25 TEST; SHA-256 byte nguồn P2 `1903d08d7293c1d8e1a879c1cfb671806def6ab18d3016aaa45e2d8ef60fc5c1`. Gold được parser quy tắc đọc **văn bản câu hỏi**, tạo trước request runtime; đối chiếu nhất quán 100/100 ID, lịch, mode, topic với metadata P2 nhưng không dùng metadata làm nhãn vắng mặt. Trạng thái **RULE_DRAFT_NOT_HUMAN_ADJUDICATED**. Cả 100 câu không nêu online/offline hoặc địa điểm dù P2 metadata đặt `teachingMode=ONLINE`; gold để null. Có 60 max-only, 40 target-only; không có min-only, range, no-budget. Các dạng thiếu mẫu chỉ có regression P0, không có P3 field accuracy. TEST được xem chỉ để báo cáo mô tả; không dùng kết quả này chọn prompt/trọng số P4.

## D. Runtime request và bảo mật

Student dev fixture đăng nhập qua CSRF + cookie access token; script dùng token chỉ trong bộ nhớ, không lưu cookie, mật khẩu, JWT hoặc API key. Gọi `POST /api/ai/matching/analyze` 100 lần; thành công 100, lỗi 0; `POST /api/ai/matching/ground` 100 lần, HTTP 200 100. Đã thử 100/100; chưa thử 0. Không retry tự động. Không gặp giới hạn quota trong số request đã thực hiện. [Request/response đã lọc bí mật](P3_EXTRACTION_RESULTS.json) giữ query ID, status, duration, requirement và clarifications. Analyze trung bình 3944 ms, p95 6412 ms; Ground trung bình 249 ms, p95 1294 ms.

| Split | Tổng | Đã gọi | Full requirement đúng |
| --- | ---: | ---: | ---: |
| TUNING | 75 | 75 | 48 |
| TEST | 25 | 25 | 21 |

## E. Field-level accuracy

Đây là **accuracy của API Analyze sau Java normalization so với gold bản nháp**, không phải accuracy Gemini thô. Subject/level so không dấu và cho phép tên tương đương có chứa nhau; topic dùng token F1 ≥ 0,7; trường khác so chuẩn hóa hoặc exact. Trường vắng mặt được tính riêng như khả năng **không tự sinh**; budget target của max-only không chấm vì Java/Gemini có thể dùng max làm target hiển thị, không phải target người dùng nêu. Bảng chi tiết từng query nằm trong [metrics](P3_FIELD_METRICS.json).

| Trường | Có/vắng trong câu | Đúng / mẫu số | Tỷ lệ | Bỏ sót | Tự sinh |
| --- | ---: | ---: | ---: | ---: | ---: |
| Môn | 100/0 | 100/100 | 100.0% | 0 | 0 |
| Cấp/lớp | 100/0 | 93/100 | 93.0% | 7 | 0 |
| Hình thức (vắng mặt đúng) | 0/100 | 89/100 | 89.0% | 0 | 11 |
| Thứ | 100/0 | 100/100 | 100.0% | 0 | 0 |
| Giờ | 100/0 | 100/100 | 100.0% | 0 | 0 |
| Budget min (vắng mặt đúng) | 0/100 | 100/100 | 100.0% | 0 | 0 |
| Budget max | 60/40 | 100/100 | 100.0% | 0 | 0 |
| Budget target | 40/0 | 40/40 | 100.0% | 0 | 0 |
| Chuyên đề | 100/0 | 80/100 | 80.0% | 0 | 0 |
| Địa điểm (vắng mặt đúng) | 0/100 | 100/100 | 100.0% | 0 | 0 |
| Lịch HARD/SOFT | 100/0 | 90/100 | 90.0% | 0 | 0 |
| Budget HARD/SOFT | 100/0 | 100/100 | 100.0% | 0 | 0 |

Full requirement đúng theo ngưỡng tương đương đã công bố **69/100**; strict normalized exact toàn bộ trường, gồm tập token chuyên đề bằng nhau: **64/100**. Không gộp Ground vào hai tỷ lệ này. Các câu sai theo ngưỡng tương đương:

| Query ID | Trường sai |
| --- | --- |
| P2-Q03-1 | scheduleMode |
| P2-Q04-1 | weakTopic |
| P2-Q08-1 | scheduleMode |
| P2-Q14-1 | teachingMode, scheduleMode |
| P2-Q15-1 | teachingMode, weakTopic, scheduleMode |
| P2-Q16-1 | weakTopic |
| P2-Q19-1 | level, teachingMode, weakTopic |
| P2-Q15-2 | weakTopic |
| P2-Q04-2 | weakTopic |
| P2-Q04-3 | weakTopic, scheduleMode |
| P2-Q04-4 | weakTopic |
| P2-Q04-5 | weakTopic |
| P2-Q06-3 | scheduleMode |
| P2-Q08-3 | scheduleMode |
| P2-Q11-3 | scheduleMode |
| P2-Q13-3 | scheduleMode |
| P2-Q14-2 | teachingMode |
| P2-Q15-3 | teachingMode, weakTopic |
| P2-Q15-4 | teachingMode, weakTopic |
| P2-Q15-5 | weakTopic |
| P2-Q16-3 | weakTopic |
| P2-Q16-4 | weakTopic |
| P2-Q16-5 | weakTopic |
| P2-Q17-2 | weakTopic |
| P2-Q17-4 | level, teachingMode |
| P2-Q17-5 | weakTopic |
| P2-Q18-4 | level |
| P2-Q19-2 | level, teachingMode, weakTopic |
| P2-Q19-3 | level, teachingMode, scheduleMode |
| P2-Q19-4 | level, teachingMode, weakTopic |
| P2-Q19-5 | level, teachingMode, weakTopic |

## F. Analyze, Ground và phủ định

Ground HTTP 200 100/100; bảo toàn budget 100/100, lịch 100/100, teaching mode 100/100, chuyên đề 100/100, HARD/SOFT 100/100. So với catalog ID đã cố định trong P2: subject 83/100, level 78/100; các ID null/không khớp: P2-Q03-1, P2-Q09-1, P2-Q16-1, P2-Q19-1, P2-Q03-2, P2-Q03-3, P2-Q03-4, P2-Q03-5, P2-Q09-2, P2-Q09-3, P2-Q09-4, P2-Q09-5, P2-Q16-2, P2-Q16-3, P2-Q16-4, P2-Q16-5, P2-Q17-4, P2-Q18-4, P2-Q19-2, P2-Q19-3, P2-Q19-4, P2-Q19-5. Tất cả ID không khớp ở mẫu này đều là **null và có clarification**, không có ID non-null sai; nguyên nhân gồm catalog trùng tên hoặc level thiếu. Ground hỏi teaching mode ở 89/100 câu; core matching ready 5/100. Một số câu TOEIC bị Analyze tự sinh OFFLINE đã thành ready sai về ngữ nghĩa.

Ví dụ có chứng cứ: `P2-Q01-1` giữ đúng Toán 12, thứ 2 19–21, max 260000, HARD; `P2-Q03-1` nêu “chỉ học được” nhưng Analyze trả schedule SOFT; `P2-Q19-1` nêu Spring Boot “làm dự án” nhưng Analyze bỏ level và tự sinh ONLINE; `P2-Q14-1` tự sinh OFFLINE khi câu không nêu mode. Các ví dụ đầy đủ có input/gold/actual theo ID trong ba JSON. [Phân tích phủ định](P3_NEGATION_ANALYSIS.md) chứng minh response P2 của tutor 920033 khẳng định sai thế mạnh hình học không gian từ câu phủ định; Qdrant retrieval, specialty score, rank boost và matchingReasons được phân biệt. Không dùng 700 nhãn A/B đang trống.

## G. Regression và giới hạn

`NaturalLanguageRequirementAnalyzerTest` **27/27 PASS**, `TutorMatchingServiceTest` **42/42 PASS** sau khi giới hạn heap JVM. Lần Maven đầu crash vì thiếu native memory trước khi hoàn tất TutorMatchingServiceTest; đó là lỗi môi trường test harness, không phải assertion sản phẩm. Gold invariants 100/100 PASS. Runtime Analyze/Ground API thật có response HTTP 200 như trên; HTTP 200 không đồng nghĩa đúng nội dung. Chưa instrument raw Gemini extraction, do đó accuracy riêng Gemini = **chưa đo**; Java normalization và Ground phải báo riêng. Không có probe P3 cho min-only/range/no-budget, cũng chưa kiểm thử lại Match theo 100 câu.

## H–J. File, blocker và ý nghĩa cho phản biện

KEEP: sáu file P3 và `scripts/research/p3-extraction.mjs`, `p3-metrics.mjs`, `p3-negation-runtime.mjs`, `p3-report.mjs` để tái lập. ARCHIVE: runtime evidence JSON và source/prompt hash trong P3, cùng artifact P2 lịch sử giữ nguyên. DELETE: hai log JVM crash `hs_err_pid7276.log` và `replay_pid7276.log` do lần test harness P3 sinh trong `backend/ai-service/`; lỗi đã ghi trong báo cáo và log có thể tái tạo. Cần xác minh gold bởi người độc lập, ghi provider model/prompt provenance, xử lý mode tự sinh và HARD lịch sai, phân giải catalog cùng tên, và regression phủ định trước khi đưa P3 vào đánh giá P4. [Readiness](P3_READINESS_FOR_P4.md) nêu gate cụ thể. Bằng chứng P3 trả lời phản biện về khả năng trích xuất có số mẫu và sai số rõ ràng; **không** chứng minh ranking ưu việt hay độ chính xác riêng của Gemini thô.
