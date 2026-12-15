# P4-FIX – Hybrid AI Matching và AI-assisted adjudication

## Kết luận

**Product fix PASS, runtime benchmark PASS; 33 bất đồng đã được người dùng duyệt ngày 05/12/2026.** Full AI Service test: 356, failure 0, error 0, skipped 4. Match thật 100/100 HTTP 200, B4 offline khớp thứ tự API 100/100, Qdrant 161 point và Search V2 60 gia sư. Lượt chốt nhãn này chỉ dùng ranking đã lưu; không gọi Gemini hoặc Match API, không sửa source, seed, Qdrant hay baseline P2/P3/P4. Các hash P2/P3/P4 được khóa đầu nhiệm vụ không đổi.

## Nguyên nhân và sửa source

`TutorMatchingService.java:310` luôn gọi `specialtyScore(..., null)`, khiến nhánh semantic của specialty ở dòng 773 không bao giờ chạy. Ở dòng 462–536, semantic rank boost được cộng riêng. Bản sửa truyền candidate/capability đến pha hybrid, cập nhật criterion specialty từ semantic hit hợp lệ và chia giới hạn λ=3 thành tối đa 1 điểm specialty + 2 điểm rank; tổng tác động không quá 3. `ScoreBreakdown.rawScore`, criteria, `matchPercentage` và lý do gợi ý phản ánh cùng kết quả runtime. Fallback và tutor thiếu vector không được cộng điểm.

`negativeOnlyTopicEvidence` trước đây so toàn bộ cụm “hình học không gian và khoảng cách đến mặt phẳng” với một câu hạn chế ngắn. Ngưỡng từ khóa khiến câu “chưa có nhiều kinh nghiệm hình học không gian” không đủ để chặn hit; `buildExplanation` cũng có thể ghi nhận toàn cụm là tích cực. Dòng 965–967 và 1054–1080 nay tách vế chủ đề, kiểm tra bằng chứng khẳng định/phủ định cho từng vế, không dùng câu hạn chế làm lý do phù hợp. Điều kiện môn, cấp, lịch và HARD/SOFT ngân sách không đổi.

## Adjudication có hỗ trợ AI

`P4_AI_ADJUDICATION_PROPOSALS.csv` chứa đúng **33/33** đề xuất cho 33 cặp A/B bất đồng; 18 đề xuất nhãn 1, 15 đề xuất nhãn 2; mức bất định LOW 22, MEDIUM 11. Gemini được cung cấp query, rubric và bằng chứng hồ sơ snapshot dưới alias, **không** được cấp label A/B, rank hay score. Model `gemini-3.5-flash-lite` do provider báo, prompt `p4-fix-adjudication-v2-budget-hard`, SHA-256 `5987060217023084c59c193c2e5e2dc935af0fed14e5ed8074eff360a8409fa5`; 11 response batch được ghi response ID, input hash, timestamp và latency trong JSON provenance. Một pilot v1 có 16 proposal/6 response bị **loại bỏ** vì suy diễn sai HARD budget; hai file `P4_AI_ADJUDICATION_PILOT_REJECTED.*` chỉ là bằng chứng kiểm tra harness, không dùng để duyệt nhãn. V2 có 0 batch failure.

`P4_AI_ASSISTED_ADJUDICATION_REVIEW.xlsx` đặt query/bio/subject evidence, label A/B và đề xuất AI cạnh nhau. A là Nguyễn Tấn Thịnh, B là Huỳnh Ngọc Quốc Thái; hai bộ reviewed được báo là đã dùng AI và đã xem/chấp nhận. Người dùng Nguyễn Tấn Thịnh xác nhận đã đọc, kiểm tra và đồng ý toàn bộ 33 đề xuất ngày 05/12/2026. Cả 33 `finalLabel` bằng `suggestedLabel`; tên và ghi chú duyệt được ghi đúng chỉ dẫn. Một timestamp ghi nhận chung `2026-12-05T07:50:41.214Z` được lưu dạng chuỗi UTC, không suy diễn thời điểm duyệt riêng từng cặp. Workbook còn filter, freeze header, validation 0/1/2; saved-workbook style/formula check PASS. `P4_ADJUDICATION_APPROVED.csv` và `P4_FINAL_RELEVANCE_LABELS.csv` chứa đủ 667 cặp đồng thuận + 33 cặp vừa duyệt, provenance tương ứng `AB_AGREEMENT_AI_ASSISTED_REVIEWED` và `AI_ASSISTED_HUMAN_APPROVED`. Không mô tả A/B là hai người chấm độc lập hoàn toàn.

## Benchmark và thống kê phiên bản mới

100 query, 20 intent family, 700 cặp, TUNING 75/TEST 25. HARD loại 400/700; 27 kết quả runtime ngoài snapshot bị loại khỏi evaluator. B0 Search V2, B1 structured không specialty, B2 structured lexical, B3 semantic-only, BM25 và RRF tái dùng đúng định nghĩa P4 cũ. B4 là hybrid mới. `P4_FIX_BENCHMARK.json` lưu ranking, metric và từng query; `P4_FIX_ABLATION.json` lưu biến thể; `P4_FIX_SENSITIVITY.json` chỉ dùng 75 TUNING.

| Biến thể bỏ khỏi B4 | Top-1 đổi | Thứ tự đổi |
| --- | ---: | ---: |
| Không semantic specialty | 0/100 | 10/100 |
| Không rank boost | 1/100 | 19/100 |
| Structured lexical | 12/100 | 32/100 |

NDCG@5 B4 theo nhãn A/B lần lượt 1.0000/0.9967, bằng P4 trước sửa; 78/100 query có relevant. Trong family-clustered paired test B4–B2 trên A, ΔNDCG@5=0.0049, CI95 [0, 0.0153], Holm p=1.0000. `P4_FIX_STATISTICS.json` có bootstrap/permutation 2.000 mẫu, seed và 72 so sánh chia theo A/B, TUNING/TEST/ALL. Đây là **kết quả lịch sử trước duyệt**, chỉ exploratory trên hai bộ nhãn AI-assisted; TEST đã được xem và NDCG gần trần.

### Đánh giá lại trên 700 nhãn cuối đã duyệt

Ranking và binary giữ nguyên. `P4_FIX_FINAL_EVALUATION.json` tính metric từ `P4_FINAL_RELEVANCE_LABELS.csv`; `P4_FIX_FINAL_STATISTICS.json` tái sử dụng paired bootstrap/permutation theo query và family, Holm cho 12 so sánh mỗi split. Đây là **nhãn AI-assisted được người dùng duyệt**, không phải nhãn A/B độc lập hoàn toàn. Các kết quả A/B ở đoạn trên là lịch sử trước khi chốt adjudication.

| Split | B2 NDCG@5 | B4 NDCG@5 | B2/B4 Recall@5 | NDCG mẫu |
| --- | ---: | ---: | ---: | ---: |
| TUNING (75 query) | 0.9839 | 0.9951 | 0.9433 | 58 |
| TEST đã quan sát (25 query) | 1.0000 | 1.0000 | 0.9262 | 20 |
| ALL (100 query) | 0.9881 | 0.9964 | 0.9389 | 78 |

Family-clustered B4–B2 trên ALL: ΔNDCG@5=0.0083, CI95 [0, 0.0218], Holm p=1.0000; 4 thắng, 74 hòa, 0 thua trong 78 query có relevant. TEST: Δ=0 và 20/20 hòa. **Không đủ bằng chứng thống kê để kết luận B4 vượt B2.** TEST cũ không phải blind holdout; NDCG bão hòa và 400/700 cặp bị HARD loại.

## Provenance và giới hạn

JAR đã thử SHA-256 `42ba8559da084016f9e445d63df8cd5839d36aa28b31b9542253c5bb9c8957e5`, source HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5` trên branch `community-moderation-fix` với worktree dirty có sẵn. Khi chạy JAR, semantic index auto-recovery và chatbot auto-sync tắt. `P4_FIX_REPRODUCIBILITY.json` là manifest **trước khi duyệt** và giữ hash workbook trống khi đó; `P4_FIX_ADJUDICATION_FINAL_MANIFEST.json` khóa các file sau duyệt cùng lineage của manifest cũ. Không commit/push/merge/reset trong nhiệm vụ. Branch không đổi để bảo toàn worktree; quy ước repo hướng tới `feature/quocthai` cần được xử lý riêng khi các thay đổi đang có được sắp xếp an toàn.

Ở cấu hình production được kiểm chứng λ=3, specialty và rank chia cùng hạn mức ba điểm. Chưa thử runtime với λ khác; sensitivity là biến thiên offline, không phải xác nhận cấu hình production khác. Cần holdout family mới trước P5 confirmatory. Chi tiết test: [regression](P4_FIX_REGRESSION.md), [trước/sau](P4_FIX_BEFORE_AFTER.md), [readiness](P4_FIX_READINESS_FOR_P5.md).
