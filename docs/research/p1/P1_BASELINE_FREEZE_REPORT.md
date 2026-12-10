# P1 — Baseline freeze và bằng chứng AI Matching EduConnect

Ngày kiểm 2026-12-05. Đây là **bản kê local có thể kiểm chứng**, chưa phải archive bất biến đã commit/ký. P4/P5 là dữ liệu lịch sử; Qdrant local là dữ liệu hiện tại. Không chạy live benchmark, Gemini, reindex, migration hoặc ghi DB. Kết luận P0 J.5–J.6 giữ nguyên.

## A. Git, source và trạng thái worktree

- Branch `community-moderation-fix`; HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`. Worktree **dirty** từ P0: 11 file tracked sửa, báo cáo/harness P0 untracked. `baseline-manifest.json` lưu nguyên trạng thái trước khi tạo P1 và SHA-256 nội dung 15 file nguồn/tooling liên quan; vì vậy HEAD **không** đại diện toàn bộ mã hiện tại. Không checkout, merge, reset, commit hay push.
- Local `feature/quocthai` là `f0b9484…` và ở sau HEAD 31 commit. `origin/feature/quocthai` sau fetch là `d1450c77…`, đi trước HEAD **3 commit** (`91f6908`, `3aee123`, `d1450c7`), nhiều hơn giả định “hai commit” trong yêu cầu. Diff `HEAD..origin/feature/quocthai` chỉ chạm Learning/Contract, lịch frontend, docs API/business và SQL kiểm tra lớp; không chạm AI Matching, `scripts/p4`, P5 run/labels hay Qdrant config. Không suy ra tác động runtime gián tiếp ngoài diff.
- Những sửa đổi P0 chưa commit gồm Analyzer/budget matcher/Chat adapter, Review/payload, tests, docs và Playwright harness. Đối chiếu mã hiện tại và P0 J.6 phù hợp: `target` không bù min/max; HARD chỉ theo biên; test E2E đã PASS ở P0. Hash nguồn trong manifest xác định chính xác bản đang được đối chiếu.

## B. Historical P4/P5 được khóa bằng hash mới

`baseline-manifest.json` chứa **29 artifact** trong `backend/ai-service/scripts/p4/` và hai `p5-run-*.json`, mỗi file có đường dẫn, byte count, SHA-256 raw bytes. Mốc chính:

| Artifact | SHA-256 raw file |
|---|---|
| `p5-run-1.json` | `32e86ca83c67d1b29b747cf439cbc186e44b93704096ade6c51843adcebace3d` |
| `p5-run-2.json` | `bbf2915b7aa088abcb9e8a9a167cfe5553756fb8336ea0fc55d195321e573548` |
| `backend/ai-service/scripts/p4/reproducibility-manifest-p5-v2.json` | `7ecc2b2df80266bf436029d5ccb54696237f14802d2f351f4fadad86b90de022` |
| `backend/ai-service/scripts/p4/annotation-package-v2.json` | `697f4528275e3970daa5bc6a908d2a44584bdd9b70e2a6b909a16efc3035122d` |
| `backend/ai-service/scripts/p4/annotation-labels-llm-judge-v2.csv` | `97dbba8377f772ee270b4a09c6c467700da70a88f2aa14ef2ce2edcad06764ff` |
| `backend/ai-service/scripts/p4/dataset-v1.mjs` | `81a268000a5d302e6eacdba85a7befcf5690538338f2fcf59d9c00399983f8e1` |
| `backend/ai-service/scripts/p4/p4-evaluator.mjs` | `d9937fa9aa0604077a4ac52a61799a2641c5c089abc60415ef057d0ea408e473` |

Canonical dataset `SHA-256(JSON.stringify(dataset))` = `110bc7c367acb0ba6a6516b1b442b457fd887117f26a4339570cdc973c09972e`, khớp manifest P5. Canonical candidate snapshot từ `p5-run-1.json.annotationPool` = `ea5060eae20f86ed64cc37d732fcb6325a6999c0947dd85649b2cfb14586654e`, khớp run/package/manifest. Hai run có cùng `rankingDigest`; latency artifact có thể khác. Dataset có 70 truy vấn: **60 ranking + 10 analysis-only**; package có 60 query, **21 tutor giả danh, 300 cặp**, 80 cặp vi phạm HARD. CSV LLM có 300 nhãn 0/1/2 = **80/122/98**; `annotatorId=LLM_JUDGE_CHATGPT`, không phải hai người chấm độc lập. CSV A, B và adjudicated đều có 300 dòng template và **0 label đã điền** (`Import-Csv` chỉ đọc).

**Sai lệch provenance cần xử lý:** bốn SHA khai báo trong `reproducibility-manifest-p5-v2.json` cho annotation package, A, B, adjudication **đều không khớp SHA raw bytes hiện tại**. Ví dụ package khai báo `6bd52005…`, file thực `697f4528…`; A khai báo `8aaec32c…`, file thực `ec3aebc1…`. Manifest P1 lưu cả giá trị khai báo và đo lại cho cả bốn. Không biết chúng dùng phép hash khác, phiên bản file khác hay đã được ghi trước khi file hoàn tất; **không sửa file cũ để khớp**. Đây là blocker truy xuất provenance, dù canonical dataset/candidate và evaluator vẫn nhất quán.

## C. Qdrant P5 và local hiện tại

| Thuộc tính | P5 lịch sử (manifest/run) | Local 2026-12-05 (API đọc) |
|---|---|---|
| Collection | `tutor_capabilities_v1` | `tutor_capabilities_v1`, green |
| Points/vector/distance | 107 / 768 / Cosine | 107 / 768 / Cosine |
| Canonical SHA-256 của dòng `point.id|documentHash` đã sort | `b62650c0c3449476b223f8d61384631ce3f2432c0835631dce33b000608da9c7` | `7a42dfaee85d42b7fccd1ed389dd758eb139155d57c0852882443dcdfe101c05` |
| Per-point evidence | Không có danh sách point/hash lịch sử trong artifact P5 đã kiểm | 107 rows: `id`, `documentHash`, `indexedAt`, tutor/capability/subject/level ID, model/dimension/document version |

`qdrant-current-inventory.json` được lấy bằng `GET /`, `GET /collections/...` và `POST /points/scroll` chỉ đọc, `with_vector=false`; SHA-256 raw inventory file `a119e0d474970444bad64145ef4aab5f7e4948c37bf445e02ffc3556b0c8b680`. Qdrant API báo version **1.18.3**, server commit `db8fa43f…`; toàn bộ metadata model là `gemini-embedding-2`; `indexedAt` từ `2026-12-05T03:06:26Z` đến `03:07:34Z`. Docker container được tạo `2026-11-19` và dùng named volume `kltn_edu_qdrant_data`. Việc `docker compose down -v` rồi tái tạo dữ liệu **có thể** dẫn đến cùng point count nhưng hash mới; không có log chuỗi sự kiện hoặc danh sách point P5 để chứng minh đó là nguyên nhân hay point nào thay đổi. Không trộn current với P5, không live benchmark.

## D. Cấu hình và công thức được đối chiếu

- `application.properties`: default generation `gemini-3.5-flash`; root `.env` **allowlist** cho AI service local là `gemini-3.5-flash-lite`. P0 J.6 xác nhận Analyze qua API và AI service local được restart từ source có thay đổi; response provider không có model/version xác thực. Vì vậy tên generation model là **cấu hình local**, chưa là provider-confirmed cho từng request hoặc P5 lịch sử.
- Embedding default và `.env` cùng `gemini-embedding-2`, 768; Qdrant payload model/dimension và collection API phù hợp. Collection `tutor_capabilities_v1`, Cosine. Không ghi key/secret/env đầy đủ.
- `TutorMatchingService.java`: base weights subject/level 22, schedule 20, budget 18, location 14, experience 16, rating confidence 12, specialty 34. Chỉ tiêu chí được yêu cầu/đủ ngữ cảnh vào mẫu số; trọng số active được chuẩn hóa về 100 (làm tròn, tiêu chí cuối nhận phần dư). Điểm structured là tổng `normalizedScore × activeWeight`. Môn/cấp/mode và trạng thái duyệt là eligibility; HARD lịch/budget loại trước scoring, SOFT chỉ ảnh hưởng điểm. Target-only không thành khoảng budget.
- Specialty có lexical score và tín hiệu semantic: khi hit hợp lệ, lấy `max(lexical, clamp(0.82 + 0.18×normalizedSemanticRank))`. Semantic rank signal dựa trên thứ hạng các hit hợp lệ, không coi raw cosine là phần trăm. Sau structured score có boost tối đa `λ=3.0` theo `normalizedSemanticRank`; hybrid score = structured + boost, comparator giảm dần theo hybrid rồi structured và tie-breakers. Khi retrieval lỗi/không hit hợp lệ, giữ structured fallback. Đây là **hành vi source hiện tại**; P5 run được tạo bằng HEAD cũ `f0b9484…`, không đồng nhất với worktree P0 mới.

## E. Reproduction và kiểm thử thực tế

Lệnh an toàn đã chạy:

```text
node --test backend/ai-service/scripts/p4/*.test.mjs
cd backend/ai-service; .\mvnw.cmd -q '-Dtest=TutorMatchingServiceTest,HybridTutorMatchingServiceTest,NaturalLanguageRequirementAnalyzerTest,CatalogGroundingServiceTest,StudentSemanticSearchServiceTest,TutorSemanticIndexRecoverySchedulerTest,ChatTutorMatchingAdapterTest' test
cd frontend-web; node --test tests/aiTutorMatchingPayload.test.js
P4_RUN_PATH=p5-run-1.json P4_LABELS_PATH=backend/ai-service/scripts/p4/annotation-labels-llm-judge-v2.csv P4_ANNOTATION_PACKAGE_PATH=backend/ai-service/scripts/p4/annotation-package-v2.json P4_LABEL_MODE=AUTOMATED_SINGLE node backend/ai-service/scripts/p4/p4-evaluator.mjs
node scripts/research/p1-freeze.mjs --capture
node scripts/research/p1-freeze.mjs --verify
```

Kết quả: **14/14 P4 JS unit PASS**, **125/125 AI Java unit PASS** (7 class, 0 fail/error/skip), **7/7 frontend budget unit PASS**; evaluator `VERIFIED_AUTOMATED_LABELS`, 60 labeled queries/10 không có nhãn dương; công cụ manifest **29/29 artifact, 15/15 source/tooling, 107/107 point VERIFY PASS**. Log `indexed=107` trong scheduler unit là mock, không phải reindex Qdrant runtime. `--capture` chỉ tạo hai file P1 mới và từ chối ghi đè; `--verify` chỉ đọc. P4/P5 artifact không đổi. JSON manifest/inventory parse được và hash nhất quán. Không chạy lại Playwright trong P1 vì P0 J.6 đã có E2E runtime và P1 chỉ kiểm reproducibility offline.

| Baseline | P@5 (n=60) | Recall@5 (n=50) | NDCG@5 (n=50) | MRR@10 (n=60) | Empty rankings (trên 60) |
|---|---:|---:|---:|---:|---:|
| B0 | 0.706667 | 0.973333 | 0.916106 | 0.833333 | 10 |
| B1 | 0.706667 | 0.973333 | 0.967612 | 0.833333 | 10 |
| B2 | 0.706667 | 0.973333 | 0.986947 | 0.833333 | 10 |
| B3 | 0.546667 | 0.780000 | 0.778459 | 0.666667 | 20 |
| B4 | 0.706667 | 0.973333 | 0.987565 | 0.833333 | 10 |

10/10 expected-empty có ranking B4 rỗng. B4−B2 NDCG@5 = **+0.000617668772** (n=50), paired bootstrap CI95% **[−0.013856973850, +0.014289548360]**, thắng/hòa/thua **4/42/4**. CI chứa 0. Các giá trị chỉ tái tính trên nhãn tự động LLM lịch sử; không chứng minh B4 tốt hơn B2 hoặc đáp ứng human ground truth. P@5 dùng mẫu số K cố định; Recall/NDCG không xác định cho 10 query không có nhãn dương; MRR vẫn tính 60 query. Lệnh không gọi Gemini/Qdrant write.

## F. Protocol P2–P5 và chống leakage

`experiment-data-protocol.md` xác định version dataset/candidate/annotation/split mới, SHA raw bytes và canonical hash, provenance model/prompt/source, khóa candidate set cho từng query và binding `(queryId,pseudonymousTutorId,candidateSnapshotSha256)`. Split theo **intent family/query ID** trước tuning; mọi paraphrase và biến thể cùng nhu cầu nằm cùng split, không tách cặp. Hai người chấm độc lập + adjudication là gate bắt buộc. Test không dùng chọn λ, weights, prompt/model. P5 hiện có 10 scope × 6 variants và khoảng 5 nhóm nhu cầu theo môn/cấp; quá nhỏ để coi một holdout nội bộ là xác nhận mạnh. P1 chỉ thiết kế, không tạo split/dataset/nhãn/run mới.

## G. File đầu ra và giới hạn bất biến

Chỉ tạo trong `docs/research/p1/`: `P1_BASELINE_FREEZE_REPORT.md`, `baseline-manifest.json`, `qdrant-current-inventory.json`, `experiment-data-protocol.md`, `P2_READINESS_CHECKLIST.md`; thêm verifier `scripts/research/p1-freeze.mjs`. Không sửa P4/P5 artifact, nhãn, benchmark, product algorithm, PostgreSQL hoặc Qdrant. Worktree P0 vẫn bẩn như trước; P1 output chưa được commit/push nên “freeze” ở đây là kiểm kê hash local, cần archive được review để bảo đảm bất biến xuyên máy/thời gian.

## H. Gate P2

**PARTIAL.** Cấu trúc package P5 đủ gắn nhãn theo query/tutor/snapshot và reproduction offline PASS. Cần giải thích bốn SHA khai báo không khớp (tài liệu/provenance), lưu manifest vào archive được kiểm soát (kỹ thuật), xác định model/prompt lịch sử đến mức có thể (tài liệu), và bố trí hai người chấm độc lập cùng người adjudicate (nhân sự). P2 có thể chuẩn bị annotation; chưa thể tuyên bố human relevance, Gemini accuracy hay hiệu quả B4 có ý nghĩa thống kê. Chi tiết từng gate ở `P2_READINESS_CHECKLIST.md`.
