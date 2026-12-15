# EduConnect SSRC-II'2026 #2056 — kết quả hoàn thiện bằng chứng A/C

Ngày đối chiếu: 05/12/2026. Phạm vi: đọc và tính lại offline từ P3/P4-FIX/P5 đã khóa, không gọi Gemini/Match API, không sửa source/JAR production, seed, nhãn, ranking hoặc Qdrant. Worktree có thay đổi khác từ trước; nhiệm vụ này chỉ thêm tệp trong `docs/research/reviewer-response-final/` và script đọc dữ liệu `scripts/research/reviewer-final-evidence.py`.

## Kết quả theo phần

| Phần | Kết quả | Trạng thái |
|---|---|---|
| Baseline/artifact | P4 100 query/700 cặp, TUNING/TEST 75/25 theo family; P5 20 query/10 family/108 cặp/45 gia sư. Hash đầu vào đối chiếu trong manifest; ranking và nhãn đủ. B0–B4/BM25/RRF lấy từ evaluator đã lưu. | PASS cho tính đầy đủ kiểm tra; source/runtime chỉ là revision đã capture. |
| Sensitivity | Tái dựng 15 cấu hình trên P4 TUNING. Top-1/rank-order khớp `P4_FIX_SENSITIVITY.json` 15/15; cấu hình factor=1, λ=3 khớp B4 75/75. NDCG@5 production 0,995140, Recall@5 0,943350 trên 58 query có relevant. | PASS offline; PARTIAL vì mới khảo sát trọng số specialty, nhãn TUNING chốt hồi cứu và metric gần trần. |
| Provenance | Tái tính A/B 667/700, κ=0,911174, weighted κ=0,936220; 33 proposals duy nhất, 18 nhãn 1/15 nhãn 2; P5 nhãn 30/56/22 đủ 108. | PASS số học; PARTIAL về quy trình A/B và model/prompt AI ban đầu. |
| Gemini | P3 gold 100 query đều `RULE_DRAFT_NOT_HUMAN_ADJUDICATED`; lập workbook 100 dòng chờ duyệt, không tự chấm. | PASS metric thăm dò; **BLOCKED** cho human-validated accuracy. |
| B2/B4 | Tái tính per-query NDCG trên nhãn P5: 5 thắng/11 hòa/4 thua, Δ trung bình 0,00133454. Báo từng Top-5/alias/nhãn/score/bằng chứng trong case report. | PASS phân tích đã lưu; không tuyên bố nhân quả. |
| HARD | P4 400/700 cặp bị loại; runtime assertion kiểm tra 300 kết quả đủ điều kiện không vi phạm. P5 108/108 qua HARD, gồm 30 cặp nhãn 0; B4 khớp thứ tự production 20/20. | PASS trên capture; PARTIAL về budget HARD vì P5 không có cặp bị riêng budget loại. |
| Latency/tái lập | P5 localhost tuần tự: Match P50/P95 1371,5/2368,7 ms; Semantic 1273,5/1891,4 ms; Search V2 103/358,4 ms. Manifest chứa hash/revision. | PASS đối chiếu artifact; **không chạy runtime mới**. |

## Before/after đã có và phát hiện mới

- P3-FIX so với P3 cũ trên gold quy tắc: Analyze full tương đương **69→80/100**, strict **64→71/100**, Ground subject ID **83→95/100**, level ID **78→90/100**. Raw Gemini full 29/100. Các tỷ lệ không có gold người duyệt.
- P4-FIX production λ vẫn **3**, không đổi trọng số/source. Bảng sensitivity mới bổ sung NDCG/Recall từ replay offline TUNING; đây không phải cải thiện thuật toán hoặc benchmark runtime mới.
- P5 đã có NDCG@5 B4 **0,8790**, B2 **0,8776**, BM25 **0,9240**, RRF **0,9217**. Đối chiếu mới xác nhận 5/11/4 và Δ=0,00133454; family-clustered CI95 **[−0,03633094; 0,03260315]**, Holm p=**1** theo `P5_STATISTICAL_TESTS.json`. **Không có bằng chứng B4 vượt B2**.

## Bằng chứng runtime được tái sử dụng

`P4_FIX_RUNTIME_CAPTURE.json` ghi 100/100 Match thật; `P4_FIX_RUNTIME_ASSERTIONS.json` PASS cho 300 kết quả đủ điều kiện. `P5_RUNTIME_CAPTURE.json` ghi Match/Semantic HTTP 200 cho 20/20 query, API không mock; `P5_BENCHMARK_RESULTS.json` có 0 bất đồng thứ tự B4 với production trong 20/20 query. `P5_LATENCY_RESULTS.json` ghi môi trường localhost. Các phát biểu này dựa **capture cũ**, không phải quan sát dịch vụ đang chạy trong lượt này. Không có giao dịch blockchain hoặc thay đổi dữ liệu nghiệp vụ.

## Tệp xuất và vị trí cập nhật KLTN

- `SENSITIVITY_RESULTS.csv`, `SENSITIVITY_ANALYSIS.md`: bảng và diễn giải cho chương phương pháp/đánh giá độ nhạy.
- `ANNOTATION_PROVENANCE.md`, `GEMINI_EXTRACTION_AUDIT.md`, `P3_GOLD_HUMAN_REVIEW.xlsx`: quy trình nhãn và kiểm chứng extraction; workbook đang chờ người duyệt.
- `B2_B4_CASE_ANALYSIS.md`: bảng 20 query và 9 ca thắng/thua có bằng chứng; lấy 1–2 ca mỗi chiều cho phần thảo luận.
- `REVIEWER_RESPONSE_MATRIX.md`, `PAPER_READY_TEXT.md`: mapping nội dung KLTN Word trước, đoạn tiếng Việt và bảng LaTeX cho Overleaf sau.
- `REPRODUCIBILITY_MANIFEST.json`: hash đầu vào/đầu ra, source revision, phép kiểm tra và script.

Không sửa Word vì nhiệm vụ chưa cung cấp file/vị trí cần cập nhật. Không sửa Overleaf trong phase này theo ràng buộc của yêu cầu.

## Kiểm thử và bảo toàn

Lệnh: `python scripts/research/reviewer-final-evidence.py`. Kết quả: **PASS**, 15 cấu hình/75 query, 667 agreement, κ=0,911174, weighted κ=0,936220, P5 5/11/4, các hash đầu vào trước/sau bằng nhau. Đọc lại workbook bằng `openpyxl` ở chế độ read-only: 100 query ID duy nhất, 4 cột chờ reviewer đều trống. `git status` chỉ ra script và thư mục báo cáo mới của nhiệm vụ; thay đổi ngoài phạm vi tồn tại từ trước và không bị chạm. Không build Java/Frontend vì không sửa source; không gọi runtime/API để tránh đo lặp khi capture đã đủ.

## Việc còn chặn kết luận mạnh

1. Người chuyên môn cần duyệt gold P3 từ workbook 100 dòng; sau đó khóa gold mới và tính human-validated accuracy. Không dùng số exploratory hiện tại như accuracy chuyên gia.
2. Cần xác nhận riêng có thể kiểm chứng của A/B về quy trình chấm và công cụ/model/prompt ban đầu. Chỉ 16 capture A còn lưu; model/prompt cho toàn bộ A/B là **UNKNOWN**. Không gán model adjudication cho A/B.
3. Sensitivity chưa quét toàn bộ vector trọng số và dữ liệu TUNING gần trần. Không chọn lại λ từ P5; cần thiết kế tiền đăng ký và dữ liệu lớn hơn nếu muốn tối ưu tham số.
4. P5 gồm truy vấn tổng hợp, một bộ nhãn khai AI-assisted và không có ca riêng HARD budget bị loại; latency chỉ localhost. Cần đánh giá người dùng thực và nhiều nhãn độc lập nếu muốn ngoại suy.
