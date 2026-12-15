# Tin nhắn, thông báo và buổi học

Tài liệu này hướng dẫn cách dùng các chức năng trao đổi và theo dõi việc học. Chatbot giải thích quy trình, nhưng không đọc hoặc gửi tin nhắn riêng thay người dùng nếu không có công cụ và quyền tương ứng.

## Nhắn tin với người học hoặc gia sư

Student và Tutor có thể bắt đầu hội thoại trực tiếp qua luồng chat, xem danh sách hội thoại và tin nhắn, gửi tin, đánh dấu đã đọc. Hội thoại hỗ trợ chia sẻ tài nguyên và gửi tệp đính kèm theo quy tắc của hệ thống. Trao đổi qua chat không tự tạo hợp đồng hay đăng ký lớp.

## Chuông thông báo hoạt động thế nào?

Người dùng có thể xem thông báo của tài khoản, số chưa đọc, đánh dấu một thông báo hoặc tất cả thông báo là đã đọc. Thông báo giúp dẫn tới sự kiện liên quan; trạng thái và quyền thực sự của hồ sơ, lớp hoặc hợp đồng vẫn được xác định ở chức năng nghiệp vụ tương ứng.

## Xem lịch và nội dung buổi học

Sau khi tham gia lớp hợp lệ, Student xem các buổi học trong lớp và lịch học của mình. Tutor cập nhật chi tiết buổi học, mô tả tài liệu và bài tập theo quyền. Tệp tài liệu/bài tập được tải qua luồng tệp có phân quyền, không nên chia sẻ đường dẫn tải riêng ra ngoài.

## Điểm danh và vào phòng học trực tuyến

Student dùng chức năng điểm danh của buổi học khi đủ điều kiện. Với lớp online, link phòng học của Student được truy xuất qua API riêng theo quyền và trạng thái điểm danh; không nên nhầm việc có link với việc đã điểm danh. Tutor có thao tác ghi nhận sự tham gia riêng. Lớp offline không có nút vào phòng online.

## Nộp bài và nhận đánh giá

Student có thể nộp bài tập dưới dạng nội dung hoặc tệp theo luồng của buổi học, xem bài nộp của mình và chỉnh sửa/xóa khi quy tắc cho phép. Tutor xem bài nộp và chấm, nhận xét theo quyền. Điểm số và nhận xét chỉ có giá trị khi được người dạy lưu qua hệ thống.

## Đánh giá gia sư sau lớp học

Student có API xem trạng thái đánh giá của mình cho lớp, gửi hoặc cập nhật đánh giá khi đủ điều kiện nghiệp vụ. Người xem công khai có thể đọc đánh giá và tóm tắt điểm của gia sư. Chatbot không tự viết đánh giá thay Student và không nên suy ra chất lượng gia sư chỉ từ một bình luận.

<!-- Source references:
- backend/notification-service/src/main/java/iuh/fit/notification_service/controller/ChatController.java
- backend/notification-service/src/main/java/iuh/fit/notification_service/controller/NotificationController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/ClassSessionController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/TutorReviewController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/EnrollmentRequestController.java
-->
