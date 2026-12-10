import { readFileSync, writeFileSync } from 'node:fs';
const path = (name) => new URL(`../../docs/research/p3/${name}`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(path(name), 'utf8'));
const gold = read('P3_GOLD_REFERENCE.json');
const result = read('P3_EXTRACTION_RESULTS.json');
const metric = read('P3_FIELD_METRICS.json');
const attempts = result.attempts;
const success = attempts.filter((a) => a.analyze.http === 200 && a.analyze.requirement);
const groundSuccess = attempts.filter((a) => a.ground?.http === 200);
const average = (values) => values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
const p95 = (values) => values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] : null;
const latencyAnalyze = success.map((a) => a.analyze.durationMs);
const latencyGround = groundSuccess.map((a) => a.ground.durationMs);
const splitStats = ['TUNING', 'TEST'].map((split) => {
  const ids = new Set(gold.queries.filter((q) => q.split === split).map((q) => q.queryId));
  return `| ${split} | ${ids.size} | ${attempts.filter((a) => ids.has(a.queryId)).length} | ${metric.rows.filter((r) => ids.has(r.queryId) && r.fullRequirementCorrect).length} |`;
}).join('\n');
const fieldLabels = { subject: 'Môn', level: 'Cấp/lớp', teachingMode: 'Hình thức (vắng mặt đúng)', scheduleDay: 'Thứ', scheduleTime: 'Giờ', budgetMin: 'Budget min (vắng mặt đúng)', budgetMax: 'Budget max', budgetTarget: 'Budget target', weakTopic: 'Chuyên đề', location: 'Địa điểm (vắng mặt đúng)', scheduleMode: 'Lịch HARD/SOFT', budgetMode: 'Budget HARD/SOFT' };
const fieldTable = Object.entries(metric.fields).map(([name, s]) => `| ${fieldLabels[name]} | ${s.presentDenominator}/${s.absentDenominator} | ${s.correct}/${s.denominator} | ${s.accuracy === null ? 'N/A' : (100 * s.accuracy).toFixed(1) + '%'} | ${s.omitted} | ${s.invented} |`).join('\n');
const failureTable = metric.rows.filter((r) => !r.fullRequirementCorrect).map((r) => {
  const failed = Object.entries(r.fieldOutcomes).filter(([, v]) => v === 'FAIL').map(([k]) => k).join(', ');
  return `| ${r.queryId} | ${failed} |`;
}).join('\n') || '| Không có trong mẫu | — |';
const groundProblems = metric.rows.filter((r) => r.ground && (!r.ground.subjectIdCorrect || !r.ground.levelIdCorrect)).map((r) => r.queryId).join(', ') || 'Không có';
const status = 'PARTIAL'; // Raw Gemini output and human-adjudicated gold remain unavailable.
const report = `# P3 – Độ chính xác Analyze và Ground trên 100 truy vấn P2

Ngày 2026-12-05. Trạng thái **${status}**: thực nghiệm API thật có lỗi trường thông tin; đây không phải chứng nhận độ chính xác Gemini thô hoặc chất lượng ranking. Source HEAD \`7fb2628\` cộng worktree local chưa commit; binary AI đang chạy không có provenance build tuyệt đối. Không sửa source sản phẩm, dataset, A/B, Qdrant hoặc benchmark.

## A. Nghiên cứu cũ dùng làm nền

Đã đối chiếu \`docs/PROJECT.md\`, \`docs/IMPLEMENTATION_STATUS.md\`, \`docs/AI_MATCHING.md\`, \`docs/research/P0_AI_MATCHING_REVIEW_AUDIT.md\` mục J.5–J.6, \`docs/research/p1/P1_BASELINE_FREEZE_REPORT.md\`, \`P2_READINESS_CHECKLIST.md\`, \`experiment-data-protocol.md\`, \`docs/research/p2/P2_KLTN_DATA_INTEGRATION_REPORT.md\`, \`docs/research/p2/P2_QUERIES.json\`, \`docs/research/p2/kltn-v2/manifest.json\` và candidate/Qdrant snapshots, \`docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-03\`, \`docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-04\`, \`p5-run-1.json\`, \`p5-run-2.json\`. Tái sử dụng kết luận P0 budget max-only và P1/P2 provenance; P4/P5 chỉ là bằng chứng lịch sử, không chạy lại. Thư mục \`docs/research/research-audit/\` nêu trong yêu cầu không tồn tại; thư mục thực tế là \`docs/research/archive/initial-audit/\`.

## B. Source, model, prompt

Luồng: \`GeminiService.java\` prompt extraction/JSON → \`NaturalLanguageRequirementAnalyzer.java\` chuẩn hóa level, time, budget, HARD/SOFT → \`CatalogGroundingService.java\` resolve Learning catalog và tạo clarification → Review của Student mới xác nhận HARD/SOFT → Match. Gemini prompt yêu cầu chỉ lấy thông tin tường minh, HARD khi nêu ràng buộc, SOFT khi nói ưu tiên/khoảng. \`NaturalLanguageRequirementAnalyzer.java:91–104\` giữ mode do Gemini trả nếu không null; Java fallback chỉ chạy khi thiếu mode và hiện không nhận diện trực tiếp mẫu “chỉ học được”. Vì không lưu output Gemini thô, mode SOFT sai trên mẫu này **chưa thể quy riêng** cho Gemini hay Java fallback. Budget min/max là biên; target là mức mong muốn, không tự thành khoảng Match. Config local \`.env\`: \`GEMINI_MODEL=gemini-3.5-flash-lite\`; embedding \`gemini-embedding-2\`. Analyze response không có provider model ID, nên tên model là **config**, chưa xác thực ở từng response. SHA-256 của file source chứa prompt: \`${result.promptSourceSha256}\`.

## C. Gold reference

[Gold](P3_GOLD_REFERENCE.json) có 100 ID, 20 intent families, 75 TUNING/25 TEST; SHA-256 byte nguồn P2 \`${gold.sourceSha256}\`. Gold được parser quy tắc đọc **văn bản câu hỏi**, tạo trước request runtime; đối chiếu nhất quán 100/100 ID, lịch, mode, topic với metadata P2 nhưng không dùng metadata làm nhãn vắng mặt. Trạng thái **RULE_DRAFT_NOT_HUMAN_ADJUDICATED**. Cả 100 câu không nêu online/offline hoặc địa điểm dù P2 metadata đặt \`teachingMode=ONLINE\`; gold để null. Có 60 max-only, 40 target-only; không có min-only, range, no-budget. Các dạng thiếu mẫu chỉ có regression P0, không có P3 field accuracy. TEST được xem chỉ để báo cáo mô tả; không dùng kết quả này chọn prompt/trọng số P4.

## D. Runtime request và bảo mật

Student dev fixture đăng nhập qua CSRF + cookie access token; script dùng token chỉ trong bộ nhớ, không lưu cookie, mật khẩu, JWT hoặc API key. Gọi \`POST /api/ai/matching/analyze\` ${attempts.length} lần; thành công ${success.length}, lỗi ${attempts.length - success.length}; \`POST /api/ai/matching/ground\` ${attempts.filter((a) => a.ground).length} lần, HTTP 200 ${groundSuccess.length}. Đã thử ${attempts.length}/100; chưa thử ${result.unattempted.length}. Không retry tự động. ${result.stoppedReason ? `Dừng: ${result.stoppedReason}.` : 'Không gặp giới hạn quota trong số request đã thực hiện.'} [Request/response đã lọc bí mật](P3_EXTRACTION_RESULTS.json) giữ query ID, status, duration, requirement và clarifications. Analyze trung bình ${average(latencyAnalyze)} ms, p95 ${p95(latencyAnalyze)} ms; Ground trung bình ${average(latencyGround)} ms, p95 ${p95(latencyGround)} ms.

| Split | Tổng | Đã gọi | Full requirement đúng |
| --- | ---: | ---: | ---: |
${splitStats}

## E. Field-level accuracy

Đây là **accuracy của API Analyze sau Java normalization so với gold bản nháp**, không phải accuracy Gemini thô. Subject/level so không dấu và cho phép tên tương đương có chứa nhau; topic dùng token F1 ≥ 0,7; trường khác so chuẩn hóa hoặc exact. Trường vắng mặt được tính riêng như khả năng **không tự sinh**; budget target của max-only không chấm vì Java/Gemini có thể dùng max làm target hiển thị, không phải target người dùng nêu. Bảng chi tiết từng query nằm trong [metrics](P3_FIELD_METRICS.json).

| Trường | Có/vắng trong câu | Đúng / mẫu số | Tỷ lệ | Bỏ sót | Tự sinh |
| --- | ---: | ---: | ---: | ---: | ---: |
${fieldTable}

Full requirement đúng theo ngưỡng tương đương đã công bố **${metric.fullRequirementCorrect.count}/${metric.fullRequirementCorrect.denominator}**; strict normalized exact toàn bộ trường, gồm tập token chuyên đề bằng nhau: **${metric.strictExactFullRequirement.count}/${metric.strictExactFullRequirement.denominator}**. Không gộp Ground vào hai tỷ lệ này. Các câu sai theo ngưỡng tương đương:

| Query ID | Trường sai |
| --- | --- |
${failureTable}

## F. Analyze, Ground và phủ định

Ground HTTP 200 ${metric.ground.http200}/${metric.denominatorQueries}; bảo toàn budget ${metric.ground.budgetPreserved}/${metric.denominatorQueries}, lịch ${metric.ground.schedulePreserved}/${metric.denominatorQueries}, teaching mode ${metric.ground.teachingModePreserved}/${metric.denominatorQueries}, chuyên đề ${metric.ground.weakTopicsPreserved}/${metric.denominatorQueries}, HARD/SOFT ${metric.ground.constraintModesPreserved}/${metric.denominatorQueries}. So với catalog ID đã cố định trong P2: subject ${metric.ground.subjectIdCorrect}/${metric.denominatorQueries}, level ${metric.ground.levelIdCorrect}/${metric.denominatorQueries}; các ID null/không khớp: ${groundProblems}. Tất cả ID không khớp ở mẫu này đều là **null và có clarification**, không có ID non-null sai; nguyên nhân gồm catalog trùng tên hoặc level thiếu. Ground hỏi teaching mode ở ${metric.rows.filter((r) => r.ground?.teachingModeClarification).length}/${metric.denominatorQueries} câu; core matching ready ${metric.rows.filter((r) => r.ground?.ready).length}/${metric.denominatorQueries}. Một số câu TOEIC bị Analyze tự sinh OFFLINE đã thành ready sai về ngữ nghĩa.

Ví dụ có chứng cứ: \`P2-Q01-1\` giữ đúng Toán 12, thứ 2 19–21, max 260000, HARD; \`P2-Q03-1\` nêu “chỉ học được” nhưng Analyze trả schedule SOFT; \`P2-Q19-1\` nêu Spring Boot “làm dự án” nhưng Analyze bỏ level và tự sinh ONLINE; \`P2-Q14-1\` tự sinh OFFLINE khi câu không nêu mode. Các ví dụ đầy đủ có input/gold/actual theo ID trong ba JSON. [Phân tích phủ định](P3_NEGATION_ANALYSIS.md) chứng minh response P2 của tutor 920033 khẳng định sai thế mạnh hình học không gian từ câu phủ định; Qdrant retrieval, specialty score, rank boost và matchingReasons được phân biệt. Không dùng 700 nhãn A/B đang trống.

## G. Regression và giới hạn

\`NaturalLanguageRequirementAnalyzerTest\` **27/27 PASS**, \`TutorMatchingServiceTest\` **42/42 PASS** sau khi giới hạn heap JVM. Lần Maven đầu crash vì thiếu native memory trước khi hoàn tất TutorMatchingServiceTest; đó là lỗi môi trường test harness, không phải assertion sản phẩm. Gold invariants 100/100 PASS. Runtime Analyze/Ground API thật có response HTTP 200 như trên; HTTP 200 không đồng nghĩa đúng nội dung. Chưa instrument raw Gemini extraction, do đó accuracy riêng Gemini = **chưa đo**; Java normalization và Ground phải báo riêng. Không có probe P3 cho min-only/range/no-budget, cũng chưa kiểm thử lại Match theo 100 câu.

## H–J. File, blocker và ý nghĩa cho phản biện

KEEP: sáu file P3 và \`scripts/research/p3-extraction.mjs\`, \`p3-metrics.mjs\`, \`p3-negation-runtime.mjs\`, \`p3-report.mjs\` để tái lập. ARCHIVE: runtime evidence JSON và source/prompt hash trong P3, cùng artifact P2 lịch sử giữ nguyên. DELETE: hai log JVM crash \`hs_err_pid7276.log\` và \`replay_pid7276.log\` do lần test harness P3 sinh trong \`backend/ai-service/\`; lỗi đã ghi trong báo cáo và log có thể tái tạo. Cần xác minh gold bởi người độc lập, ghi provider model/prompt provenance, xử lý mode tự sinh và HARD lịch sai, phân giải catalog cùng tên, và regression phủ định trước khi đưa P3 vào đánh giá P4. [Readiness](P3_READINESS_FOR_P4.md) nêu gate cụ thể. Bằng chứng P3 trả lời phản biện về khả năng trích xuất có số mẫu và sai số rõ ràng; **không** chứng minh ranking ưu việt hay độ chính xác riêng của Gemini thô.
`;
writeFileSync(path('P3_GEMINI_EXTRACTION_REPORT.md'), report);
const readiness = `# P3 – Điều kiện vào P4

Ngày 2026-12-05. Trạng thái **PARTIAL / NOT READY FOR CLAIMS OF EXTRACTION ACCURACY OR RANKING QUALITY**.

| Gate | Kết quả | Điều kiện tiếp theo |
| --- | --- | --- |
| Gold 100 query độc lập output | PASS cho bản nháp quy tắc; chưa human verified | Người đánh giá độc lập duyệt hoặc adjudicate gold; giữ version mới, không sửa âm thầm gold P3. |
| Runtime Analyze→Ground | ${success.length}/${gold.queries.length} Analyze và ${groundSuccess.length}/${gold.queries.length} Ground HTTP 200 | Bổ sung các query chưa chạy nếu còn; kiểm lại lỗi field-level, không đồng nhất HTTP 200 với accuracy. |
| Gemini raw vs Java normalization | BLOCKED | Instrument raw structured extraction và model response metadata ở harness an toàn, lưu riêng trước normalization; version prompt/source. |
| Mode & lịch | FAIL trên mẫu | Tránh tự sinh ONLINE/OFFLINE khi text thiếu; kiểm HARD “chỉ học được” và regression. Người học xác nhận mode trong Review. |
| Catalog grounding | PARTIAL | Giải quyết các tên môn trùng catalog bằng context/clarification; không tự chọn ID sai. |
| Phủ định chuyên môn | FAIL | Regression 5 dạng phủ định/đối chứng dương; sửa explanation có kiểm chứng, đo riêng ảnh hưởng scoring/semantic. |
| Budget và dạng câu | PASS trên max-only/target-only đã chạy; chưa đủ bao phủ | Giữ P0 budget semantics, thêm mẫu độc lập min-only/range/no-budget trước khẳng định tổng quát. |
| Relevance ranking | BLOCKED | Hai annotation A/B và adjudication cần provenance người duyệt; khóa split, candidate/Qdrant/model; không dùng nhãn AI như nhãn người độc lập. |

P3 dùng cả query TEST để mô tả extraction; vì vậy khi chọn prompt/heuristic cho P4 phải bảo vệ TEST bằng dataset hoặc split mới, ghi version quyết định và không tune trực tiếp trên những lỗi TEST đã quan sát. P4/P5 lịch sử giữ nguyên.
`;
writeFileSync(path('P3_READINESS_FOR_P4.md'), readiness);
console.log(`Report: ${attempts.length}/100 attempts, ${metric.fullRequirementCorrect.count}/${metric.denominatorQueries} full correct`);
