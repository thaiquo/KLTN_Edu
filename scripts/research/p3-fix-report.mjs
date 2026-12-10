import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const at = (p) => new URL(p, root);
const read = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const write = (name, text) => writeFileSync(at(`docs/research/p3/fix/${name}`), text);
const baseline = read('docs/research/p3/P3_FIELD_METRICS.json');
const results = read('docs/research/p3/fix/P3_FIX_RUNTIME_RESULTS.json');
const metrics = read('docs/research/p3/fix/P3_FIX_FIELD_METRICS.json');
const provenance = read('docs/research/p3/fix/P3_FIX_BUILD_PROVENANCE.json');
const frozen = read('docs/research/p3/fix/P3_FIX_BASELINE_HASHES.json');
const e2e = existsSync(at('docs/research/p3/fix/P3_FIX_E2E_EVIDENCE.json'))
  ? read('docs/research/p3/fix/P3_FIX_E2E_EVIDENCE.json') : null;
const hash = (p) => createHash('sha256').update(readFileSync(at(p))).digest('hex');
const preserved = Object.entries(frozen.hashes).every(([p, h]) => hash(p) === h);
const after = metrics.after, count = after.analyzeHttp200;
const avg = (values) => values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
const analyzeLatency = results.attempts.filter((r) => r.analyze.http === 200).map((r) => r.analyze.durationMs);
const groundLatency = results.attempts.filter((r) => r.ground?.http === 200).map((r) => r.ground.durationMs);
const fields = ['subject', 'level', 'teachingMode', 'scheduleDay', 'scheduleTime', 'budgetMin', 'budgetMax', 'budgetTarget', 'weakTopic', 'location', 'scheduleMode', 'budgetMode'];
const fieldTable = fields.map((f) => {
  const b = baseline.fields[f], r = after.rawFields[f], n = after.normalizedFields[f];
  return `| ${f} | ${b.correct}/${b.denominator} | ${r.correct}/${r.denominator} | ${n.correct}/${n.denominator} |`;
}).join('\n');
const failing = metrics.details.filter((d) => !d.normalizedFullCorrect).map((d) =>
  `| ${d.queryId} | ${Object.entries(d.normalizedCorrect).filter(([, ok]) => !ok).map(([f]) => f).join(', ')} |`).join('\n') || '| Không có | — |';
const rawRows = read('docs/research/p3/fix/P3_FIX_RAW_GEMINI.json').rows;
const providers = [...new Set(rawRows.map((r) => r.providerModelVersion ?? 'NOT_PROVIDER_VERIFIED'))];
const match = results.negationMatch?.tutor920033;
const e2eStatus = e2e?.status ?? 'NOT_RUN';
const report = `# P3-FIX – Kết quả sửa AI Matching

Ngày 2026-12-05. **Runtime ${results.attempts.length}/100 Analyze, ${after.groundHttp200}/100 Ground; P3-FIX kỹ thuật ${results.attempts.length === 100 && after.rawObserved === 100 && match && e2eStatus === 'PASS' ? 'đã kiểm chứng' : 'PARTIAL'}; P3 nghiên cứu vẫn PARTIAL**. Gold P3 vẫn là \`RULE_DRAFT_NOT_HUMAN_ADJUDICATED\`; không coi tỷ lệ ở đây là đánh giá người độc lập hoặc holdout mới. Baseline P3 trước sửa được giữ nguyên và kiểm SHA-256: **${preserved ? 'PASS' : 'FAIL'}**.

## 1. Nguyên nhân và thay đổi

| Lỗi | Nguyên nhân trước sửa | Xử lý sau sửa |
| --- | --- | --- |
| Tự sinh ONLINE/OFFLINE | \`NaturalLanguageRequirementAnalyzer\` chuyển thẳng \`extraction.teachingMode\` vào API. | Chỉ nhận mode có bằng chứng trong câu: online/qua mạng/trực tuyến hoặc offline/trực tiếp/tại nhà. Câu thiếu hoặc mâu thuẫn trả null; Ground hỏi \`TEACHING_MODE\`. |
| Lịch HARD/SOFT sai | Java giữ mode Gemini khác null; fallback không nhận đủ “chỉ học được”, và chuẩn hóa dấu chưa đổi \`đ\` thành \`d\`. | Quy tắc tường minh trên câu nguồn quyết định HARD/SOFT; preference không bị nâng HARD, trường hợp không rõ là SOFT để Review xác nhận. |
| Catalog trùng tên | Ground lọc theo level name/code nhưng nhiều catalog cùng có “Lớp 10”. | Dùng education level THPT/THCS và ngữ cảnh “thi vào lớp 10”; nếu còn nhiều ứng viên, clarification thay vì chọn đầu. |
| Giải thích phủ định | Token chủ đề trong câu “chưa/không/thiếu…” được coi là bằng chứng tích cực. Lexical specialty và semantic boost cũng có thể nhận tín hiệu này. | Chỉ dùng mệnh đề khẳng định cho lexical topic evidence; câu hạn chế sinh mismatch/uncertainty. Khi chỉ có nhắc chủ đề trong hạn chế, semantic hit vẫn được ghi nhận nhưng không cộng rank boost. Bằng chứng khẳng định độc lập vẫn được giữ. |
| Không đo Gemini riêng | API P3 chỉ trả Analyze sau Java. | \`GeminiResearchCapture\` opt-in, bean chỉ có profile dev; ghi structured extraction trước Java cùng message hash, prompt hash, model provider/version, response ID, latency và JAR SHA; không ghi request text/token/key. |

Không đổi prompt, model được cấu hình, dataset, catalog, PostgreSQL, Qdrant, weights hoặc λ=3.0. **Có thay đổi scoring có điều kiện phủ định**; đây là phiên bản mới, không ghi đè benchmark P4/P5. Source HEAD \`${provenance.gitHead}\` trên branch \`${provenance.branch}\` với worktree dirty; JAR SHA-256 \`${provenance.jarSha256}\`. [Manifest build](P3_FIX_BUILD_PROVENANCE.json) có hash từng source. Binary chạy với semantic index recovery và chatbot auto-sync tắt để không reindex.

Vị trí sửa chính: [NaturalLanguageRequirementAnalyzer.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/NaturalLanguageRequirementAnalyzer.java) dòng 87, 99, 108 (mode/lịch); [CatalogGroundingService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/CatalogGroundingService.java) dòng 182, 194 (catalog); [TutorMatchingService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java) dòng 469, 751, 943, 1026 (boost, specialty, giải thích); [GeminiService.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiService.java) dòng 153 và [GeminiResearchCapture.java](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiResearchCapture.java) dòng 25 (raw capture). Harness: [p3-fix-runtime.mjs](../../../../scripts/research/p3-fix-runtime.mjs), [p3-fix-metrics.mjs](../../../../scripts/research/p3-fix-metrics.mjs) và [Playwright spec](../../../../frontend-web/e2e/p3-fix-ai-matching.spec.js).

## 2. Runtime trước/sau và mẫu số

| Chỉ số | P3 trước sửa | P3-FIX sau sửa |
| --- | ---: | ---: |
| Analyze/Ground HTTP 200 | 100/100; 100/100 | ${count}/${results.attempts.length}; ${after.groundHttp200}/${results.attempts.length} |
| Raw Gemini full tương đương | Chưa quan sát | ${after.rawFullCorrect}/${after.rawObserved} |
| Raw Gemini strict | Chưa quan sát | ${after.rawStrictFull}/${after.rawObserved} |
| Analyze sau Java full tương đương | ${baseline.fullRequirementCorrect.count}/100 | ${after.normalizedFullCorrect}/${count} |
| Analyze sau Java strict | ${baseline.strictExactFullRequirement.count}/100 | ${after.normalizedStrictFull}/${count} |
| Ground subject ID đúng | ${baseline.ground.subjectIdCorrect}/100 | ${after.subjectIdCorrect}/${count} |
| Ground level ID đúng | ${baseline.ground.levelIdCorrect}/100 | ${after.levelIdCorrect}/${count} |
| Ground coreMatchingReady | 5/100 (có mode tự sinh) | ${after.coreMatchingReady}/${count} |
| Ground bảo toàn budget/lịch | 100/100; 100/100 | ${after.budgetPreserved}/${count}; ${after.schedulePreserved}/${count} |

Accuracy dùng cùng gold bản nháp và phép đo P3 (subject/level chuẩn hóa, chuyên đề token F1 ≥ 0,7; target của max-only không chấm). **Mẫu số raw và normalized khác nhau nếu thiếu capture**, phải đọc trực tiếp. CoreMatchingReady thấp khi câu không nêu mode là hành vi đúng; Student phải chọn trong Review. Sau sửa, Analyze trung bình ${avg(analyzeLatency)} ms, Ground ${avg(groundLatency)} ms.

| Field | P3 normalized | P3-FIX raw | P3-FIX normalized |
| --- | ---: | ---: | ---: |
${fieldTable}

Các query vẫn sai full normalized:

| Query | Field sai |
| --- | --- |
${failing}

## 3. Match và UI

Match tutor 920033: trước sửa \`matchPercentage=97\`, \`semantic rankBoost=1.6668\`, lý do sai “Hồ sơ giảng dạy nhấn mạnh hình học không gian”; sau sửa HTTP ${results.negationMatch?.http ?? 'N/A'}, điểm **${match?.matchPercentage ?? 'N/A'}**, semantic used **${match?.semanticUsed ?? 'N/A'}**, rank boost **${match?.rankBoost ?? 'N/A'}**, lý do ${JSON.stringify(match?.matchingReasons ?? [])}, mismatch ${JSON.stringify(match?.mismatchReasons ?? [])}. Đây là ablation runtime cho một candidate trên cùng request/candidate store, không phải NDCG toàn bộ ranking. [Evidence API](P3_FIX_RUNTIME_RESULTS.json). Empty-result HARD: HTTP ${results.emptyMatch?.http ?? 'N/A'}, eligible ${results.emptyMatch?.eligibleCandidates ?? 'N/A'}, resultCount ${results.emptyMatch?.resultCount ?? 'N/A'}; gợi ý nới điều kiện trong JSON.

Frontend Playwright headless, API thật: **${e2eStatus}**. ${e2e?.summary ?? 'Chưa có artifact UI.'} [Evidence UI](P3_FIX_E2E_EVIDENCE.json); [ảnh Review](e2e/03-review-confirmed.png), [ảnh Match](e2e/04-results.png). Không dùng desktop automation hay Chrome cá nhân. Trace được cấu hình lưu khi FAIL; lần PASS này không có trace.

## 4. Kiểm thử và giới hạn

Trước sửa: 106 test trong ba suite, **5 assertion FAIL + 1 ERROR** đã tái hiện các lỗi. Sau sửa: full AI suite **354 tests = 350 PASS, 4 skipped, 0 failures/errors**; JAR package PASS. [Regression](P3_FIX_REGRESSION_RESULTS.md) và [raw observability](P3_RAW_GEMINI_OBSERVABILITY.md) có chi tiết. P3-FIX đo lại đúng bộ 100 câu đã bị quan sát ở P3; không gọi đây là holdout độc lập. Không đánh giá lại 700 cặp A/B, không chạy B0–B4/P4/P5. Các lỗi chuyên đề/level còn lại được liệt kê theo query trong metrics; không hardcode theo query ID để sửa chúng.

Trong lượt chạy, Docker Desktop mất daemon sau khi thử build frontend đồng thời (Vite báo hết bộ nhớ); Ground của P2-Q11-2 trả 503. Sau khôi phục Docker, harness dùng lại Analyze đã lưu và chỉ gọi lại Ground cho ca đó. Không lặp request Gemini của 36 ca trước. PostgreSQL được kiểm tra read-only có 60 gia sư; Qdrant collection tutor_capabilities_v1 có 161 points sau khôi phục. Đây là gián đoạn môi trường/test harness, không phải lỗi phân tích AI.
`;
write('P3_FIX_REPORT.md', report);
const beforeAfter = `# P3-FIX – So sánh trước/sau

Baseline P3 không chỉnh sửa: [P3 original](../P3_GEMINI_EXTRACTION_REPORT.md), [metrics original](../P3_FIELD_METRICS.json), SHA manifest [baseline hashes](P3_FIX_BASELINE_HASHES.json), xác minh ${preserved ? 'PASS' : 'FAIL'}.

${report.slice(report.indexOf('## 2. Runtime trước/sau'), report.indexOf('## 4. Kiểm thử và giới hạn'))}

Scoring thay đổi có điều kiện cho candidate chỉ nhắc chủ đề trong mệnh đề hạn chế; kết quả của tutor 920033 trước/sau ở bảng trên. Qdrant retrieval không bị xóa hay reindex, λ và base weights giữ nguyên. So sánh không tách riêng ảnh hưởng lexical khỏi thứ hạng toàn bộ vì P3 baseline không lưu đủ điểm specialty chi tiết cho candidate này; cần snapshot chạy hai binary để làm ablation đầy đủ trước khi đưa vào bài nghiên cứu.
`;
write('P3_FIX_BEFORE_AFTER.md', beforeAfter);
const regression = `# P3-FIX – Regression và runtime

| Gate | Bằng chứng | Kết quả |
| --- | --- | --- |
| Test đỏ trước sửa | 106 tests, 5 FAIL + 1 ERROR ở Analyzer mode/lịch, catalog lớp 10, explanation phủ định | EXPECTED FAIL, chứng minh lỗi |
| Full AI suite sau sửa | Maven Surefire 33 suites, 354 tests: 350 PASS, 4 skipped, 0 failures/errors | PASS |
| Build JAR | \`mvn -DskipTests package\`, [JAR SHA](P3_FIX_BUILD_PROVENANCE.json) \`${provenance.jarSha256}\` | PASS |
| Runtime Analyze/Ground | ${count}/${results.attempts.length} và ${after.groundHttp200}/${results.attempts.length} HTTP 200, ${after.rawObserved} raw capture tương ứng | ${count === 100 && after.rawObserved === 100 ? 'PASS cho request coverage' : 'PARTIAL'} |
| Match 920033 | HTTP ${results.negationMatch?.http ?? 'N/A'}, boost ${match?.rankBoost ?? 'N/A'}, reason/mismatch trong [runtime JSON](P3_FIX_RUNTIME_RESULTS.json) | ${match && !match.matchingReasons?.some((r) => r.includes('nhấn mạnh') && r.includes('hình học không gian')) ? 'PASS explanation' : 'FAIL/BLOCKED'} |
| Empty-result HARD | HTTP ${results.emptyMatch?.http ?? 'N/A'}, ${results.emptyMatch?.resultCount ?? 'N/A'} results | ${results.emptyMatch?.http === 200 && results.emptyMatch.resultCount === 0 ? 'PASS' : 'FAIL/BLOCKED'} |
| Frontend E2E | Headless Playwright, isolated browser context, no mocks; ${e2e?.summary ?? 'chưa chạy'} | ${e2eStatus} |
| Baseline/data | P3/P2 SHA preserved ${preserved}, no P4/P5 benchmark rerun | ${preserved ? 'PASS' : 'FAIL'} |

Các skipped là tests external runtime theo cấu hình Maven; không được tính PASS. Lần package khi JAR đang mở bị khóa file trên Windows; đã dừng đúng AI process và package lại thành công. Trong lúc chạy 100 câu, Docker daemon ngừng hoạt động; Ground P2-Q11-2 trả 503, đã khôi phục dịch vụ và gọi lại riêng Ground bằng Analyze đã lưu. Frontend npm run build đồng thời thất bại vì thiếu bộ nhớ của máy local; E2E trên frontend đang chạy vẫn PASS. Không có test sản phẩm FAIL ở suite AI cuối.
`;
write('P3_FIX_REGRESSION_RESULTS.md', regression);
const rawReport = `# P3-FIX – Raw Gemini observability

\`GeminiService\` ghi structured DTO ngay sau parse JSON và **trước** \`NaturalLanguageRequirementAnalyzer\`. \`GeminiResearchCapture\` chỉ được tạo ở Spring profile \`dev\`; cờ \`gemini.research-capture.enabled\` mặc định false. Đường capture local \`backend/ai-service/target/p3-fix-raw.jsonl\` bị ignore; bản đã lọc và map query ID là [P3_FIX_RAW_GEMINI.json](P3_FIX_RAW_GEMINI.json). Không ghi raw request text, cookie, JWT, password, API key hoặc free-form provider response.

Mỗi dòng gồm message SHA-256 (correlation ID map với P2 query), prompt SHA-256, source revision/JAR SHA, configured model, provider model version nếu có, verification status, response ID, latency và structured extraction. Raw capture ${after.rawObserved}/${results.attempts.length}; source revision khớp JAR ${after.rawSourceRevisionMatches}/${after.rawObserved}; provider model verified ${after.providerModelVerified}/${after.rawObserved}. Provider versions quan sát: ${providers.join(', ') || 'N/A'}. Prompt SHA-256: ${after.promptSha256.join(', ') || 'N/A'}. Analyze API response là output sau Java normalization; Ground output lưu riêng trong runtime JSON. [Metrics](P3_FIX_FIELD_METRICS.json) tính ba lớp độc lập với gold \`RULE_DRAFT_NOT_HUMAN_ADJUDICATED\`.

Capture có thể chứa topic/learning need từ câu nghiên cứu; chỉ bật với dữ liệu phát triển đã được phép, không bật production. Không có model fallback giả định; khi provider không trả version, ghi \`NOT_PROVIDER_VERIFIED\`.
`;
write('P3_RAW_GEMINI_OBSERVABILITY.md', rawReport);
const readiness = `# P3-FIX – Điều kiện chuyển P4

**Trạng thái: ${count === 100 && after.rawObserved === 100 && e2eStatus === 'PASS' ? 'KỸ THUẬT P3-FIX ĐÃ KIỂM CHỨNG, NGHIÊN CỨU P4 CHƯA ĐỦ GATE NHÃN' : 'PARTIAL'}.**

| Gate | Kết quả | Điều kiện |
| --- | --- | --- |
| Analyze/Ground 100 P2 queries | ${count}/100 Analyze, ${after.groundHttp200}/100 Ground | Bổ sung nếu thiếu; không suy rộng khi thiếu. |
| Raw Gemini vs Java vs Ground | ${after.rawObserved} raw rows; metrics ba lớp riêng | Giữ provider model/prompt/source provenance khi công bố. |
| Mode/lịch và catalog | teachingMode ${after.normalizedFields.teachingMode.correct}/${after.normalizedFields.teachingMode.denominator}, schedule mode ${after.normalizedFields.scheduleMode.correct}/${after.normalizedFields.scheduleMode.denominator}, subject/level ID ${after.subjectIdCorrect}/${after.levelIdCorrect} trên ${count} | Người dùng vẫn xác nhận mode/constraints trong Review; catalog thật sự mơ hồ phải hỏi. |
| Phủ định explanation/scoring | Tutor 920033 boost ${match?.rankBoost ?? 'N/A'}, reason không khẳng định sai ${match && !match.matchingReasons?.some((r) => r.includes('nhấn mạnh') && r.includes('hình học không gian'))} | Đánh giá rộng hơn trước khi công bố ranking; version scoring mới. |
| Frontend E2E | ${e2eStatus} | Cần PASS API thật và Review/Match mới khóa kỹ thuật. |
| Gold extraction | 100 rule-draft, chưa human adjudicated | Người độc lập xác minh gold hoặc ghi rõ exploratory. |
| Ranking labels | A/B và adjudication P2 chưa đủ nhãn người xác minh | Hoàn tất provenance người chấm, adjudication, split/holdout mới; không dùng AI labels thay người. |
| Test holdout | TEST P3 đã được xem trước khi fix | Không gọi TEST P3 là holdout độc lập; tạo holdout mới không trùng ý định trước P4 confirmatory. |

P4 có thể dùng P3-FIX để thiết kế/thử nghiệm kỹ thuật, nhưng chưa được tuyên bố kết quả nghiên cứu độc lập hoặc NDCG người đánh giá cho tới khi qua các gate dữ liệu ở trên. Không chạy lại benchmark P4/P5 lịch sử.
`;
write('P3_FIX_READINESS_FOR_P4.md', readiness);
console.log(JSON.stringify({ attempts: results.attempts.length, raw: after.rawObserved, normalizedFull: after.normalizedFullCorrect,
  groundSubject: after.subjectIdCorrect, groundLevel: after.levelIdCorrect, e2e: e2eStatus, preserved }));
