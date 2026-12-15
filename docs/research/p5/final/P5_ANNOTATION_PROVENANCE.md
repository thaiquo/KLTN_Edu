# P5 – Nguồn gốc nhãn và mức độ độc lập

## Bộ nhãn P4-FIX đã khóa

`P4_FINAL_RELEVANCE_LABELS.csv` có 700 cặp duy nhất, nhãn 0/1/2 hợp lệ, SHA-256 `1b656b29fd5afe7b557336e179e8f0e5dd5e9b30a3c9042b49486eab57c481ef`. Có 667 cặp A/B đồng thuận (`AB_AGREEMENT_AI_ASSISTED_REVIEWED`) và 33 cặp bất đồng được chốt bằng đề xuất AI có người duyệt (`AI_ASSISTED_HUMAN_APPROVED`). File đề xuất, workbook đã duyệt và final labels giữ nguyên hash trong manifest P4-FIX; P5 không ghi lại nhãn.

Người A là **Nguyễn Tấn Thịnh**; người B là **Huỳnh Ngọc Quốc Thái**. Người dùng xác nhận A và B chấm riêng, không xem nhãn của nhau trước khi đối chiếu. Mức chứng cứ là **`USER_REPORTED_INDEPENDENT_ANNOTATION`**: đây là xác nhận của người dùng, không phải độc lập đã được kiểm chứng từ log hoặc người giám sát bên ngoài. Cả hai có thể sử dụng công cụ AI để hỗ trợ chấm, đã xem và chấp nhận nhãn của mình. Vì vậy không mô tả đây là hai bộ nhãn hoàn toàn không có AI hỗ trợ, cũng không gộp sự đồng thuận với chứng cứ độc lập về quy trình.

33 cặp bất đồng có nguồn là đề xuất AI và quyết định duyệt của Nguyễn Tấn Thịnh. Người dùng xác nhận đã đọc, kiểm tra và đồng ý toàn bộ 33 đề xuất ngày **05/12/2026**. `2026-12-05T07:50:41.214Z` là **một thời điểm ghi nhận** chung trong manifest; không suy diễn thời điểm duyệt riêng cho từng cặp. Các nhãn này là AI-assisted, human-approved, không phải hai người A/B đạt đồng thuận độc lập.

Mỗi người có 700 nhãn. Tỷ lệ đồng thuận thô trước adjudication là **667/700 = 95,2857%**; Cohen's kappa **0,9112** và quadratic weighted kappa **0,9362** theo báo cáo agreement lịch sử. Các số này chỉ phản ánh hai bộ nhãn A/B có AI hỗ trợ và xác nhận quy trình từ người dùng; không chứng minh độ đúng khách quan của nhãn. Bộ TEST P2 cũ đã được quan sát trong P3/P4, không gọi là blind holdout.

## Bộ P5 mới

20 truy vấn/10 family do Agent soạn. Workbook gốc `P5_HOLDOUT_LABEL_REVIEW.xlsx` có 108 nhãn trống khi khóa giao thức; bản này được giữ để kiểm tra thứ tự trước/sau. Người dùng đã gửi workbook hoàn thành `P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx`, SHA-256 `36048ee2171c438b44e36fdf5cfcc9142793b4e4e506373244e27b736876baf1`, và nói đã đánh nhãn xong. Đối chiếu xác nhận đủ **108/108 cặp duy nhất**, các cột query/hồ sơ B:L không đổi, nhãn 0/1/2 gồm **30/56/22**, mọi hàng có lý do, reviewer, thời gian và khai báo AI. File `P5_FINAL_HOLDOUT_LABELS.csv` là bản CSV trích nguyên nhãn và provenance; không sửa câu chữ lý do hay nhãn.

Workbook ghi **Huỳnh Ngọc Quốc Thái** là reviewer cho 108/108 hàng và `Yes - assisted initial draft` ở cột `aiToolUse`. Mốc `2026-12-05T15:25:00+07:00` lặp lại ở cả 108 hàng: ghi là **thời gian workbook khai báo chung**, không coi là 108 sự kiện duyệt được quan sát riêng. Mức chứng cứ là `USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED`: người dùng cung cấp file đã hoàn tất và workbook khai reviewer; không có log xác minh độc lập thao tác duyệt từng hàng. Không gọi AI là người chấm thứ hai của P5, không gộp với hai bộ A/B của P2/P4, và không tính Cohen's kappa cho P5 vì chỉ có một bộ nhãn.

Giao thức yêu cầu người chấm không xem score/rank. Workbook không chứa score/rank; hiện chưa có log bên ngoài xác minh người chấm đã tránh xem ranking. Các kết quả P5 vì vậy là kiểm định trên **nhãn do người dùng gửi, có AI hỗ trợ và reviewer được khai**, với giới hạn quy trình nêu rõ. `P5_LABEL_SUBMISSION_VALIDATION.json` khóa hash và kiểm tra cấu trúc; không khẳng định chất lượng chuyên môn của từng lý do chỉ từ kiểm tra tự động.

Nếu cần tăng độ tin cậy của mô tả A/B trong bài báo, lấy xác nhận riêng của từng người về quá trình chấm, mức hỗ trợ AI và thời điểm trao đổi nhãn; đây là chứng cứ bổ sung, không sửa hồi tố dữ liệu nhãn.

**Mẫu xác nhận ngắn, tùy chọn:** “Tôi [họ tên] xác nhận đã xem và chấp nhận 700 nhãn A/B của mình; trong lúc gán nhãn tôi không xem nhãn của người còn lại. Công cụ AI tôi dùng (nếu có): [mô tả hoặc không nhớ]. Thời điểm tôi được xem nhãn người còn lại: [mốc hoặc không nhớ]. Ngày xác nhận: […].” Hai người tự điền riêng; không điền hộ hoặc suy diễn câu trả lời.
