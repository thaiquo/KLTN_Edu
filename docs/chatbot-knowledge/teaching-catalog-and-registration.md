# Danh mục giảng dạy và đăng ký môn

Danh mục môn và trình độ được hệ thống cung cấp động. Không nên dựa vào một danh sách môn cố định được ghi trong câu trả lời của chatbot.

## Môn học và trình độ lấy từ đâu?

Danh mục giảng dạy gồm loại chương trình, cấp học, nhóm/danh mục, môn học và cấp độ. Giao diện đọc các lựa chọn từ API danh mục. Một môn mới chỉ trở thành lựa chọn chính thức sau khi được người có quyền duyệt và thêm vào danh mục.

## Gia sư đăng ký môn giảng dạy thế nào?

Gia sư chọn môn và cấp độ muốn dạy, gửi đăng ký kèm thông tin hoặc minh chứng theo biểu mẫu hiện tại. Gia sư có thể xem các đăng ký của mình. Gửi đăng ký không có nghĩa là đã được phép dạy môn đó: đăng ký còn được Staff hoặc Admin xem xét và chấp thuận/từ chối.

## Nếu không tìm thấy môn muốn dạy?

Gia sư có thể gửi đề xuất môn mới cùng cấp độ và ghi chú. Đề xuất có trạng thái chờ xử lý; gia sư xem được đề xuất của mình. Admin kiểm tra đề xuất, có thể chấp thuận để thêm môn/cấp độ vào danh mục hoặc từ chối kèm lý do. Đề xuất môn và đăng ký quyền dạy là hai bước khác nhau.

## Đề xuất trùng tên có được duyệt không?

Khi Admin duyệt, hệ thống kiểm tra tên môn đã tồn tại trong cùng danh mục và từ chối tạo bản trùng theo kiểm tra hiện tại. Điều này không thay thế việc người duyệt xem xét các tên gần nghĩa hoặc khác cách viết. Chatbot không tự duyệt môn và không quyết định quyền giảng dạy.

## Ai có quyền thay đổi danh mục?

Tutor có thể gửi đề xuất và đăng ký giảng dạy theo vai trò của mình. Staff/Admin có quyền xử lý đăng ký giảng dạy. Quyền duyệt đề xuất môn mới thuộc Admin. Thông tin được công khai trong danh mục phải qua API và quyền phù hợp.

<!-- Source references:
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/TeachingCatalogController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/TutorSubjectRegistrationController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/AdminTutorSubjectRegistrationController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/controller/CatalogSubjectSuggestionController.java
- backend/learning-service/src/main/java/iuh/fit/learning_service/service/CatalogSubjectSuggestionService.java
-->
