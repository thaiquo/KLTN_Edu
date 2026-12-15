# P5 – Đánh giá cuối cùng AI Matching: kết quả kỹ thuật và cổng nhãn

**Ngày chạy:** 05/12/2026. **Trạng thái:** `LABELED_HOLDOUT_EVALUATION_COMPLETE_WITH_LIMITATIONS`. P5 đã hoàn tất giao thức, snapshot, runtime, ranking đối chứng, nhận 108 nhãn từ workbook người dùng gửi và tính metric/kiểm định định trước. Nhãn P5 có khai báo reviewer và AI hỗ trợ, chưa có log xác minh độc lập quy trình duyệt từng hàng. **Kết quả không chứng minh B4 vượt B2**; không làm đẹp kết luận bằng cách đổi thuật toán hoặc chọn tập con.

## Nền tảng và bất biến

- Bản đang chạy: Git HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`, AI-service JAR SHA-256 `42ba8559da084016f9e445d63df8cd5839d36aa28b31b9542253c5bb9c8957e5`. Worktree vốn có nhiều thay đổi chưa commit, branch hiện tại `community-moderation-fix`; P5 không commit/push/chuyển branch. JAR và các hash source liên quan khớp baseline P4-FIX đã ghi.
- Account Search V2 có 60 gia sư; Qdrant `tutor_capabilities_v1` có 161 điểm, document digest `00a1d2c3ca08af36cf70c252fca387fc9e11207aae4c2a374d2ad6902fbf6a6d` khớp P4-FIX. Không ghi PostgreSQL/Qdrant, không reindex, không gọi Gemini Analyze/Ground.
- Final labels P4-FIX giữ nguyên SHA-256 `1b656b29fd5afe7b557336e179e8f0e5dd5e9b30a3c9042b49486eab57c481ef`: 700 cặp duy nhất, nhãn hợp lệ, 667 A/B đồng thuận và 33 AI đề xuất được người duyệt chấp thuận. Proposal hash cũng khớp manifest lịch sử. Nguồn gốc và mức độc lập xem `P5_ANNOTATION_PROVENANCE.md`.

## Holdout và phép thử

20 truy vấn tiếng Việt tổng hợp thuộc 10 family mới, hai cách diễn đạt mỗi family, khác văn bản P2; query SHA-256 `50278960214219caaf8039991378ea6952bf0dcc87109fcf032e62195c7de84b`. Snapshot khóa trước runtime: 108 cặp trên 45 gia sư duy nhất, SHA-256 `9f66d3f2a50f22d3bb1c5dd4128be2336154ccd7b565774f71e1df875bdc104b`. Pool là toàn bộ hồ sơ công khai cùng môn/cấp/ONLINE từ Search V2, không chọn theo ranking. Mọi cặp đều qua HARD; biến thể budgetMax 350.000đ không loại ứng viên nào trong 10 scope. Do vậy tập này **không đánh giá sức phân biệt của HARD budget exclusion**.

Giao thức và rubric 0/1/2 đã được khóa trong `P5_HOLDOUT_PROTOCOL.md`. Workbook gốc `P5_HOLDOUT_LABEL_REVIEW.xlsx` có 108 nhãn trống. Bản người dùng gửi lại được lưu nguyên byte thành `P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx`; hash SHA-256 `36048ee2171c438b44e36fdf5cfcc9142793b4e4e506373244e27b736876baf1`. Kiểm tra 108/108 cặp duy nhất, không đổi cột query/hồ sơ, 30 nhãn 0, 56 nhãn 1, 22 nhãn 2, mọi hàng có lý do. Workbook khai Huỳnh Ngọc Quốc Thái là reviewer và AI hỗ trợ bản nháp; một mốc thời gian lặp ở cả 108 hàng được giữ như **thời gian khai báo chung**, không suy ra thời điểm duyệt riêng. Bản CSV khóa nhãn là `P5_FINAL_HOLDOUT_LABELS.csv`; chi tiết mức chứng cứ ở `P5_ANNOTATION_PROVENANCE.md`. Agent đã xem source/hồ sơ khi thiết kế; vì thế đây là **query/family mới**, không gọi là blind đối với người thiết kế.

## API thật và ranking

Đăng nhập Student và Staff qua `/api/auth/csrf` (204) rồi `/api/auth/login` (200), nhận cookie JWT; chỉ lưu HTTP/role/cờ cookie, không lưu token/password. Match: `POST /api/ai/matching/tutors` **20/20 HTTP 200**. Semantic: `POST /api/ai/semantic/search` **20/20 HTTP 200**. Search V2: **10/10 HTTP 200**. Mỗi Match trả đúng toàn bộ ứng viên HARD trong snapshot, không off-snapshot; semantic phủ 108/108 hit trong pool. Ví dụ đã loại bí mật: `P5H-Q01-2` gửi `subjectId=5`, `levelId=9`, `teachingMode=ONLINE`, `budgetMin=null`, `budgetMax=350000`, `budgetConstraintMode=HARD`; response Match HTTP 200 có 10/10 ứng viên snapshot và thành phần score/reasons. Request/response chi tiết bằng alias có trong `P5_RUNTIME_CAPTURE.json`.

Các thứ tự B0 Search V2, B1 structured không specialty, B2 structured trước semantic, B3 semantic, B4 P4-FIX (λ=3), BM25 và RRF được dựng trên cùng candidate snapshot/HARD. B2 dùng `rawScore - semantic.normalizedSignal`, quy tắc đã đối chiếu với 300/300 kết quả P4 trước/sau semantic specialty, sai số tối đa khoảng 1,42×10⁻¹⁴. B4 dựng lại **trùng thứ tự production 20/20**. B4 đổi top-1 so với B2 ở 3/20 query (`P5H-Q03-2`, `P5H-Q05-2`, `P5H-Q10-1`). Cosine similarity cho cùng 108 hit trùng thứ tự B3 ở 20/20, nên không tính như đối chứng độc lập. `P5_BENCHMARK_RESULTS.json` chứa ranking, metric và từng query; bản kỹ thuật trước nhãn được lưu ở `P5_BENCHMARK_RESULTS_PRELABEL.json`.

| Baseline so với B4 | Cùng top-1 / 20 query |
|---|---:|
| B0 | 7 |
| B1 | 2 |
| B2 | 17 |
| B3 | 14 |
| BM25 | 11 |
| RRF | 10 |
| Cosine (cùng thứ tự B3) | 14 |

Bảng trên là **khác biệt thứ hạng**, không phải metric chất lượng. Phân tích ablation và sensitivity λ/trọng số hiện có trong P4-FIX chỉ là bằng chứng lịch sử trên P2, sensitivity offline chỉ dùng TUNING. Không chọn lại λ theo nhãn P5 và không diễn giải những ablation cũ là phép thử P5.

| API localhost | N | P50 | P95 | Giới hạn |
|---|---:|---:|---:|---|
| Match | 20 | 1.371,5 ms | 2.368,7 ms | Một lời gọi Match, không gồm UI |
| Semantic | 20 | 1.273,5 ms | 1.891,4 ms | Gọi semantic riêng, không cộng vào Match |
| Search V2 | 10 scope | 103 ms | 358,4 ms | Read-only, một lần mỗi scope |

Đây là phép đo tuần tự trên localhost, không phải production latency hay thời gian frontend. Raw timing và cách tính percentile có trong `P5_LATENCY_RESULTS.json`.

## Kiểm định và kết luận có giới hạn

Primary endpoint định trước là **B4–B2 NDCG@5**. Dùng gain `2^label−1`, relevant nếu nhãn ≥1, K=5; cả 20 query có relevant nên mẫu NDCG/Recall là 20/20. 30 cặp **đủ HARD nhưng nhãn 0** cho thấy tập mới có các trường hợp sai chuyên đề mà lọc HARD không giải quyết. Không có query empty-result và HARD violation rate của các ranking bằng 0 trên snapshot; tập này không đánh giá khả năng loại bằng budget HARD.

| Phương pháp | NDCG@5 | Recall@5 | Precision@5 | MRR@5 |
|---|---:|---:|---:|---:|
| B0 Search V2 | 0,7541 | 0,8892 | 0,6600 | 0,8333 |
| B1 structured không specialty | 0,7133 | 0,8763 | 0,6500 | 0,8917 |
| B2 structured lexical | 0,8776 | **0,9196** | **0,6800** | 0,9250 |
| B3 semantic | 0,8976 | 0,8933 | 0,6500 | 0,9500 |
| B4 P4-FIX | 0,8790 | 0,8996 | 0,6600 | 0,9250 |
| BM25 | **0,9240** | 0,9033 | 0,6600 | **1,0000** |
| RRF | 0,9217 | 0,9033 | 0,6600 | **1,0000** |

Cosine đạt đúng các metric B3 vì thứ tự trùng 20/20, không được tính là phương pháp độc lập. Precision@5 chia cố định cho 5 kể cả query có ít hơn 5 ứng viên; không diễn giải như precision trên số kết quả thực tế. Số liệu chỉ áp dụng cho 20 query tổng hợp, 10 family và nhãn người dùng gửi có AI hỗ trợ.

**B4–B2:** ΔNDCG@5 = **+0,00133**, 5 thắng/11 hòa/4 thua. Family-clustered bootstrap CI95 **[-0,03633; 0,03260]**, sign-flip p hai phía **0,9020**, Holm p **1,0000**; effect size ghép cặp 0,0195. Kiểm định theo query cũng có CI95 [-0,02736; 0,03252], p 0,9370. **Không có bằng chứng B4 tốt hơn B2.** BM25 có trung bình NDCG cao hơn B4 0,04498, nhưng B4–BM25 family CI95 [-0,09173; 0,00038], p 0,1144 và Holm p 1; **không kết luận BM25 vượt B4 có ý nghĩa thống kê**. Các so sánh khác, seed 20261205/20261206, 2.000 bootstrap/permutation và Holm trên 12 phép thử đã định trước nằm ở `P5_STATISTICAL_TESTS.json`. Chỉ có 10 family, hai biến thể/family phụ thuộc nhau; công suất kiểm định còn thấp.

Đối chiếu lịch sử **P4-FIX, không phải P5 holdout**: trên ALL đã quan sát, B4 NDCG@5 0,9964 và B2 0,9881; chênh lệch family-clustered 0,00833, CI 95% [0; 0,02184], Holm p=1. Chưa đủ chứng cứ thống kê để nói B4 vượt B2. TEST P2 cũ từng được quan sát, không dùng như blind holdout mới.

## Kiểm thử và rủi ro còn lại

- P4 final label/proposal hash và cấu trúc 700 cặp: PASS. P5 query/snapshot hash: PASS. Match/semantic/Search V2 HTTP và HARD/snapshot: PASS. Tái dựng B4 20/20: PASS.
- Workbook gốc: 108 nhãn trống, style/formula checks PASS và đã render vùng đầu bảng/ô nhập. Workbook gửi lại: 108/108 cặp khớp, cột đầu vào không đổi, nhãn hợp lệ, note/reviewer/time/AI disclosure đủ; hash nguồn và CSV đã khóa. Evaluator/metric/snapshot tests liên quan: **14/14 PASS**; thống kê tái tính từ nhãn và ranking đã lưu.
- Chất lượng từng lời giải thích chưa được chấm riêng, quy trình reviewer không có log xác minh bên ngoài, 10 family là tập tổng hợp và cùng scope với P2, độ trễ production và sức lọc HARD budget trên P5 vẫn là giới hạn. Không biến các giới hạn này thành PASS.
- Reproducibility: `P5_REPRODUCIBILITY_MANIFEST.json` khóa hash query, snapshot, workbook, capture, benchmark, script, JAR và nguồn P4. Branch hiện tại khác quy ước `feature/quocthai`; vì worktree có thay đổi sẵn và nhiệm vụ cấm commit/push/reset, không chuyển branch trong P5.

Kết luận: **P5 đánh giá holdout có nhãn đã hoàn thành trên bằng chứng người dùng gửi, với giới hạn provenance và ngoại suy nêu trên.** B4 không chứng minh ưu thế so với B2; BM25/RRF có trung bình cao hơn B4 trên tập này nhưng kiểm định family clustered không hỗ trợ tuyên bố vượt trội sau Holm. Không chỉnh thuật toán/trọng số dựa trên tập P5. Khi viết bài báo, báo cả kết quả bất lợi và mức chứng cứ của nhãn; không gọi TEST P2 cũ hay tập P5 này là blind holdout hoàn toàn.
