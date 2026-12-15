# P3-FIX – Điều kiện chuyển P4

**Trạng thái: KỸ THUẬT P3-FIX ĐÃ KIỂM CHỨNG, NGHIÊN CỨU P4 CHƯA ĐỦ GATE NHÃN.**

| Gate | Kết quả | Điều kiện |
| --- | --- | --- |
| Analyze/Ground 100 P2 queries | 100/100 Analyze, 100/100 Ground | Bổ sung nếu thiếu; không suy rộng khi thiếu. |
| Raw Gemini vs Java vs Ground | 100 raw rows; metrics ba lớp riêng | Giữ provider model/prompt/source provenance khi công bố. |
| Mode/lịch và catalog | teachingMode 100/100, schedule mode 100/100, subject/level ID 95/90 trên 100 | Người dùng vẫn xác nhận mode/constraints trong Review; catalog thật sự mơ hồ phải hỏi. |
| Phủ định explanation/scoring | Tutor 920033 boost 0, reason không khẳng định sai true | Đánh giá rộng hơn trước khi công bố ranking; version scoring mới. |
| Frontend E2E | PASS | Cần PASS API thật và Review/Match mới khóa kỹ thuật. |
| Gold extraction | 100 rule-draft, chưa human adjudicated | Người độc lập xác minh gold hoặc ghi rõ exploratory. |
| Ranking labels | A/B và adjudication P2 chưa đủ nhãn người xác minh | Hoàn tất provenance người chấm, adjudication, split/holdout mới; không dùng AI labels thay người. |
| Test holdout | TEST P3 đã được xem trước khi fix | Không gọi TEST P3 là holdout độc lập; tạo holdout mới không trùng ý định trước P4 confirmatory. |

P4 có thể dùng P3-FIX để thiết kế/thử nghiệm kỹ thuật, nhưng chưa được tuyên bố kết quả nghiên cứu độc lập hoặc NDCG người đánh giá cho tới khi qua các gate dữ liệu ở trên. Không chạy lại benchmark P4/P5 lịch sử.
