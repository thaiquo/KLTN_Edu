# P0 — Audit AI Matching và thực nghiệm bài nghiên cứu

Ngày 2026-12-05. Phạm vi: mã nguồn và artifact tại worktree hiện tại; chỉ kiểm tra đọc và chạy test offline. **VERIFIED** = có bằng chứng kiểm tra được; **PARTIAL** = có một phần; **MISSING** = không tìm thấy trong phạm vi đã kiểm; **BLOCKED** = cần phụ thuộc bên ngoài. Những số đo dưới đây từ artifact cũ được ghi rõ, không phải runtime mới.

## A. Git và giới hạn audit

- `git fetch origin` thành công. `git status --short --branch`: `community-moderation-fix...origin/community-moderation-fix [ahead 16]`, worktree sạch trước khi tạo báo cáo. HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`. `git rev-list --left-right --count origin/feature/quocthai...HEAD` = `2 0`: nhánh chuẩn có 2 commit mà HEAD này không có. Theo yêu cầu P0, không checkout/merge/reset; kết luận chỉ áp dụng cho HEAD này.
- Chỉ tạo báo cáo này. Không sửa thuật toán, nhãn, benchmark, cấu hình, DB hay tài liệu bài báo. Các ghi chú `docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-04` và `docs/research/archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-07` có nhận định “chưa có nhãn/evaluator” đã lỗi thời so với artifact P4/P5 hiện tại; không dùng chúng làm kết luận hiện trạng.

## B–C. Luồng chạy thực tế và công thức

```text
Student nhập tiếng Việt → Gemini trích xuất JSON → Java chuẩn hóa → Learning catalog/Account location grounding
→ Student xác nhận và chọn HARD/SOFT → Account Search V2 lấy ứng viên (Learning cung cấp capability/lịch/học phí)
→ lọc approved + môn/cấp + mode + HARD lịch/ngân sách → chấm điểm cấu trúc
→ nếu có ngữ cảnh: Gemini embedding → Qdrant → đối chiếu lại Account → rank boost → sắp xếp → UI
```

| Bước | Bằng chứng nguồn | Nhận định |
|---|---|---|
| Analyze/ground/match | `backend/ai-service/src/main/java/iuh/fit/ai_service/controller/RequirementAnalysisController.java:21`, `RequirementGroundingController.java:21`, `TutorMatchingController.java:21`; `service/GeminiService.java:45`, `service/NaturalLanguageRequirementAnalyzer.java:48`, `service/CatalogGroundingService.java:35` | Gemini chỉ tạo hints; Java chuẩn hóa và giải mã ID từ catalog/reference. Sai extraction có thể dẫn tới grounding sai hoặc lọc nhầm; chưa có gold extraction để đo. |
| Nguồn ứng viên | `backend/ai-service/src/main/java/iuh/fit/ai_service/client/AccountTutorSearchClient.java:33-54`; `backend/account-service/src/main/java/iuh/fit/account_service/service/PublicTutorSearchV2Service.java:80`; `backend/learning-service/src/main/java/iuh/fit/learning_service/service/PublicTutorSearchDataService.java` | Search V2 theo môn/cấp/mode, phân trang 50. Account tổng hợp hồ sơ công khai với Learning capability, lịch, học phí; không có DB ownership trùng trong AI. |
| HARD | `backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java:144-155,158-175,532-547` | Approved/verified, môn/cấp, mode luôn cứng. Lịch và ngân sách cứng khi request chọn `HARD`; `SOFT` chỉ tính điểm. Mỗi slot lịch HARD phải khớp. |
| UI | `frontend-web/src/components/matching/AiTutorMatchingModal.jsx:53-130,354-410`; `frontend-web/src/components/matching/aiTutorMatchingPayload.js`; `frontend-web/src/pages/tutor/TutorMarketplacePage.jsx:604-665` | Modal cho xem lại yêu cầu, chọn HARD/SOFT, xác nhận rồi match; card hiện điểm và reasons. Kết quả rỗng cần smoke qua trình duyệt mới xác nhận UX E2E. |
| Semantic | `backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/StudentSemanticSearchService.java:44-151`, `QdrantSemanticVectorStore.java:90-177`; `service/TutorMatchingService.java:450-529` | Qdrant chỉ lấy thứ hạng cosine, hit được xác minh theo nguồn Account và không thể đưa ứng viên không qua HARD vào kết quả. Cosine thô không cộng trực tiếp vào điểm. |
| Giải thích | `service/TutorMatchingService.java:850-980,518-524`; `dto/TutorMatchingDtos.java:112-205` | Reasons là rule/template từ score và hồ sơ, không phải Gemini rationale. Câu semantic mô tả Qdrant hợp lệ nhưng không chứng minh chuyên môn theo chủ đề; cần audit faithfulness từng reason. |

Điểm cấu trúc `S = Σ(w_i × component_i)` với component trong [0,1], trọng số base của tiêu chí đang hoạt động được chuẩn hóa về tổng 100, làm tròn trong `TutorMatchingService.java:810-849`. Base weights: môn/cấp 22, lịch 20, ngân sách 18, vị trí 14, kinh nghiệm 16, đánh giá 12, chuyên môn văn bản 34 (`:51-57`). Chuyên môn văn bản có lexical overlap, được nâng khi có semantic rank (`:745-760`); đây là một tác động semantic **ngoài** boost cuối. Boost = `λ × (1 − rankIndex/(n−1))`, n=1 thì signal=1; λ mặc định 3.0, cộng vào S rồi sắp theo hybrid score (`:450-489,1275-1282`). `matchPercentage` là điểm tương thích được làm tròn/chặn [0,100], không phải xác suất hay cosine. Chưa thấy tối ưu λ/weights theo nhãn; lý do chọn là quyết định heuristic cần kiểm chứng.

`backend/ai-service/src/main/resources/application.properties:16-25,43-44`: Gemini mặc định `gemini-3.5-flash` (có thể override), embedding `gemini-embedding-2`, 768 chiều, Qdrant `tutor_capabilities_v1`, mặc định localhost:6333, cosine, λ=3. `GeminiService.java:45-70,101-126` có prompt trích xuất và JSON/temperature 0; parsing/normalization ở `NaturalLanguageRequirementAnalyzer.java:48-61,69-257`. Fallback semantic về structured khi retrieval lỗi ở `TutorMatchingService.java:369`; semantic không áp dụng khi không có ngữ cảnh. `TutorSemanticIndexRecoveryScheduler.java:14-40` có auto-recovery mặc định và có thể gọi sync/index, nên P0 **không khởi động service** để tránh ghi Qdrant. Chưa xác minh timeout/retry end-to-end hoặc khả năng recovery runtime.

## D. Dataset, nhãn và benchmark

- `backend/ai-service/scripts/p4/dataset-v1.mjs:1-93` khai báo truy vấn phát triển tổng hợp; `p5-run-1.json` manifest ghi 70 truy vấn = 60 ranking + 10 analysis-only, 21 tutor giả danh và 60 cases. `backend/ai-service/scripts/p4/annotation-package-v2.json` có 300 cặp và snapshot `ea5060ea…`; 80 cặp vi phạm HARD. File `annotation-labels-llm-judge-v2.csv` có đúng 300 nhãn: 0=80, 1=122, 2=98. **Cả 220 cặp vượt HARD đều là 1/2; chưa có ca 0 do thiếu bằng chứng chuyên môn trong vùng này.** Ví dụ cần người rà soát, không tự đổi nhãn: P4-R021 có yêu cầu tư duy không gian, một số hồ sơ nêu luyện đề/đại số chung; nhãn tự động là 1 (`annotation-labels-llm-judge-v2.csv`, lọc `queryId=P4-R021`).
- Provenance quan sát được chỉ là `annotatorId=LLM_JUDGE_CHATGPT`, note “Đánh giá tự động, chưa có xác nhận của người chấm”. Không thấy model/version, prompt sinh nhãn hay log đánh giá trong `scripts/p4`. Không được suy ra người/công cụ cụ thể hơn từ tên ID. `annotation-labels-a-v2.csv`, `-b-v2.csv`, `-adjudicated-v2.csv` có 300 dòng mỗi file nhưng cột label/evidence trống; manifest `reproducibility-manifest-p5-v2.json` ghi `completedHumanLabelRows=0`. Hai lượt LLM không được tính là hai người chấm.
- `p4-evaluation.mjs:150-175`: B0 manual Search V2; B1 structured không specialty; B2 structured có specialty; B3 semantic thứ hạng sau eligibility; B4 hybrid. `p4-metrics.mjs:1-28`: P@K mẫu số K cố định, R@K mẫu số số nhãn ≥1, NDCG gain `2^label−1`, MRR là reciprocal rank đầu tiên nhãn ≥1; R/NDCG null nếu không có nhãn dương. `p4-evaluator.mjs:126-225` chỉ tính mean từ giá trị hữu hạn, do đó NDCG@5 có 50/60 truy vấn; 10 expected-empty không vào mẫu số này. Precision và MRR có thể tính cả 60, nhưng cách xử lý expected-empty phải được trình bày riêng trong bài.
- `candidate-snapshot.mjs:3-46` chuẩn hóa và SHA-256 snapshot; `p4-evaluation.mjs:18,58-59,123-140` kiểm tra hash Qdrant/candidate. P5 manifest ghi candidate hash `ea5060ea…`, Qdrant 107 points/768/Cosine/green ở lần chụp 2026-11-13, không phải trạng thái hôm nay. `annotation-package-v2.json:8-11` nêu hash P4 trước đó khác P5 (`previousP4SnapshotMatched=false`); không trộn nhãn P5 với ranking P4. `p5-run-1.json` và `p5-run-2.json` là hai bản chạy cũ cùng ranking/snapshot nhưng latency khác nhau. Seed bootstrap 20261112 ở `p4-metrics.mjs:70`; không có manifest đầy đủ về version thực tế của Gemini API/prompt nhãn. Tập test mở rộng cần tách theo truy vấn và thời gian/snapshot, không dùng cùng cặp để chỉnh λ rồi báo điểm test.
- Chưa tìm thấy tập gold độc lập cho Gemini (môn, cấp, mode, lịch, budget, HARD/SOFT), field accuracy/precision/recall/F1, hay confusion giữa extraction và ranking. Cần khóa gold input→structured criteria và đo riêng trước khi grounding/match; phân tích false-HARD vì loại nhầm ứng viên.

## E. Kiểm tra thực sự thực hiện trong P0

| Lệnh/kiểm tra | Kết quả và giới hạn |
|---|---|
| `node --test backend/ai-service/scripts/p4/*.test.mjs` | **14/14 PASS**, gồm hash/canonicalization, evaluator refusal khi thiếu human labels, HARD và metric. Không phải runtime E2E. |
| Trong `backend/ai-service`: `.\mvnw.cmd '-Dtest=TutorMatchingServiceTest,HybridTutorMatchingServiceTest,NaturalLanguageRequirementAnalyzerTest,CatalogGroundingServiceTest,StudentSemanticSearchServiceTest,TutorSemanticIndexRecoverySchedulerTest' test` | **115/115 PASS**, 0 lỗi/skip, `BUILD SUCCESS` (2026-12-05 09:39 +07). Scheduler test dùng mock; log `indexed=107` là dữ liệu mock của test, **không phải reindex runtime**. |
| `P4_RUN_PATH=p5-run-1.json`, `P4_LABELS_PATH=…/annotation-labels-llm-judge-v2.csv`, `P4_ANNOTATION_PACKAGE_PATH=…/annotation-package-v2.json`, `P4_LABEL_MODE=AUTOMATED_SINGLE`, chạy `node …/p4-evaluator.mjs` | **VERIFIED_AUTOMATED_LABELS**, 60 query, 10 không có nhãn dương. NDCG@5 B0=0.9161056232, B2=0.9869474496, B4=0.9875651184; B4−B2=0.0006176688; paired bootstrap CI95% [−0.01385697, 0.01428955], n=50; thắng/hòa/thua 4/42/4. Đây là tái tính offline **từ nhãn LLM**, không có suy luận ý nghĩa thống kê hay chất lượng thực tế. |
| Đọc `p5-run-1.json`/`p5-run-2.json` | Artifact cũ ghi HARD violation rate 0, 10/10 expected-empty đúng; p50/p95 hybrid lần 1 ≈1074/1470 ms, lần 2 ≈996/1182 ms. Chưa có phép thử paired latency mới hoặc tách Gemini Analyze. |
| `Invoke-WebRequest -TimeoutSec 2` tới `localhost:8085/api/ai/health`, `6333/healthz`, `8081/actuator/health`, `8082/actuator/health` | Cả bốn timeout: **BLOCKED** runtime hôm nay; không gọi API có auth, không reindex hoặc chạy migrations. |

Không tìm thấy trong file tracked `.tex`/`.bib` hoặc bản PDF bài báo SSRC. `Plan/class.pdf` không phải bài báo; PDF OpenZeppelin dưới `blockchain/lib` không liên quan. Vì vậy sửa template, hình 4–8, bảng IV, tác giả/email, văn bản công thức chỉ có thể kiểm sau khi có bản bài báo.

## F–G. Ma trận phản biện, nguyên nhân và tác động

| ID | Trạng thái | Bằng chứng đã kiểm / giới hạn suy luận | Việc cần làm, phụ thuộc và rủi ro |
|---|---|---|---|
| R01 | PARTIAL | `annotation-labels-llm-judge-v2.csv` nêu ChatGPT ID, nhưng không model/version/prompt; `GeminiService.java:45-70` là prompt **extraction**, không phải nhãn. | Lưu provenance/prompt gán nhãn từ người tạo; thiếu log cũ thì không tái dựng tùy tiện. Rủi ro không tái lập. |
| R02 | MISSING | Ba CSV A/B/adjudicated v2 trống; manifest `completedHumanLabelRows=0`. | Hai người chấm độc lập và adjudication; tính weighted κ qua evaluator. Phụ thuộc human annotators. |
| R03 | MISSING | 80 nhãn 0 đều HARD; 220 vượt HARD đều 1/2 (kiểm CSV). | Mở rộng mẫu negative hợp lệ và rà soát mù; không sửa nhãn cũ tự động. Rủi ro ceiling effect. |
| R04 | PARTIAL | λ=3 ở `application.properties:44`, weights ở `TutorMatchingService.java:51-57`; chưa có lý do thực nghiệm. | Tài liệu hóa heuristic rồi chọn bằng tập tuning. Rủi ro overfit. |
| R05 | MISSING | Runner/evaluator chỉ một λ; không có grid λ/weights. | Thêm sweep offline trên snapshot khóa, test giữ riêng. |
| R06 | MISSING | Có unit tests `NaturalLanguageRequirementAnalyzerTest.java`, chưa có gold/F1. | Gold extraction độc lập, confusion theo trường và false-HARD. Cần annotators. |
| R07 | PARTIAL | `p4-evaluator.mjs:164-190` có paired bootstrap; offline CI B4−B2 bao gồm 0; chưa thấy paired hypothesis test/p-value hợp lệ. | Báo CI, effect và test theo query; không tuyên bố thắng. |
| R08 | MISSING | `StudentSemanticSearchService.java` trả cosine rank; `TutorMatchingService.java:450-489` chỉ rank boost; không thấy BM25/RRF/cosine fusion experiment. | Thêm baseline trên cùng candidate snapshot và HARD gate. Rủi ro so sánh khác tập. |
| R09 | PARTIAL | `p5-run-1.json`/`p5-run-2.json` có latency artifact, chưa có phân phối E2E Analyze→Ground→Match hay paired tradeoff chất lượng. | Đo component/p50/p95/cost và paired quality trên cùng truy vấn. Cần runtime. |
| R10 | BLOCKED | Source model/config có ở `application.properties:16-25`; bản bài báo và bibliography không nằm trong repo. | Cần bản bài báo để sửa related work/citation; kiểm nguồn primary. |
| R11 | BLOCKED | Không có bản bài báo/UI figures được xác định trong repo. | Cần manuscript để rút chi tiết và ảnh; rủi ro sửa nhầm bản. |
| R12 | BLOCKED | Không thấy `.tex`/`.bib` SSRC tracked. | Cần template và thông tin tác giả/email xác nhận. |
| R13 | BLOCKED | Không có hình 4–8/bảng IV/công thức bài báo trong repo. | Cần manuscript và asset gốc; kiểm số liệu với artifact trước sửa. |

Nguyên nhân chính: pipeline đánh giá chức năng được làm trước khi có human relevance truth; nhãn ChatGPT thiên về điều kiện HARD và thiếu negative khó; λ/weights là heuristic cố định; chưa có gold Gemini; artifact bài báo nằm ngoài repository. Đây là giải thích dựa trên cấu trúc nguồn, **không** phải xác nhận ý định của tác giả.

## H. Lộ trình P1–P7 đề xuất

| Giai đoạn | File/module trọng tâm; tiên quyết | PASS và rủi ro |
|---|---|---|
| P1 — khóa bằng chứng | `scripts/p4/annotation-package-v2.json`, manifests, `p5-run-*.json` | Ghi hash/commit/snapshot/provenance rõ; không ghi đè bản cũ. Rủi ro hash P4/P5 khác. |
| P2 — nhãn người | guide/CSV v2, `p5-annotation-validate.mjs`, `p4-evaluator.mjs` | 300×2 nhãn độc lập, adjudication 300, κ và negative hợp lệ; không lộ thứ hạng. Rủi ro bất đồng/chi phí nhân lực. |
| P3 — Gemini extraction | `NaturalLanguageRequirementAnalyzer.java`, `CatalogGroundingService.java`, bộ gold mới trong `scripts/p4` | Per-field P/R/F1 và false-HARD có truy vết; gold tách ranking. Rủi ro nhầm định nghĩa HARD. |
| P4 — λ/weights và baselines | `TutorMatchingService.java` chỉ khi chốt thay đổi runtime; thí nghiệm trước ở `scripts/p4` | Sweep λ/weights, cosine, BM25, RRF trên cùng snapshot; chọn tuning, báo test đóng băng. Rủi ro rò rỉ test/đổi candidate pool. |
| P5 — thống kê và latency | `p4-metrics.mjs`, `p4-evaluator.mjs`, runner; môi trường runtime đọc an toàn | Paired CI/test, thắng-hòa-thua, strata, p50/p95 theo stage và tradeoff; không ghi đè runs. Rủi ro mẫu nhỏ. |
| P6 — manuscript | Cần file LaTeX/PDF tác giả cung cấp | Related work, model/prompt, phương pháp và giới hạn khớp artifact đã khóa; rủi ro citation/số liệu không đúng. |
| P7 — kiểm bản nộp | Manuscript, hình 4–8, bảng IV, template SSRC 2026 | Render/đối chiếu hình-bảng-công thức, xác nhận tác giả/email, rà chính tả; rủi ro sửa nhầm phiên bản. |

## I. Blocker cần hỗ trợ

1. Hai người chấm thật và người adjudicate; quyết định ngân sách/thời gian gán nhãn. Không điền nhãn thay họ.
2. Bản manuscript LaTeX/PDF, hình/bảng nguồn, template SSRC 2026 và thông tin tác giả/email đã xác nhận.
3. Runtime read-only/staging với quyền Student và dịch vụ Account/Learning/AI/Qdrant hoạt động; cần credentials phù hợp nếu muốn smoke. Không cần cung cấp API key trong báo cáo; P0 không gọi Gemini trả phí.
4. Log provenance model/version/prompt của nhãn tự động nếu đã tồn tại ngoài repo. Nếu không còn, công khai giới hạn và tạo quy trình nhãn mới.

**Quyết định P0:** có thể bắt đầu P1 khóa artifact và P2 chuẩn bị annotation; chưa đủ chứng cứ để tuyên bố B4 tốt hơn B2 hoặc đã đáp ứng phản biện. Chỉ báo cáo kết quả runtime mới sau khi thực sự chạy trong môi trường có dịch vụ và giữ nguyên snapshot.

## J. Runtime Verification – Local Environment

**Ngày kiểm:** 2026-12-05, nhánh `community-moderation-fix`, source HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`. Các tiến trình Java/Vite và container đã chạy trước khi audit; không khởi động lại, reindex hay migration. Chưa có build metadata/endpoint để chứng minh binary đang chạy được biên dịch đúng từ HEAD này. Vì vậy đối chiếu source dưới đây là **phù hợp hành vi quan sát**, không phải xác thực binary provenance. Ở lượt kiểm tra API ban đầu, chỉ file báo cáo được sửa; lượt E2E tiếp theo bổ sung harness như J.5.

### J.1. Dịch vụ và dữ liệu hiện tại

| Thành phần | Kiểm tra đọc và kết quả |
|---|---|
| Gateway :8080 | `GET /actuator/health` → 200 `UP`; `GET /api/ai/health` qua Gateway → 200. Route Account Search V2 → 200. |
| Account :8081 | Tiến trình Java lắng nghe; `POST /api/auth/login` bằng tài khoản Student phát triển → 200, `GET /api/users/me` qua Gateway → 200. `/actuator/health` không auth → 401 nên không lấy được trạng thái actuator trực tiếp. |
| Learning :8082 | Tiến trình Java lắng nghe; `GET /api/teaching-catalog/grounding-snapshot` trực tiếp và qua Gateway → 200 (116010 byte). Ground qua AI dùng catalog thành công. `/actuator/health` không auth → 401. |
| AI :8085 | `GET /api/ai/health` trực tiếp và qua Gateway → 200 `UP`. Đây là health skeleton, không tự chứng minh Gemini/Qdrant; các ca endpoint dưới đây là bằng chứng riêng. |
| PostgreSQL :5432 | Container `kltn-postgres` healthy, `SELECT version()` → PostgreSQL **16.14**. Truy vấn chỉ đọc: `tutors=30` (đều `APPROVED/APPROVED`), `tutor_subject_registrations=44` (đều `APPROVED`), `tutor_availabilities=95`, `users=49`. Đây là dữ liệu phát triển local, không phải production. |
| Qdrant :6333 | Container image `qdrant/qdrant:v1.18.3` healthy; `GET /healthz` → 200; collection `tutor_capabilities_v1` `green`, **107 points**, vector **768/Cosine**, update queue 0. `POST /points/scroll` với `with_vector=false` chỉ đọc: 5 points môn 5/cấp 9, tutor IDs 920001, 920002, 920003, 920023, 920025, metadata `gemini-embedding-2`/768. |
| Web :5173 | `GET http://localhost:5173/` → 200; Chrome hiện trang chủ với 30 gia sư công khai. Chưa hoàn tất login → modal → cards trên UI, xem J.4. |

Hash Qdrant hiện tại tính như `p4-evaluation.mjs:58-59` (sort từng `point.id|payload.documentHash`, nối LF, SHA-256) là `7a42dfaee85d42b7fccd1ed389dd758eb139155d57c0852882443dcdfe101c05`. **Khác** hash P5 `b62650c0c3449476b223f8d61384631ce3f2432c0835631dce33b000608da9c7` dù cùng 107 points. Vì vậy snapshot benchmark cũ không đại diện nguyên trạng local hôm nay; nguyên nhân thay đổi điểm/documentHash chưa xác minh. Không chạy lại benchmark hoặc sync để tránh làm đổi snapshot.

### J.2. API và ca kiểm thử

Xác thực: `GET /api/auth/csrf` → 204, `POST /api/auth/login` → 200 `activeRole=STUDENT`; token chỉ giữ trong bộ nhớ phiên kiểm thử, không ghi vào báo cáo. Match/Ground dùng JWT `Authorization: Bearer` trên API để tránh phụ thuộc UI; việc này **không** xác nhận cookie+CSRF frontend E2E. API chỉ đọc dữ liệu domain, không tạo lớp/hợp đồng/giao dịch. Request dùng `subjectId=5` (Toán), `levelId=9` (Lớp 12), `ONLINE`; Account `GET /api/tutors/search-v2?...page=0&size=50` → 200, 5 ứng viên có IDs khớp Qdrant ở J.1.

| Ca / request rút gọn | HTTP; thời gian; response quan sát | Kết luận |
|---|---|---|
| Analyze: `POST /api/ai/matching/analyze`, UTF-8 `{"message":"Tìm gia sư Toán lớp 12 học online, cần cải thiện hình học không gian."}` | 200; **8953 ms**. `EXTRACTED`, `subjectHint=Toán`, `levelHint=lớp 12`, `teachingMode=ONLINE`, `weakTopics=[hình học không gian]`, budget/lịch rỗng, `scheduleConstraintMode=SOFT`, `budgetConstraintMode=SOFT`, không thiếu/không mơ hồ. `.env` cấu hình generation model `gemini-3.5-flash-lite`; embedding config `gemini-embedding-2`. | **PASS** cho một truy vấn extraction; không suy ra accuracy/F1. Có ba thử nghiệm Analyze trước đó trả 401 (cookie/Bearer); nguyên nhân chưa xác định và không có bằng chứng nhà cung cấp đã nhận các request đó. Không lặp thêm. |
| Ground: `POST /api/ai/matching/ground` từ requirement có hint `Toán`, `Lớp 12`, `ONLINE`, thứ 2 19:00–21:00, tối đa 260000 VND/buổi, HARD | 200; **802 ms**. `GROUNDED`, `coreMatchingReady=true`, subject 5, level 9, giữ lịch/budget/HARD, `clarifications=[]`. Đây là requirement dựng từ cùng ý định tiếng Việt để thử đầy đủ HARD, **không phải payload trả nguyên văn từ lần Analyze thành công** (Analyze thành công không có lịch/budget). | **PASS** Ground/catalog; Analyze→Ground→Match như một phiên UI liên tục chưa được chứng minh. |
| Match HARD: `POST /api/ai/matching/tutors`, thứ 2 19:00–21:00, `budgetMax=260000`, cả hai `HARD`, không có semantic context | 200; **467 ms**. 5 ứng viên, 3 đủ điều kiện, loại lịch 2 và ngân sách 1 (có thể trùng ứng viên). Thứ hạng ID/điểm: 920001/97, 920023/97, 920003/96. | **PASS** HARD; không ứng viên bị loại nào trong kết quả. |
| Match SOFT: cùng lịch/budget, cả hai `SOFT`, không có semantic context | 200; **141 ms**. 5/5 còn lại; thứ hạng 920001/97, 920023/97, 920003/96, 920002/64, 920025/51; excluded=0. | **PASS** SOFT chỉ ảnh hưởng điểm, không loại. |
| Match semantic: như SOFT, thêm `learningGoal=Cải thiện hình học không gian`, `weakTopics=[hình học không gian]` | 200; **1312 ms**. 5/5; thứ hạng 920001/98, 920003/88, 920023/82, 920002/64, 920025/52. Boost theo semantic rank: 920001=3, 920002=2.25, 920003=1.5, 920023=0.75, 920025=0. Câu giải thích cho 920001 nêu hồ sơ nhấn mạnh hình học không gian và boost Qdrant 3 điểm. | **PASS** semantic retrieval/boost trên ca này. Có một lần embedding có ngữ cảnh trong ca Match này; không coi chênh thứ hạng với ca SOFT là phép đo chất lượng, vì đầu vào chuyên môn cũng làm thay đổi structured specialty score. |
| Không có ứng viên: HARD Chủ nhật 00:01–00:02, `budgetMax=1` | 200; **122 ms**. 5 ứng viên gốc, 0 eligible, `results=[]`; excluded lịch=5, budget=5, trả gợi ý nới lịch/ngân sách. | **PASS** empty-result API. |

Các request Match gửi payload JSON theo `TutorMatchingDtos.java:65-124`, thời gian đo bằng `Stopwatch` phía client. `matchPercentage` và `scoreBreakdown.rawScore` lấy từ response, không tính lại bằng benchmark. Ví dụ ca semantic: 920001 raw=94.9576 + boost=3 → 97.9576, hiển thị 98%; 920003 raw=86.1931 +1.5 → 87.6931, hiển thị 88%; 920023 raw=81.2676 +0.75 → 82.0176, hiển thị 82%. Thứ tự 920001→920003→920023→920002→920025 giảm theo hybrid score, đúng comparator `TutorMatchingService.java:1275-1282`. Ca không semantic có 920001 và 920023 cùng raw 96.7120; thứ tự ổn định theo tie-breaker nguồn, không suy ra cosine. Với 5 hit semantic, boost 3/2.25/1.5/0.75/0 đúng công thức `:450-489`; tutor 920025 không có hit hợp lệ và không bị loại.

### J.3. Khác biệt so với static audit và giới hạn

- Runtime trước đây `BLOCKED`; hôm nay API Ground, Match, HARD/SOFT, semantic và empty-result có bằng chứng 200. Kết luận static P0 về thuật toán không đổi. Không dùng kết quả này để nâng NDCG hay trạng thái phản biện R01–R13.
- Giá trị model runtime local từ `.env` là `gemini-3.5-flash-lite`, khác default `gemini-3.5-flash` trong `application.properties:17`. Response Analyze không báo model/phiên bản provider; model nêu trên là **cấu hình local**, chưa có response metadata để xác nhận model thực tế từ Gemini.
- Qdrant cùng số lượng points nhưng hash khác artifact P5; khóa snapshot mới trước bất kỳ thí nghiệm P1. Không xác định nguyên nhân chỉ từ số điểm/hash.
- Ba lần Analyze trước trả 401, một lần thành công sau khi gửi UTF-8/Bearer; không đủ bằng chứng quy lỗi cho auth, Gemini hay encoding. Cần log có request ID/HTTP status đã lược bí mật nếu điều tra độ ổn định. Đặc biệt cookie-based POST và CSRF chưa được kiểm chứng E2E; Bearer chỉ phục vụ smoke API.
- Các con số latency là **một request mỗi ca** (trừ Analyze thất bại); không phải p50/p95 hay benchmark. Không chạy load test.

### J.4. Frontend và việc cần làm trước P1

Chrome mở trang chủ `http://localhost:5173` và hiển thị 30 gia sư công khai, phù hợp DB 30 tutor. Công cụ điều khiển UI trả ảnh cửa sổ VS Code khi đang nhắm Chrome; đã dừng để tránh thao tác nhầm. **Frontend E2E = BLOCKED bởi công cụ điều khiển cửa sổ**, chưa có chứng cứ modal Analyze→Ground→Review→Match, cookie/CSRF, thứ tự cards hay empty state trên trình duyệt. Thử bằng công cụ browser ổn định hoặc kiểm thử thủ công có lưu request ID/screenshot trước P1.

Trước P1 cần (1) chốt snapshot Qdrant/candidate mới và nguồn thay đổi hash; (2) ghi rõ binary build commit và cấu hình model an toàn; (3) kiểm tra lại cookie+CSRF và transient 401 qua log; (4) hoàn tất UI E2E; (5) giữ tách biệt smoke local này với benchmark P5 nhãn LLM. Không sửa dữ liệu, nhãn, snapshots, config, source hay reindex trong phần bổ sung runtime này.

### J.5. Frontend E2E bằng Playwright headless (bổ sung 2026-12-05)

Mục J.4 ghi nhận trạng thái **BLOCKED của lần thử bằng desktop automation trước đây**. Lần này chạy Playwright 1.65.1 với Chromium headless riêng, `browserName=chromium`, `headless=true`, một browser context/test, trên `http://localhost:5173`; không kết nối Chrome cá nhân, không mock API. Repository đã có `@playwright/test`, chỉ cài Chromium của Playwright vào cache người dùng. Harness mới: [`frontend-web/playwright.p0.config.js`](../../frontend-web/playwright.p0.config.js), [`frontend-web/e2e/p0-ai-matching.spec.js`](../../frontend-web/e2e/p0-ai-matching.spec.js). Source HEAD vẫn là `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`; không có bằng chứng mới về provenance của binary backend đang chạy. Dùng tài khoản Student phát triển từ fixture local qua biến môi trường; không ghi mật khẩu, cookie hoặc JWT trong bảng bằng chứng này.

Chạy `npx playwright test --config playwright.p0.config.js` trong `frontend-web` với `P0_STUDENT_EMAIL` và `P0_STUDENT_PASSWORD` đặt tại tiến trình. **1 test FAIL sau 34,1 giây** do assertion về ý nghĩa ngân sách; toàn bộ các bước UI, kể cả empty state, đã chạy đến cuối trước assertion mềm. Hai lần chạy trước đó phát hiện và sửa lỗi **test harness** (đợi điều hướng sau login và giả định sai rằng cookie XSRF còn tồn tại ngay sau login); lần chạy kế tiếp đã PASS về luồng, rồi thêm assertion ngân sách để phát hiện sai lệch sản phẩm. Không sửa thuật toán hoặc nghiệp vụ.

| Ca qua UI / API thực tế | Bằng chứng đã lược bí mật | Kết quả |
|---|---|---|
| Login Student, cookie JWT và CSRF | `POST /api/auth/login` 200, `activeRole=STUDENT`; browser context có cookie `access_token` với `HttpOnly=true`; request login và Analyze có header `X-XSRF-TOKEN`. Không ghi giá trị header/cookie. | **PASS** cho phiên này. |
| Analyze và Ground tiếng Việt | `POST /api/ai/matching/analyze` 200 `EXTRACTED`: Toán/lớp 12/ONLINE, thứ 2 19:00–21:00, `budget={min:null,max:260000,target:260000}`, weak topic hình học không gian. `POST /api/ai/matching/ground` 200 `GROUNDED`, `coreMatchingReady=true`, subject 5, level 9, giữ lịch và budget, không clarification. UI hiển thị bước review. | **PASS** trên truy vấn này. |
| Chọn HARD rồi SOFT trong review | DOM xác nhận cả lịch và ngân sách chuyển sang “Bắt buộc”, sau đó “Ưu tiên”; request Match gửi cả hai mode `SOFT`. | **PASS** cho thao tác mode; không gọi Match với HARD ở ca này. |
| Match SOFT và semantic ranking | `POST /api/ai/matching/tutors` 200, 5/5 eligible; thứ hạng tutor/điểm: 920001/94, 920003/87, 920023/74, 920002/54, 920025/52. Response có semantic boost 3/0,75/1,5/2,25/0; raw+boost và thứ tự phù hợp comparator. DOM có 5 cards, điểm top card và lý do gợi ý đúng response. | **PASS** cho kết quả được gửi lên API và hiển thị; xem lỗi budget bên dưới. |
| Không có ứng viên, HARD | Query Chủ nhật 00:01–00:02, tối đa 1 VND: Analyze/Ground 200; Match gửi HARD/HARD, 200, 5 ứng viên gốc, 0 eligible, `results=[]`; 5 loại theo lịch, 5 loại theo budget. Response gợi ý mở rộng lịch/tăng budget; UI hiển thị empty state và gợi ý nới điều kiện. | **PASS** cho empty state và phản hồi HARD; ý nghĩa budget vẫn chịu lỗi bên dưới. |
| Giữ nguyên ý nghĩa “tối đa 260000” | Analyze và Ground trả `budget.min=null`, `budget.max=260000`; request Match thực tế gửi `budgetMin=260000`, `budgetMax=260000`. Assertion `budgetMin === null` thất bại (`Received: 260000`). Source `frontend-web/src/components/matching/aiTutorMatchingPayload.js:8-9` dùng `budget.min ?? target`, biến max-only thành khoảng giá đúng 260000. Điều này có thể đổi điểm/thứ hạng và lọc sai khi HARD. | **FAIL – lỗi sản phẩm frontend**, chưa sửa trong P0. |

Artifact của lần J.5 từng nằm trong `frontend-web/test-results/p0-ai-matching/` và được `.gitignore` loại trừ vì trace có thể chứa header phiên. Playwright xóa/thay thế thư mục output khi chạy lại; các file J.5 **không còn là artifact lịch sử** sau lần chạy J.6. Kết quả và sai lệch J.5 vẫn được ghi nguyên ở bảng trên.

**Kết luận Frontend E2E:** đã thực thi đầy đủ luồng trên browser thật, không còn BLOCKED bởi công cụ cửa sổ; **chưa đạt PASS tổng thể** vì lỗi chuyển max-only budget sang exact range. Trước P1 cần sửa và kiểm thử lại lỗi này theo thay đổi nghiệp vụ được duyệt; không dùng lần PASS luồng trước khi thêm assertion để che lỗi. Các kết luận static audit và benchmark cũ không đổi.

### J.6. Sửa ngữ nghĩa ngân sách và kiểm thử lại

Ngày 2026-12-05, cùng source HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5` cộng thay đổi local chưa commit. **Ngữ nghĩa xác minh:** `min` và `max` là biên tường minh của khoảng ngân sách; `target` là mức mong muốn từ Analyze để hiển thị trong Review, không được tự động biến thành một hay hai biên. API Tutor Match hiện chỉ nhận `budgetMin/budgetMax`, không có trường target riêng; target-only vì thế không sinh điều kiện lọc hoặc điểm giá. HARD chỉ lọc khi có biên, SOFT không loại vì budget; môn/cấp/lịch vẫn giữ điều kiện cũ. Review vô hiệu hóa nút HARD budget khi không có biên và gắn nhãn `Tối đa`, `Từ`, khoảng hoặc mức mong muốn tương ứng.

Nguyên nhân gồm ba chỗ: `frontend-web/src/components/matching/aiTutorMatchingPayload.js:8-9` và `backend/ai-service/.../ChatTutorMatchingAdapter.java` từng dùng target để bù biên vắng; `TutorMatchingService.java` còn chấm điểm min-only như một khoảng kết thúc tại min. Lần thử lại cũng thấy Gemini có thể trả target-only cho câu **nêu rõ** “ngân sách tối đa 260000”; `NaturalLanguageRequirementAnalyzer.java` trước đây giữ nguyên kết quả này. Đã thêm nhận diện biên tối đa/tối thiểu tường minh trong câu gốc, không sinh biên từ câu chỉ nêu mức mong muốn. Ground vốn giữ nguyên Budget, không cần sửa. Matching API không đổi schema; trường target vẫn có trong Analyze/Ground nhưng không nằm trong Match request.

| Kiểm thử | Trước sửa | Sau sửa |
|---|---|---|
| Payload max-only, min-only, khoảng, target-only, không budget | J.5: max-only bị biến thành exact range | Node unit **7/7 PASS**; min/max giữ nguyên, target-only và không budget gửi hai biên null. |
| Analyzer và backend Match | Lần Gemini mới trả `{min:null,max:null,target:260000}` cho câu “tối đa 260000”; min-only scoring dùng min như max. | Java regression `NaturalLanguageRequirementAnalyzerTest` **27/27**, `TutorMatchingServiceTest` **42/42**, `ChatTutorMatchingAdapterTest` **5/5 PASS**; kiểm tra max-only HARD, min-only HARD/SOFT và hai đường Chat mapping. |
| Frontend build | Chưa kiểm tra cho thay đổi này | `npm run build` **PASS**. |
| Playwright Chromium headless, context riêng, API thật | J.5 **FAIL** ở `budgetMin=260000`; lần chạy trung gian sau sửa frontend hết timeout do Gemini trả target-only và nút HARD budget bị vô hiệu. Đây là biến thiên Analyze/thiếu chuẩn hóa backend; harness được chỉnh để assertion sau Ground báo lỗi sớm và không che lỗi gốc khi trace không dừng được. | Sau restart **riêng AI service** từ source hiện tại, `npx playwright test --config playwright.p0.config.js`: **1/1 PASS (54,8 giây)**. Không mock API, không điều khiển Chrome cá nhân. |

Network đã lược bí mật ở [`network-summary.json`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/network-summary.json): login Student 200, cookie access HttpOnly và CSRF header hiện diện (chỉ ghi boolean); Analyze và Ground 200 với `subjectId=5`, `levelId=9`, `budget={min:null,max:260000,target:260000}`; Review hiển thị “Tối đa 260.000đ”. Sau chọn HARD rồi SOFT, Match 200 nhận **`budgetMin=null,budgetMax=260000`**, 5/5 eligible; thứ hạng ID/điểm 920001/98, 920003/87, 920023/83, 920002/62, 920025/52; semantic boost hiện diện và 5 cards/điểm/lý do khớp response. Ca Chủ nhật 00:01–00:02, tối đa 1 VND: Analyze/Ground 200 với `{min:null,max:1,target:1}`, Match HARD/HARD 200 nhận `budgetMin=null,budgetMax=1`, 0/5 eligible, 5 loại do lịch và 5 do budget; UI hiển thị empty state và gợi ý nới điều kiện. Điểm/thứ hạng thay đổi so với J.5 vì khoảng budget đã được sửa, không phải thay đổi semantic ranking.

Screenshot local của lần PASS: [`input`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/01-input.png), [`Review`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/02-review.png), [`HARD`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/03-hard-selected.png), [`ranking`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/04-ranked-results.png), [`empty HARD`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/05-empty-hard-review.png), [`empty result`](../../frontend-web/test-results/p0-ai-matching/p0-ai-matching-Student-AI--9bc22-alyze-Ground-and-Match-APIs/06-empty-results.png). Lần PASS không tạo failure trace; harness vẫn lưu `failure-trace.zip` khi thất bại trước timeout. Artifact local bị Git bỏ qua, không chứa credential trong JSON báo cáo; trace nếu có cần giữ riêng vì có thể chứa header phiên.

**Kết luận:** lỗi max-only được **FIXED** theo unit tests và E2E runtime. Target-only chưa có scoring riêng trong Tutor Match contract, nên hiện là tín hiệu hiển thị, không phải điều kiện lọc; nếu P1 muốn dùng target để ưu tiên giá, cần thiết kế API/scoring và đánh giá chất lượng riêng. Không thay dataset, labels, snapshots, benchmark, Qdrant hoặc semantic ranking; kết luận nghiên cứu P0 khác không đổi.
