# Nội dung học thuật để đồng bộ KLTN trước, bài báo sau

## Phương pháp và nguồn nhãn

“Hệ thống tách tập ứng viên thỏa ràng buộc HARD khỏi bước xếp hạng. Đánh giá P4 có 100 truy vấn, 700 cặp query–gia sư và 400 cặp bị loại ở bước HARD. Hai bộ nhãn A/B có 667/700 cặp đồng thuận trước phân xử, Cohen κ=0,9112 và quadratic weighted κ=0,9362. Hai người xác nhận chấm riêng nhưng có thể dùng AI hỗ trợ; không có log ngoài kiểm chứng tính độc lập quy trình. Ba mươi ba bất đồng được Gemini đề xuất nhãn, sau đó Nguyễn Tấn Thịnh đọc và chấp thuận. Bộ P5 gồm 20 truy vấn tổng hợp mới thuộc 10 family và 108 cặp, do người dùng gửi lại một bộ nhãn có AI hỗ trợ bản nháp, reviewer khai là Huỳnh Ngọc Quốc Thái. Không tính kappa P5 vì không có bộ nhãn thứ hai.”

## Sensitivity

“Để kiểm tra độ nhạy không thay đổi cấu hình production, chúng tôi tái dựng offline 15 tổ hợp trên 75 truy vấn TUNING lịch sử P4: trọng số specialty nhân 0,5/1/1,5 và λ rank boost bằng 0/1,5/3/4,5/6. Mỗi điểm cấu trúc được chuẩn hóa lại theo tổng trọng số đang kích hoạt; HARD giữ nguyên. Số thay đổi Top-1 và thứ tự khớp artifact sensitivity trước đó ở 15/15 cấu hình; λ=3, factor=1 khớp ranking production. Trên 58 truy vấn có nhãn liên quan, NDCG@5 của cấu hình production là 0,995140 và Recall@5 là 0,943350. Các metric sử dụng final labels hồi cứu và tập TUNING gần trần, nên không dùng để chứng minh λ=3 tối ưu hay chọn lại λ trên P5.”

## Analyze/Ground

“Trên 100 câu tiếng Việt P3-FIX, Gemini raw khớp đầy đủ ngữ nghĩa 29/100; sau chuẩn hóa Java, Analyze khớp 80/100 và khớp strict 71/100; Ground khớp subject ID 95/100 và level ID 90/100. Bộ tham chiếu được xây bằng quy tắc từ câu truy vấn, chưa được người chấm độc lập duyệt. Do đó các tỷ lệ là kết quả thăm dò so với gold quy tắc, không được diễn giải là độ chính xác trên gold chuyên gia hoặc người dùng thực.”

## B2/B4 và đối chứng

“Trên 20 truy vấn P5, B4 đạt NDCG@5=0,8790, B2=0,8776, BM25=0,9240, RRF=0,9217. B4 thắng B2 ở 5 truy vấn, hòa 11 và thua 4. Chênh lệch định trước B4−B2 là 0,00133454; bootstrap 95% theo family [−0,03633094;0,03260315], p hiệu chỉnh Holm=1. Kết quả không chứng minh B4 vượt B2. Ca Q05-2 cải thiện +0,203292 khi hồ sơ nhãn 2 được đưa lên đầu; ca Q07-1 và Q07-2 cùng giảm −0,131205 khi một hồ sơ nhãn 0 vào Top-5. Đây là phân tích hậu nghiệm trên ranking và nhãn đã khóa, không chứng minh nguyên nhân nhân quả hay khả năng ngoại suy.”

## HARD, thời gian đáp ứng và giới hạn

“P4 ghi 400/700 cặp bị HARD loại và không thấy HARD violation trong 300 kết quả đủ điều kiện đã kiểm tra. P5 có 30 cặp đủ HARD nhưng nhãn 0: đủ điều kiện hình thức không đồng nghĩa đúng chuyên đề. P5 không có cặp bị riêng ngân sách HARD loại, nên phép thử này chưa bao phủ khả năng loại vì ngân sách. Trên localhost, Match P50/P95=1371,5/2368,7 ms; Semantic=1273,5/1891,4 ms; Search V2=103/358,4 ms. Đây là độ trễ request tuần tự trong môi trường phát triển, không đại diện thời gian giao diện hay production.”

## Bảng LaTeX rút gọn

```latex
\begin{tabular}{lrrrr}
\hline
Phương pháp & NDCG@5 & Recall@5 & Precision@5 & MRR@5 \\
\hline
B2 & 0.8776 & 0.9196 & 0.6800 & 0.9250 \\
B4 & 0.8790 & 0.8996 & 0.6600 & 0.9250 \\
BM25 & 0.9240 & 0.9033 & 0.6600 & 1.0000 \\
RRF & 0.9217 & 0.9033 & 0.6600 & 1.0000 \\
\hline
\end{tabular}
```

Các đoạn này là nội dung chuẩn bị, chưa được ghi vào Word hay Overleaf. Khi cập nhật bài, giữ cùng nhãn “exploratory” và provenance; không chuyển kết quả thành claim mạnh hơn.
