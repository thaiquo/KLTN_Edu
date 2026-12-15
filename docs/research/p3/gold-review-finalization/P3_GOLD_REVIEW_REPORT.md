# Rà soát Gold P3 trước phê duyệt chính thức

Ngày đối chiếu: 05/12/2026. **Người dùng Nguyễn Tấn Thịnh đã xem và xác nhận hướng xây dựng tập Gold**, đồng thời góp ý rà lại Spring Boot, TOEIC, chủ đề, max-only budget và HARD/SOFT; không yêu cầu dựng lại tập dữ liệu. Audit không thấy vấn đề cần gắn cờ ở 75 dòng, còn 25 dòng nằm trong danh sách cần xem xét. Đây là xác nhận chung có giá trị về nội dung, **không nên mô tả là người dùng chưa xem hoặc chưa xác nhận**.

**Trạng thái Gold FINAL và accuracy human-validated: BLOCKED.** Cùng phản hồi đó, người dùng yêu cầu rà soát các ca chưa rõ *trước khi phê duyệt chính thức*. Workbook gốc `docs/research/reviewer-response-final/P3_GOLD_HUMAN_REVIEW.xlsx` có 100 query ID duy nhất nhưng các ô quyết định/chỉnh sửa/người duyệt/thời điểm ở từng dòng còn trống. Số quyết định theo dòng được ghi trong workbook là **0/100**; số dòng PENDING trong workbook là **100/100**. Hai con số này mô tả trạng thái **ghi nhận quyết định theo dòng**, không phủ nhận xác nhận chung của người dùng.

## Đầu vào và phép kiểm tra

- Gold gốc `P3_GOLD_REFERENCE.json` vẫn mang `RULE_DRAFT_NOT_HUMAN_ADJUDICATED`; 100 query, 20 family × 5, chia 75 TUNING/25 TEST. Văn bản trong workbook, Gold và `P2_QUERIES.json` khớp 100/100. Mỗi family có cùng một topic Gold và topic xuất hiện nguyên văn trong từng query.
- 60 query ghi “ngân sách không quá”: Gold `min=null`, có `max`, `target=null`, budget HARD. 40 query ghi “mong muốn khoảng”: Gold chỉ có `target`, budget SOFT. Lịch HARD/SOFT tương ứng “chỉ học được”/“ưu tiên học” ở 100/100. **Không sửa các trường này.**
- Phản hồi Analyze/Ground P3-FIX đã lưu đủ 100 query; không gọi lại Gemini và không sửa source. Mã catalog có `TOEIC_650`/`TOEIC_750` với tên “650+”/“750+”; `PROJECT_MENTORING` được catalog gọi “Hướng dẫn dự án” thuộc `COACHING_LEVEL`. Catalog là bối cảnh grounding, không tự quyết định ý nghĩa câu học viên.

## Danh sách cần người duyệt xem xét

Chi tiết **25 dòng**, gồm query gốc, Gold hiện tại, Analyze quan sát, phương án đề xuất và lý do nằm tại `P3_GOLD_REVIEW_CASES.csv` và sheet **Cases to Review** của `P3_GOLD_REVIEW_PENDING.xlsx`. Tất cả vẫn `PENDING`.

| Nhóm | Dòng | Điều cần quyết định |
|---|---:|---|
| Spring Boot `P2-Q19-1..5` | 5 | “làm dự án” là mức hướng dẫn trong catalog hay mục tiêu học tập? Đề xuất hai cách diễn giải, người duyệt chọn; không áp dụng tự động. |
| TOEIC `P2-Q14-1..5`, `P2-Q15-1..5` | 10 | Giữ raw “mục tiêu 650/750” đúng câu; nếu dùng catalog thì ghi mã `TOEIC_650/750` riêng, không biến raw thành “650+/750+”. |
| Chủ đề `P2-Q04-1..5`, `P2-Q16-1..5` | 10 | Gold giữ đầy đủ “luyện đề… lời giải hình học” và “qua mini project”; Analyze đã rút còn “hình học” hoặc các khái niệm OOP riêng. |

Trong 25 dòng có thêm mismatch topic ở 5 query TOEIC Q15 và 4 query Spring Boot Q19; tổng **19** query lệch phép so topic đã lưu. Việc một chuỗi bị tách thành nhiều topic không tự làm Gold sai; cần xem ý nghĩa đầy đủ. Không sửa Gold để khớp với Analyze. Các 75 dòng còn lại cũng cần người duyệt chấp nhận từng dòng trước khi chốt toàn bộ.

## Sai lệch hệ thống và giới hạn metric cũ

Trong 60 query Gold chỉ có giá tối đa, Analyze tự thêm `budget.target` ở **59** query và Ground giữ nguyên trường đó. Đây là sai lệch output so với Gold max-only, không phải lý do thêm target vào Gold. `scripts/research/p3-fix-metrics.mjs` bỏ qua phép chấm `budgetTarget` khi Gold có max, nên số `budgetTarget=40/40` trong báo cáo cũ chỉ bao phủ 40 query target-only. Con số `budgetPreserved=100/100` của Ground chỉ nói Ground giữ dữ liệu Analyze, **không** chứng minh ngân sách đúng.

Ground subject ID sai 5/100 ở toàn bộ nhóm Java cho người mới Q16; level ID sai 10/100 gồm Q16 (5) và Spring Boot Q19 (5). Trong Q19, Analyze để `levelHint=null`; đây là quan sát hệ thống, **không** phải lý do tự xóa `levelHint` của Gold. Người duyệt cần quyết định ý nghĩa “làm dự án” trước khi tính metric chính thức.

Theo chính sách tính cũ trên gold quy tắc, Analyze normalized full=80/100, strict=71/100. Một phép **chẩn đoán thăm dò** bổ sung kiểm tra cả target tự sinh trong 60 query max-only cho kết quả full=32/100, strict=29/100. Chênh lệch do thay quy tắc tính metric, không phải thay Gold hay chạy lại model. Cả hai bộ số **không phải accuracy human-validated**. Bảng chỉ số và nguồn nằm trong `P3_EXPLORATORY_METRIC_TABLE.csv`.

## Quy tắc chốt

Workbook mới có sheet `START HERE` ghi nhận xác nhận chung, `Gold Review` (100 dòng) và `Cases to Review` (25 dòng). Người duyệt điền trên `Gold Review`: `APPROVE_AS_IS` nếu giữ Gold; hoặc JSON trường cần sửa cùng `APPROVE_CORRECTION`; thêm tên và thời điểm duyệt thực tế. Các ô quyết định theo dòng hiện trống. Theo yêu cầu hiện hành chỉ áp dụng quyết định được ghi trong workbook, cần hoàn tất các quyết định đó trước khi tạo Gold FINAL version riêng, hash SHA-256 và tính lại accuracy từng trường/tổng thể. Bản Gold/metric lịch sử tiếp tục được giữ nguyên.

## Phạm vi và kiểm thử

`python scripts/research/p3-gold-review-audit.py` PASS: 100 ID duy nhất, nguồn văn bản khớp, 20 family nhất quán, 60/40 ngân sách, 100/100 HARD/SOFT đúng câu, 25 ca được gắn cờ, 59 sai lệch target, hash đầu vào trước/sau bằng nhau. Workbook đầu ra đọc lại được với 3 sheet, 100 dòng review đều PENDING, 25 ca gắn cờ đều PENDING, các ô duyệt vẫn trống. Không tạo Gold FINAL, không tính metric chính thức, không sửa Word/Overleaf.
