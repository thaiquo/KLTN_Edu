# P4 – Kiểm tra annotation A/B

**LABEL_GATE_BLOCKED.** Hai file reviewed có BOM UTF-8, mỗi file 700 cặp duy nhất, đúng tập candidate snapshot 100 query × 7 tutor. Tất cả nhãn thuộc {0,1,2}; 700/700 evidenceNote mỗi file không trống; cột bằng chứng và snapshot hash khớp mẫu đã đóng băng. HARD-violating pairs đều có nhãn 0. Ba cặp được xem thủ công ở P2-Q01-1, P2-Q05-1 và P2-Q10-3 có ghi chú tương ứng bằng chứng snapshot; chưa kiểm chứng ngữ nghĩa toàn bộ 1.400 ghi chú.

| File | 0 | 1 | 2 |
| --- | ---: | ---: | ---: |
| A | 400 | 266 | 34 |
| B | 413 | 237 | 50 |

Agreement 667/700 = 95.2857%; Cohen κ=0.9112, quadratic weighted κ=0.9362. Đây là **mô tả sự giống nhau của hai file**, chưa phải xác nhận hai người chấm độc lập. [Ma trận 3×3 và agreement theo family/split](P4_ANNOTATION_AUDIT.json).

Nguồn provenance người dùng nêu: Nguyễn Tấn Thịnh (A) và Huỳnh Ngọc Quốc Thái (B) có thể dùng công cụ AI và đã xem/chấp nhận bản chấm. Trong gói file hiện tại không có handoff log có ký nhận, thời điểm, rubric version, hoặc bằng chứng quá trình chấm độc lập. Vì vậy trạng thái là USER_REPORTED_AI_ASSISTED_HUMAN_REVIEW, **HUMAN_INDEPENDENT_ANNOTATION chưa xác minh**.

Adjudication.csv có 700 cặp nhưng cả 700 finalLabel, rationale và adjudicator đều trống. 667 cặp A/B đồng thuận có thể giữ nguyên sau khi gate được phê chuẩn; 33 bất đồng chưa có quyết định hợp lệ nằm trong [danh sách cần phân xử](P4_DISAGREEMENTS_NEED_ADJUDICATION.csv). Không tạo P4_FINAL_RELEVANCE_LABELS.csv và không tự điền nhãn.
