# Nội dung dự thảo mục 4.5 KLTN — chờ Gold P3 được duyệt

## 4.5.1. Thiết kế đánh giá

“Tập tham chiếu P3 gồm 100 truy vấn tiếng Việt thuộc 20 nhóm nhu cầu, mỗi nhóm có năm biến thể. Gold ban đầu được dựng theo quy tắc từ câu yêu cầu, tách các trường môn, cấp độ, lịch, ngân sách, chủ đề và mức ràng buộc HARD/SOFT. Khi đối chiếu, chúng tôi giữ nguyên ngữ nghĩa câu gốc: yêu cầu chỉ nêu mức học phí tối đa không có `budget.target`; mục tiêu TOEIC 650/750 được giữ như giá trị người học nêu, còn tên mức 650+/750+ của catalog được xem là ánh xạ nghiệp vụ riêng. Các câu Spring Boot có cụm ‘làm dự án’ được đưa vào danh sách người duyệt phân xử do có thể chỉ mục tiêu hoặc mức hướng dẫn.”

## 4.5.2. Kết quả hiện có, chỉ mang tính thăm dò

“Trên Gold quy tắc **chưa được người duyệt chốt**, báo cáo P3-FIX cũ ghi raw Gemini full 29/100, Analyze sau Java full 80/100 và strict 71/100; Ground subject ID 95/100, level ID 90/100 so với catalog metadata. Phép tính cũ loại `budgetTarget` khỏi đánh giá ở các câu Gold chỉ có max. Kiểm tra lại 60 câu max-only phát hiện Analyze tự thêm target ở 59 câu; nếu chấm cả trường đó, full/strict còn 32/100 và 29/100. Đây là chẩn đoán theo Gold quy tắc với chính sách metric khác, không phải accuracy người duyệt hoặc một lần chạy Gemini mới. Ground giữ ngân sách Analyze ở 100/100 câu, kể cả các target tự sinh; preservation không đồng nghĩa chính xác.”

## 4.5.3. Giới hạn và điều kiện cập nhật

“Người dùng Nguyễn Tấn Thịnh đã xem và xác nhận hướng xây dựng Gold P3, đồng thời chỉ ra các nhóm Spring Boot, TOEIC và chủ đề cần rà soát trước phê duyệt chính thức. Trong 100 dòng, audit chưa thấy vấn đề cần gắn cờ ở 75 dòng và đưa 25 dòng vào danh sách xem xét; quyết định theo từng dòng chưa được ghi trong workbook. Vì vậy chưa công bố accuracy chính thức của Analyze/Ground theo Gold đã khóa. Sau khi hoàn tất quyết định, nhóm sẽ khóa Gold FINAL và hash, tính lại từng trường và tổng thể trên response đã lưu, đồng thời giữ các trường hợp hệ thống sai trong error analysis. Không chỉnh Gold để tăng metric.”

**Lưu ý biên tập:** Đây là văn bản chuẩn bị để cập nhật Word sau khi Gold FINAL tồn tại. Không đưa các số exploratory vào phần kết luận như kết quả đã được người chấm xác nhận; chưa sửa Word hay Overleaf trong nhiệm vụ này.
