# P5 – Giao thức holdout mới, khóa trước khi xếp hạng

## Phạm vi và trạng thái

20 câu tiếng Việt do Agent soạn trong 10 intent family mới (`P5H-F01`…`F10`), mỗi family có hai cách diễn đạt. Đây là **truy vấn nghiên cứu tổng hợp**, không phải yêu cầu của người dùng thật. Các chủ đề cụ thể khác 20 family P2; kiểm tra chuẩn hóa loại trùng câu P2. Agent đã xem hồ sơ công khai và source để thiết kế tập này, nên không gọi là blind holdout đối với người thiết kế. Truy vấn và giao thức được lưu trước khi gọi Match/semantic; không sửa thuật toán hoặc trọng số theo kết quả P5.

`Unseen queries`: câu mới, chưa có trong P2/P3/P4. `Unseen intent families`: 10 mục tiêu học mới, nhưng có chung môn/cấp với P2 và một số kiến thức kề cận. `Unseen relevance labels`: chưa có nhãn người cho bất kỳ cặp mới nào; label gate là **PENDING_HUMAN_REVIEW**. Không dùng nhãn P4 để gán nhãn P5. Không suy từ tên family mới thành kiểm định confirmatory hoàn chỉnh.

## Candidate pool và HARD

Mỗi query lấy **toàn bộ** gia sư công khai, đúng subjectId/levelId/ONLINE từ Account Search V2 ở thời điểm capture; không chọn ứng viên theo score/rank, không thêm tutor từ Qdrant. Snapshot lưu bằng chứng công khai, tuition, availability, document/point hash và alias; khóa SHA-256 trước Match. Môn/cấp/mode là HARD ở mọi query. Biến thể thứ hai đặt `budgetMax=350000` và budget HARD, biến thể đầu không ràng buộc giá. Lịch không đặt ràng buộc; không diễn giải SOFT thành HARD. HARD violation được tính từ candidate snapshot và đối chiếu kết quả API. Nhiều ứng viên đủ HARD nhưng mức chuyên môn khác nhau là mục tiêu thiết kế.

## Rubric nhãn 0/1/2, khóa trước đánh giá

Người đánh giá nhìn query, hồ sơ công khai, capability, học phí/lịch và HARD markers; **không nhìn ranking, điểm B4, cosine hoặc nhãn người khác**. Kiểm tra HARD trước: vi phạm môn/cấp/mode/ngân sách bắt buộc → 0. Trong nhóm đủ HARD:

- **2:** bằng chứng khẳng định cụ thể về đúng chuyên đề/mục tiêu, hoặc kinh nghiệm trực tiếp đủ rõ để hướng dẫn nhu cầu đã nêu.
- **1:** đúng môn/cấp và có bằng chứng kề cận, nhưng chuyên đề cụ thể còn thiếu hoặc chỉ nêu năng lực chung.
- **0:** đủ HARD nhưng hồ sơ không có bằng chứng chuyên đề cần thiết, chỉ nhắc nó như hạn chế, hoặc năng lực có bằng chứng thuộc chuyên đề khác.

Không coi từ khóa xuất hiện trong câu “chưa/không/ít kinh nghiệm” là bằng chứng tích cực. Phân biệt đúng môn/cấp với đúng chuyên đề; không suy luận từ rating/kinh nghiệm chung thành chuyên môn cụ thể. Ghi `evidenceNote` trích ý ngắn từ hồ sơ, `reviewerName`, `reviewedAt`, mức dùng công cụ AI và nguồn duyệt. Không tự điền nhãn AI hay người khi chưa có xác nhận.

## Phương pháp và metric định trước

**Primary comparison:** B4 P4-FIX so với B2 trên NDCG@5. Đối chứng thứ cấp: B0 Search V2, B1 structured bỏ specialty, B3 semantic retrieval, BM25, RRF. Cosine score chỉ tính từ similarity thật của semantic API trên cùng hit; nếu cho cùng thứ tự B3 thì báo trùng, không xem là đối chứng độc lập. B2 tái dựng từ response P4-FIX bằng `rawScore − semantic.normalizedSignal` và kiểm định quy tắc này trên **300/300** cặp P4 cũ so với rawScore trước semantic specialty (sai số tối đa quan sát 1,42×10⁻¹⁴). Không thay đổi production.

Mọi ranking dùng cùng query/candidate snapshot và loại HARD vi phạm. NDCG gain `2^label−1`; Recall/Precision/MRR relevant khi label≥1; K=5 cố định. Query không có relevant: NDCG/Recall null, loại khỏi macro; Precision/MRR 0. Báo coverage, empty-result, HARD violation, latency P50/P95. Không tính metric relevance hoặc p-value trên nhãn trống/AI chưa được người duyệt. Khi có nhãn hợp lệ, dùng paired bootstrap percentile 95%, sign-flip permutation theo query và family cluster, 2.000 mẫu/seed cố định, Holm cho các so sánh NDCG/Recall định trước; nêu wins/ties/losses và effect size. Không lựa subset/λ sau khi nhìn kết quả.

## Phân tách và tính tái lập

Toàn bộ 10 family là tập P5 mới, **không** trộn với TEST cũ đã quan sát. Hai paraphrase và biến thể ngân sách cùng family, không chia ra tuning/test giả. Manifest ghi SHA query, snapshot, source/JAR, Qdrant digest, cấu hình λ=3 và số HTTP thành công. PostgreSQL/Qdrant chỉ đọc; không reindex hoặc đổi seed. Thời gian API không đồng nghĩa thời gian người dùng thấy trên UI.
