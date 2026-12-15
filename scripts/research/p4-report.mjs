import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = (name) => new URL(`docs/research/p4/${name}`, root);
const read = (name) => JSON.parse(readFileSync(at(name), 'utf8'));
const write = (name, value) => writeFileSync(at(name), value);
const audit = read('P4_ANNOTATION_AUDIT.json');
const benchmark = read('P4_BENCHMARK_RESULTS.json');
const ablation = read('P4_ABLATION_RESULTS.json');
const sensitivity = read('P4_SENSITIVITY_RESULTS.json');
const stats = read('P4_STATISTICAL_TESTS.json');
const manifest = read('P4_REPRODUCIBILITY_MANIFEST.json');
const n4 = (value) => value == null ? 'N/A' : Number(value).toFixed(4);
const methods = ['B0','B1','B2','B3','B4','BM25','RRF'];
const metricRows = methods.map((method) => {
  const a = benchmark.exploratoryMetricsByReviewedFile.a.ALL[method];
  const b = benchmark.exploratoryMetricsByReviewedFile.b.ALL[method];
  return `| ${method} | ${n4(a.ndcg5)} | ${n4(b.ndcg5)} | ${n4(a.recall5)} | ${n4(b.recall5)} | ${a.ndcgDenominator}/${benchmark.queryCount} |`;
}).join('\n');
const familyStat = (side, split, baseline) => stats.comparisons[side][split][`B4_vs_${baseline}_ndcg5`].familyClustered;
const statRows = ['B0','B2','B3','BM25','RRF'].map((baseline) => {
  const a = familyStat('a','ALL',baseline), b = familyStat('b','ALL',baseline);
  return `| B4–${baseline} | ${n4(a.meanDifference)} [${n4(a.ci95[0])}, ${n4(a.ci95[1])}], pHolm ${n4(a.holmAdjustedP)} | ${n4(b.meanDifference)} [${n4(b.ci95[0])}, ${n4(b.ci95[1])}], pHolm ${n4(b.holmAdjustedP)} |`;
}).join('\n');
const ablationRows = Object.entries(ablation.variants).map(([name, result]) =>
  `| ${name} | ${result.status ?? `${result.top1Changed}/100`} | ${result.rankOrderChanged ?? 'N/A'} |`).join('\n');
const status = audit.status;
write('P4_ANNOTATION_AGREEMENT_REPORT.md', `# P4 – Kiểm tra annotation A/B

**${status}.** Hai file reviewed có BOM UTF-8, mỗi file 700 cặp duy nhất, đúng tập candidate snapshot 100 query × 7 tutor. Tất cả nhãn thuộc {0,1,2}; 700/700 evidenceNote mỗi file không trống; cột bằng chứng và snapshot hash khớp mẫu đã đóng băng. HARD-violating pairs đều có nhãn 0. Ba cặp được xem thủ công ở P2-Q01-1, P2-Q05-1 và P2-Q10-3 có ghi chú tương ứng bằng chứng snapshot; chưa kiểm chứng ngữ nghĩa toàn bộ 1.400 ghi chú.

| File | 0 | 1 | 2 |
| --- | ---: | ---: | ---: |
| A | ${audit.reviewedFiles.a.labelDistribution['0']} | ${audit.reviewedFiles.a.labelDistribution['1']} | ${audit.reviewedFiles.a.labelDistribution['2']} |
| B | ${audit.reviewedFiles.b.labelDistribution['0']} | ${audit.reviewedFiles.b.labelDistribution['1']} | ${audit.reviewedFiles.b.labelDistribution['2']} |

Agreement ${audit.agreementPairs}/700 = ${n4(audit.agreementPercent)}%; Cohen κ=${n4(audit.cohenKappaDescriptive)}, quadratic weighted κ=${n4(audit.quadraticWeightedKappaDescriptive)}. Đây là **mô tả sự giống nhau của hai file**, chưa phải xác nhận hai người chấm độc lập. [Ma trận 3×3 và agreement theo family/split](P4_ANNOTATION_AUDIT.json).

Nguồn provenance người dùng nêu: Nguyễn Tấn Thịnh (A) và Huỳnh Ngọc Quốc Thái (B) có thể dùng công cụ AI và đã xem/chấp nhận bản chấm. Trong gói file hiện tại không có handoff log có ký nhận, thời điểm, rubric version, hoặc bằng chứng quá trình chấm độc lập. Vì vậy trạng thái là USER_REPORTED_AI_ASSISTED_HUMAN_REVIEW, **HUMAN_INDEPENDENT_ANNOTATION chưa xác minh**.

Adjudication.csv có 700 cặp nhưng cả 700 finalLabel, rationale và adjudicator đều trống. 667 cặp A/B đồng thuận có thể giữ nguyên sau khi gate được phê chuẩn; 33 bất đồng chưa có quyết định hợp lệ nằm trong [danh sách cần phân xử](P4_DISAGREEMENTS_NEED_ADJUDICATION.csv). Không tạo P4_FINAL_RELEVANCE_LABELS.csv và không tự điền nhãn.
`);
write('P4_EVALUATION_REPORT.md', `# P4 – Đánh giá thuật toán sau P3-FIX

**Benchmark kỹ thuật hoàn tất; human-relevance gate ${status}.** Đây là phân tích exploratory trên hai file reviewed AI-assisted được báo cáo là đã xem/duyệt, không phải kết luận bằng nhãn độc lập đã phân xử. TEST 25 query đã bị quan sát ở P3/P3-FIX, không phải holdout mù.

## Tài liệu và công cụ tái sử dụng

- [P1 experiment protocol](../p1/experiment-data-protocol.md): snapshot bất biến, family split, denominator và chống leakage.
- [Audit công thức](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-03), [thiết kế dữ liệu/ablation](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-04), [paper blueprint](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-06): mục tiêu và metric. Audit là lịch sử; source/runtime P3-FIX quyết định công thức hiện hành.
- Script lịch sử docs/research/archive/ai-service-scripts/p4/p4-evaluation.mjs định nghĩa B0 Search V2, B1 structured bỏ specialty, B2 structured có lexical specialty, B3 semantic-only, B4 full hybrid. Dùng lại đúng tên này. Blueprint cũ mô tả B3 là lexical specialty và B1 là subject/level only: **mâu thuẫn với script lịch sử**, nên không dùng định nghĩa blueprint để gán nhãn kết quả mới.
- docs/research/archive/ai-service-scripts/p4/p4-metrics.mjs cung cấp NDCG, Recall, Precision, MRR; 14 test metric/evaluator/snapshot lịch sử và 4 test harness mới PASS. Trong thư mục ưu tiên không có DOCX nghiên cứu P4; DOCX hợp đồng ở docs/contract không liên quan nên không đọc.

## Dataset và phiên bản

100 query, 20 family (75 TUNING/25 TEST), 700 cặp và đúng 7 cặp/query. HARD loại ${benchmark.summary.hardExcludedPairs} cặp; 27 kết quả API ngoài snapshot được loại khỏi mọi ranking. B4 offline khớp thứ tự Match API 100/100. Match API 100/100 HTTP 200; semantic 20/20 family HTTP 200; Search V2 20/20 HTTP 200. Runtime dùng JAR SHA ${manifest.aiJarSha256}, model embedding ${manifest.model.embedding}, lambda 3.0. [Manifest](P4_REPRODUCIBILITY_MANIFEST.json) xác nhận Qdrant 161 point với digest bất biến và Account Search V2 60 gia sư.

BM25 mới: index bio + capability description + subject/level của đúng 7 snapshot candidates, dùng Intl.Segmenter('vi') cho query/document, k1=1.2, b=0.75. RRF mới: hợp nhất ranking thực B1 + BM25 + B3 với k=60. Cả hai là P4 snapshot v1, không thay thuật toán sản phẩm. B3 giữ đặc tính historical retrieval-only; nếu thiếu hit sẽ có coverage thấp. Mỗi phương pháp dùng cùng HARD eligibility và không thêm tutor ngoài snapshot. [Chi tiết từng query](P4_BENCHMARK_RESULTS.json).

## Metric exploratory theo từng file reviewed

NDCG@5 dùng gain 2^label−1; Recall/Precision/MRR dùng relevant ≥1. NDCG/Recall của query không có relevant là null và loại khỏi macro, Precision@5 dùng mẫu số cố định 5, MRR=0 nếu không có relevant. 78/100 query có relevant; nhiều query còn dưới 5 eligible nên Recall@5 và NDCG dễ bão hòa. Không gộp nhãn A/B thành final label.

| Phương pháp | NDCG@5 A | NDCG@5 B | Recall@5 A | Recall@5 B | NDCG sample |
| --- | ---: | ---: | ---: | ---: | ---: |
${metricRows}

Các giá trị A/B gần 1 là dấu hiệu hiệu ứng trần và cần kiểm tra nguy cơ label leakage, nhất là khi nguồn AI-assisted không có log chứng minh mù với ranking. Không suy ra B4 vượt trội. Runtime P2-Q01-1: đối chứng dương P2-01 nhận 98%, boost 3 và lý do chuyên đề có bằng chứng; tutor P2-02 với mô tả hạn chế về hình học nhận 87%, boost 1.6668 và chỉ có mismatch chung “chưa nêu rõ” khi weak topic là cụm ghép dài. Ca đơn chủ đề P3-FIX từng chặn boost cho cùng tutor. Đây là giới hạn sản phẩm hiện hành, không sửa production trong P4. [Response đã lọc](P4_RUNTIME_CAPTURE.json).

## Ablation, sensitivity và kiểm định

| Biến thể | Top1 khác B4 | Query đổi thứ tự |
| --- | ---: | ---: |
${ablationRows}

Semantic specialty trong source hiện gọi specialtyScore(..., null), nên biến thể chỉ bật thành phần này là NOT_IMPLEMENTED và bỏ nó khỏi Full không đổi ranking. [Ablation chi tiết](P4_ABLATION_RESULTS.json). Sensitivity offline trên **75 TUNING** với specialty ×{0.5,1,1.5} và λ∈{0,1.5,3,4.5,6}; λ=0 ở trọng số gốc đổi top1 ${sensitivity.configurations['specialty1_lambda0'].top1ChangedVsRuntime}/75, λ=6 đổi ${sensitivity.configurations['specialty1_lambda6'].top1ChangedVsRuntime}/75. Đây là độ nhạy thứ hạng, không chọn cấu hình tối ưu theo nhãn. [Toàn bộ cấu hình](P4_SENSITIVITY_RESULTS.json).

Paired bootstrap/permutation theo query và family cluster được tính riêng cho A/B với Holm cho 12 so sánh NDCG/Recall. Ví dụ family-clustered ALL trên 78 query có relevant:

| So sánh NDCG@5 | A: Δ [CI95], pHolm | B: Δ [CI95], pHolm |
| --- | --- | --- |
${statRows}

TEST chỉ có 5 family/20 query có relevant; CI/p-value nhạy với cụm tương tự. Kết quả thống kê là exploratory vì nhãn chưa phân xử và độc lập chưa chứng minh. [Các phép thử và wins/ties/losses](P4_STATISTICAL_TESTS.json).

## Runtime và giới hạn

HARD violation rate trong ranking = 0/300 eligible outputs; 22/100 query rỗng, gồm các ca budget=1. SOFT không loại ứng viên chỉ vì ngân sách/lịch, được kiểm qua HARD markers và response theo từng query. Source hiện không áp dụng semantic specialty dù tài liệu audit cũ mô tả khả năng này. P3-FIX negation guard không bao quát mọi cụm weak topic ghép. Không chỉnh weights, lambda, seed, PostgreSQL hay Qdrant; không chạy lại benchmark P4/P5 lịch sử. Frontend không đổi nên không chạy Playwright P4.
`);
write('P4_READINESS_FOR_P5.md', `# P4 – Điều kiện chuyển P5

**LABEL_GATE_BLOCKED; chỉ dùng kết quả P4 như phân tích kỹ thuật/exploratory.** [Agreement](P4_ANNOTATION_AGREEMENT_REPORT.md), [benchmark](P4_EVALUATION_REPORT.md), [manifest](P4_REPRODUCIBILITY_MANIFEST.json).

1. Người phân xử cung cấp finalLabel, tên/vai trò và rationale cho đúng 33 cặp bất đồng; đối chiếu labelA/B với hai file reviewed. Không yêu cầu chấm lại 700 cặp.
2. Lưu handoff/provenance hai người A/B và quá trình dùng AI, xác nhận mức độ độc lập và việc họ đã xem/chấp nhận nhãn; không mô tả AI-assisted output là HUMAN_INDEPENDENT nếu thiếu bằng chứng.
3. Chốt cấu hình thuật toán và hash trước đánh giá confirmatory. 25 TEST P2/P3 đã được xem; cần holdout family mới, không dùng để tuning.
4. Điều tra semantic boost còn sai với weak topic ghép và semantic specialty không hoạt động như tài liệu cũ mô tả. Bất kỳ sửa scoring nào phải tạo version/run mới, không ghi đè P4 này.
5. Giảm hiệu ứng trần: 400/700 cặp bị HARD loại, nhiều query chỉ có 2–5 eligible và NDCG@5 gần 1. Cần candidate pool/intent family mới trước tuyên bố chất lượng ranking hay ưu thế B4.

Sau khi qua các gate, tạo P4_FINAL_RELEVANCE_LABELS.csv với provenance AGREEMENT hoặc HUMAN_ADJUDICATED, rồi chạy evaluator confirmatory trên holdout mới. Cho tới đó không công bố B4 thắng baseline dựa trên các p-value exploratory này.
`);
console.log(JSON.stringify({ reports: 3, labelGate: status, methods: methods.length, manifest: manifest.status }));
