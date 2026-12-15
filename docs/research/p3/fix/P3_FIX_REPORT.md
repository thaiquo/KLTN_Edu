# P3-FIX – Kết quả sửa AI Matching

Ngày 2026-12-05. **Runtime 100/100 Analyze, 100/100 Ground; P3-FIX kỹ thuật đã kiểm chứng; P3 nghiên cứu vẫn PARTIAL**. Gold P3 vẫn là `RULE_DRAFT_NOT_HUMAN_ADJUDICATED`; không coi tỷ lệ ở đây là đánh giá người độc lập hoặc holdout mới. Baseline P3 trước sửa được giữ nguyên và kiểm SHA-256: **PASS**.

## 1. Nguyên nhân và thay đổi

| Lỗi | Nguyên nhân trước sửa | Xử lý sau sửa |
| --- | --- | --- |
| Tự sinh ONLINE/OFFLINE | `NaturalLanguageRequirementAnalyzer` chuyển thẳng `extraction.teachingMode` vào API. | Chỉ nhận mode có bằng chứng trong câu: online/qua mạng/trực tuyến hoặc offline/trực tiếp/tại nhà. Câu thiếu hoặc mâu thuẫn trả null; Ground hỏi `TEACHING_MODE`. |
| Lịch HARD/SOFT sai | Java giữ mode Gemini khác null; fallback không nhận đủ “chỉ học được”, và chuẩn hóa dấu chưa đổi `đ` thành `d`. | Quy tắc tường minh trên câu nguồn quyết định HARD/SOFT; preference không bị nâng HARD, trường hợp không rõ là SOFT để Review xác nhận. |
| Catalog trùng tên | Ground lọc theo level name/code nhưng nhiều catalog cùng có “Lớp 10”. | Dùng education level THPT/THCS và ngữ cảnh “thi vào lớp 10”; nếu còn nhiều ứng viên, clarification thay vì chọn đầu. |
| Giải thích phủ định | Token chủ đề trong câu “chưa/không/thiếu…” được coi là bằng chứng tích cực. Lexical specialty và semantic boost cũng có thể nhận tín hiệu này. | Chỉ dùng mệnh đề khẳng định cho lexical topic evidence; câu hạn chế sinh mismatch/uncertainty. Khi chỉ có nhắc chủ đề trong hạn chế, semantic hit vẫn được ghi nhận nhưng không cộng rank boost. Bằng chứng khẳng định độc lập vẫn được giữ. |
| Không đo Gemini riêng | API P3 chỉ trả Analyze sau Java. | `GeminiResearchCapture` opt-in, bean chỉ có profile dev; ghi structured extraction trước Java cùng message hash, prompt hash, model provider/version, response ID, latency và JAR SHA; không ghi request text/token/key. |

Không đổi prompt, model được cấu hình, dataset, catalog, PostgreSQL, Qdrant, weights hoặc λ=3.0. **Có thay đổi scoring có điều kiện phủ định**; đây là phiên bản mới, không ghi đè benchmark P4/P5. Source HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5` trên branch `community-moderation-fix` với worktree dirty; JAR SHA-256 `01efcfafdc79a4b952d7b7496bdfb40130e6af9d18b38202b0b317db1a02ef91`. [Manifest build](P3_FIX_BUILD_PROVENANCE.json) có hash từng source. Binary chạy với semantic index recovery và chatbot auto-sync tắt để không reindex.

Vị trí sửa chính: [NaturalLanguageRequirementAnalyzer.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/NaturalLanguageRequirementAnalyzer.java) dòng 87, 99, 108 (mode/lịch); [CatalogGroundingService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/CatalogGroundingService.java) dòng 182, 194 (catalog); [TutorMatchingService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java) dòng 469, 751, 943, 1026 (boost, specialty, giải thích); [GeminiService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiService.java) dòng 153 và [GeminiResearchCapture.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiResearchCapture.java) dòng 25 (raw capture). Harness: [p3-fix-runtime.mjs](../../../../scripts/research/p3-fix-runtime.mjs), [p3-fix-metrics.mjs](../../../../scripts/research/p3-fix-metrics.mjs) và [Playwright spec](../../../../frontend-web/e2e/p3-fix-ai-matching.spec.js).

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

## 4. Kiểm thử và giới hạn

Trước sửa: 106 test trong ba suite, **5 assertion FAIL + 1 ERROR** đã tái hiện các lỗi. Sau sửa: full AI suite **354 tests = 350 PASS, 4 skipped, 0 failures/errors**; JAR package PASS. [Regression](P3_FIX_REGRESSION_RESULTS.md) và [raw observability](P3_RAW_GEMINI_OBSERVABILITY.md) có chi tiết. P3-FIX đo lại đúng bộ 100 câu đã bị quan sát ở P3; không gọi đây là holdout độc lập. Không đánh giá lại 700 cặp A/B, không chạy B0–B4/P4/P5. Các lỗi chuyên đề/level còn lại được liệt kê theo query trong metrics; không hardcode theo query ID để sửa chúng.

Trong lượt chạy, Docker Desktop mất daemon sau khi thử build frontend đồng thời (Vite báo hết bộ nhớ); Ground của P2-Q11-2 trả 503. Sau khôi phục Docker, harness dùng lại Analyze đã lưu và chỉ gọi lại Ground cho ca đó. Không lặp request Gemini của 36 ca trước. PostgreSQL được kiểm tra read-only có 60 gia sư; Qdrant collection tutor_capabilities_v1 có 161 points sau khôi phục. Đây là gián đoạn môi trường/test harness, không phải lỗi phân tích AI.
