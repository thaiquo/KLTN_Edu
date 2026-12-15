# Tìm kiếm và AI Matching

Tài liệu này dùng cho câu hỏi của Guest về tìm gia sư, tìm lớp và AI Matching trên EduConnect.

## Tìm kiếm thủ công là gì?

Tìm kiếm thủ công là cách người dùng tự dùng bộ lọc để xem Tutor hoặc lớp học công khai.

Tùy từng trang, người dùng có thể lọc theo các thông tin như:

- từ khóa;
- môn học hoặc cấp độ;
- hình thức học online/offline;
- khu vực học offline;
- học phí hoặc ngân sách;
- lịch học hoặc ngày rảnh;
- đánh giá hoặc kinh nghiệm nếu trang hỗ trợ.

Kết quả tìm kiếm công khai không hiển thị các dữ liệu riêng tư như link phòng học, email Tutor hoặc thông tin xét duyệt nội bộ.

## AI Matching là gì?

AI Matching là chức năng hỗ trợ Student tìm Tutor hoặc lớp học phù hợp hơn với nhu cầu đã cung cấp. Student nhập nhu cầu học tập, hệ thống phân tích thông tin đó, đối chiếu với dữ liệu công khai và xếp hạng các lựa chọn phù hợp.

AI Matching là gợi ý hỗ trợ lựa chọn. Nó không đảm bảo kết quả học tập và không thay người dùng quyết định.

## AI Matching thường dùng thông tin gì?

Ở mức người dùng, AI Matching có thể dùng các thông tin như:

- môn học;
- cấp độ;
- hình thức học;
- ngân sách;
- khu vực nếu học offline;
- lịch học mong muốn;
- mục tiêu học tập;
- chủ đề yếu hoặc nội dung muốn cải thiện;
- mong muốn về Tutor hoặc lớp học.

Hệ thống vẫn phải giữ các điều kiện bắt buộc như Tutor đã được duyệt, lớp còn công khai/hợp lệ, môn và cấp độ phù hợp, lịch và ngân sách phù hợp theo dữ liệu hiện có.

Với tìm kiếm trực tiếp có nêu khu vực, hệ thống chuẩn hóa địa điểm rồi lọc theo mã tỉnh/thành và có thể thêm phường/xã. Các lớp cũ chỉ có địa chỉ dạng văn bản có thể chưa xuất hiện trong kết quả lọc khu vực cho đến khi gia sư cập nhật mã vị trí của lớp. Hãy kiểm tra địa chỉ cụ thể trên thẻ lớp trước khi gửi yêu cầu tham gia.

## AI Matching khác tìm kiếm thủ công thế nào?

Tìm kiếm thủ công dựa trên bộ lọc do người dùng chọn trực tiếp.

AI Matching cho phép Student mô tả nhu cầu tự nhiên hơn. Hệ thống phân tích mô tả đó, chuẩn hóa thông tin cần thiết và trả về danh sách được xếp hạng kèm lý do phù hợp nếu luồng hiện tại hỗ trợ.

Hai luồng này độc lập. Dùng AI Matching không có nghĩa là bộ lọc thủ công bị thay đổi.

## Guest có dùng AI Matching không?

Guest có thể hỏi trợ lý EduConnect để nhận gợi ý gia sư hoặc lớp học công khai bằng AI Matching. Nếu thiếu môn học, trình độ hoặc hình thức học, trợ lý có thể hỏi bổ sung. Kết quả được lấy từ dịch vụ matching và dữ liệu hiện tại, không phải câu trả lời tự bịa của mô hình ngôn ngữ. Để gửi yêu cầu học, tham gia lớp hoặc xem dữ liệu cá nhân, người dùng phải đăng nhập bằng vai trò phù hợp.

Các thao tác gắn với tài khoản, dữ liệu cá nhân hoặc quan hệ học tập yêu cầu đăng nhập và quyền phù hợp.

## AI Matching không làm gì?

AI Matching không:

- tự duyệt Tutor;
- tự tạo hợp đồng;
- tự thanh toán hoặc giải ngân;
- tự phân xử khiếu nại;
- bỏ qua điều kiện kinh doanh bắt buộc;
- bịa ra Tutor, lớp học, lịch học hoặc kết quả matching không có trong hệ thống.

<!-- Source references:
- docs/AI_MATCHING.md
- docs/BUSINESS_RULES.md
- docs/IMPLEMENTATION_STATUS.md
- docs/API.md
- backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/service/ChatTutorMatchingAdapter.java
- backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/service/ChatClassMatchingAdapter.java
- backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/service/RoleToolAuthorizer.java
-->
