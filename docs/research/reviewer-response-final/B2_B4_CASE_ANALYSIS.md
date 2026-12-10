# B2 so với B4 trên P5: phân tích từng truy vấn

Dùng ranking và 108 nhãn đã khóa. Δ = NDCG@5(B4) − NDCG@5(B2). Thắng/hòa/thua = 5/11/4; không tái chạy API.

| Query | Family | Δ NDCG@5 | Kết quả | Top-5 B2 (alias:nhãn) | Top-5 B4 (alias:nhãn) | BM25 Top-1 | RRF Top-1 |
|---|---|---:|---|---|---|---|---|
| P5H-Q01-1 | P5H-F01 | +0.000000 | HÒA | P5-T025:2, P5-T023:2, P5-T001:1, P5-T003:1, P5-T002:0 | P5-T025:2, P5-T023:2, P5-T001:1, P5-T026:1, P5-T024:0 | P5-T025 | P5-T001 |
| P5H-Q01-2 | P5H-F01 | +0.042165 | THẮNG | P5-T025:2, P5-T001:1, P5-T023:2, P5-T027:1, P5-T003:1 | P5-T025:2, P5-T023:2, P5-T001:1, P5-T027:1, P5-T026:1 | P5-T023 | P5-T025 |
| P5H-Q02-1 | P5H-F02 | +0.000000 | HÒA | P5-T030:2, P5-T028:1, P5-T029:0 | P5-T030:2, P5-T028:1, P5-T029:0 | P5-T030 | P5-T030 |
| P5H-Q02-2 | P5H-F02 | +0.000000 | HÒA | P5-T030:2, P5-T029:0, P5-T028:1 | P5-T030:2, P5-T029:0, P5-T028:1 | P5-T030 | P5-T030 |
| P5H-Q03-1 | P5H-F03 | -0.024379 | THUA | P5-T032:2, P5-T007:0, P5-T033:1, P5-T009:2, P5-T006:0 | P5-T032:2, P5-T007:0, P5-T033:1, P5-T019:0, P5-T009:2 | P5-T032 | P5-T032 |
| P5H-Q03-2 | P5H-F03 | +0.048557 | THẮNG | P5-T031:0, P5-T033:1, P5-T032:2, P5-T007:0, P5-T006:0 | P5-T007:0, P5-T032:2, P5-T033:1, P5-T031:0, P5-T019:0 | P5-T032 | P5-T032 |
| P5H-Q04-1 | P5H-F04 | +0.000000 | HÒA | P5-T035:2, P5-T018:1, P5-T034:1, P5-T004:1, P5-T002:1 | P5-T035:2, P5-T018:1, P5-T034:1, P5-T002:1, P5-T004:1 | P5-T035 | P5-T035 |
| P5H-Q04-2 | P5H-F04 | +0.000000 | HÒA | P5-T035:2, P5-T004:1, P5-T034:1, P5-T002:1, P5-T018:1 | P5-T035:2, P5-T002:1, P5-T004:1, P5-T034:1, P5-T018:1 | P5-T035 | P5-T035 |
| P5H-Q05-1 | P5H-F05 | +0.000000 | HÒA | P5-T005:1, P5-T036:0, P5-T037:2 | P5-T005:1, P5-T036:0, P5-T037:2 | P5-T037 | P5-T037 |
| P5H-Q05-2 | P5H-F05 | +0.203292 | THẮNG | P5-T005:1, P5-T037:2, P5-T036:0 | P5-T037:2, P5-T005:1, P5-T036:0 | P5-T037 | P5-T037 |
| P5H-Q06-1 | P5H-F06 | +0.000000 | HÒA | P5-T008:2, P5-T039:2, P5-T038:0, P5-T020:1, P5-T007:1 | P5-T008:2, P5-T039:2, P5-T038:0, P5-T007:1, P5-T020:1 | P5-T039 | P5-T007 |
| P5H-Q06-2 | P5H-F06 | -0.064490 | THUA | P5-T038:0, P5-T008:2, P5-T039:2, P5-T007:1, P5-T020:1 | P5-T038:0, P5-T007:1, P5-T008:2, P5-T039:2, P5-T020:1 | P5-T039 | P5-T008 |
| P5H-Q07-1 | P5H-F07 | -0.131205 | THUA | P5-T040:1, P5-T010:1, P5-T011:1, P5-T022:1, P5-T016:1 | P5-T040:1, P5-T010:1, P5-T011:1, P5-T016:1, P5-T041:0 | P5-T010 | P5-T010 |
| P5H-Q07-2 | P5H-F07 | -0.131205 | THUA | P5-T011:1, P5-T010:1, P5-T040:1, P5-T022:1, P5-T016:1 | P5-T011:1, P5-T010:1, P5-T040:1, P5-T016:1, P5-T041:0 | P5-T040 | P5-T010 |
| P5H-Q08-1 | P5H-F08 | +0.000000 | HÒA | P5-T043:2, P5-T014:1, P5-T013:1, P5-T022:0, P5-T042:0 | P5-T043:2, P5-T014:1, P5-T013:1, P5-T042:0, P5-T022:0 | P5-T043 | P5-T014 |
| P5H-Q08-2 | P5H-F08 | +0.000000 | HÒA | P5-T043:2, P5-T014:1, P5-T013:1, P5-T022:0, P5-T042:0 | P5-T043:2, P5-T014:1, P5-T013:1, P5-T022:0, P5-T042:0 | P5-T043 | P5-T043 |
| P5H-Q09-1 | P5H-F09 | +0.063390 | THẮNG | P5-T011:0, P5-T044:1, P5-T021:2, P5-T012:1 | P5-T011:0, P5-T021:2, P5-T044:1, P5-T012:1 | P5-T044 | P5-T021 |
| P5H-Q09-2 | P5H-F09 | +0.000000 | HÒA | P5-T044:1, P5-T021:2, P5-T012:1, P5-T011:0 | P5-T044:1, P5-T021:2, P5-T012:1, P5-T011:0 | P5-T021 | P5-T021 |
| P5H-Q10-1 | P5H-F10 | +0.000000 | HÒA | P5-T012:1, P5-T021:1, P5-T045:1, P5-T015:0, P5-T014:0 | P5-T045:1, P5-T021:1, P5-T012:1, P5-T015:0, P5-T014:0 | P5-T045 | P5-T045 |
| P5H-Q10-2 | P5H-F10 | +0.020566 | THẮNG | P5-T045:1, P5-T015:0, P5-T021:1, P5-T014:0, P5-T012:1 | P5-T045:1, P5-T015:0, P5-T012:1, P5-T021:1, P5-T014:0 | P5-T045 | P5-T045 |

## Bằng chứng cho các ca thay đổi

Điểm B2 dưới đây tái dựng đúng công thức evaluator P5: `rawScore − semantic.normalizedSignal`; điểm B4 là `rawScore + rankBoost`. `specialty` là criterion trong response. Mô tả hồ sơ/nhãn là bằng chứng trực tiếp; giải thích nguyên nhân tăng/giảm là diễn giải hậu nghiệm.

### P5H-Q01-2: B4 thắng (Δ=+0.042165)
B2 Top-5: P5-T025, P5-T001, P5-T023, P5-T027, P5-T003. B4 Top-5: P5-T025, P5-T023, P5-T001, P5-T027, P5-T026. BM25: P5-T023, P5-T025, P5-T026, P5-T002, P5-T017. RRF: P5-T025, P5-T023, P5-T001, P5-T026, P5-T017.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T025 | 2 | 84.573 | 87.240 | 0.7443 | 0.8889 | 1.7778 | Hồ sơ: Có giáo án về khoảng cách điểm đến mặt phẳng, thể tích và tọa độ Oxyz. Nhận lịch tối thứ 3 và thứ 5, không nhận tối thứ 2.; nhãn: Phù hợp cao: có giáo án về thể tích, tọa độ Oxyz lớp 12 và giải bài từng bước chọn hệ trục. |
| P5-T001 | 1 | 82.860 | 85.193 | 0.7069 | 0.7778 | 1.5556 | Hồ sơ: Chuyên củng cố Toán lớp 12 phần hình học không gian, vector, khoảng cách và góc. Phù hợp học sinh cần dựng hình chậm, phân tích từng bước và luyện bài vận dụng.; nhãn: Phù hợp một phần: chuyên hình học không gian và vector lớp 12 từng bước, nhưng chưa nêu rõ phần thể tích với hệ tọa độ Oxyz. |
| P5-T023 | 2 | 82.860 | 85.860 | 0.7117 | 1 | 2 | Hồ sơ: Hình học không gian lớp 12: dựng hình chóp, lăng trụ, xác định góc và khoảng cách; kiểm tra lời giải bằng vector và bộ bài tập phân tầng.; nhãn: Phù hợp cao: dạy hình học không gian lớp 12 (dựng hình chóp, lăng trụ) trước khi chuyển sang tọa độ và vector. |
| P5-T027 | 1 | 82.860 | 83.860 | 0.6972 | 0.3333 | 0.6666 | Hồ sơ: Có tài liệu hướng dẫn vector và hình không gian lớp 12. Chưa có bằng chứng về số năm kinh nghiệm cá nhân; cần hỏi thêm, không suy diễn thành không có năng lực.; nhãn: Phù hợp một phần: có tài liệu vector và hình không gian lớp 12 nhưng hồ sơ chưa xác minh số năm kinh nghiệm. |
| P5-T003 | 1 | 81.560 | 81.893 | 0.6574 | 0.1111 | 0.2222 | Hồ sơ: Ôn thi THPT Quốc gia môn Toán theo lộ trình nâng cao, tập trung phân tích đề, chiến thuật thời gian và bài vận dụng có nhiều bước suy luận.; nhãn: Phù hợp một phần: ôn thi THPT Toán lớp 12 nâng cao tổng hợp, chưa có minh chứng chuyên sâu về thể tích Oxyz. |
| P5-T026 | 1 | 80.840 | 82.840 | 0.6695 | 0.6667 | 1.3334 | Hồ sơ: Hướng dẫn dựng hình, chứng minh vuông góc và giải bài vận dụng hình học không gian lớp 12. Học phí tối thiểu 320000 đồng mỗi buổi.; nhãn: Phù hợp một phần: dạy hình học không gian nâng cao lớp 12, nhưng thiên về dựng hình/chứng minh vuông góc hơn là phương pháp tọa độ Oxyz. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q03-1: B4 thua (Δ=-0.024379)
B2 Top-5: P5-T032, P5-T007, P5-T033, P5-T009, P5-T006. B4 Top-5: P5-T032, P5-T007, P5-T033, P5-T019, P5-T009. BM25: P5-T032, P5-T033, P5-T031, P5-T006, P5-T009. RRF: P5-T032, P5-T009, P5-T019, P5-T006, P5-T033.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T032 | 2 | 95.120 | 98.120 | 0.9364 | 1 | 2 | Hồ sơ: Phản hồi bản nháp về cấu trúc đoạn, coherence và lỗi ngữ pháp; bằng chứng chuyên môn tập trung vào kỹ năng viết.; nhãn: Phù hợp cao: chuyên phản hồi bản nháp viết tiếng Anh lớp 11–12 về cấu trúc đoạn, mạch liên kết (coherence) thay vì chỉ sửa lỗi lẻ. |
| P5-T007 | 0 | 84.140 | 86.140 | 0.7509 | 0.6667 | 1.3334 | Hồ sơ: Tiếng Anh ứng dụng kết hợp luyện nghe nói và từ vựng.; nhãn: Không phù hợp: chuyên TOEIC và nghe nói tiếng Anh ứng dụng, không đáp ứng nhu cầu sửa bản nháp viết học thuật. |
| P5-T033 | 1 | 84.140 | 85.640 | 0.7482 | 0.5 | 1 | Hồ sơ: Có nhắc reading, writing và speaking trong tài liệu ôn tập, nhưng hoạt động chính là flashcard và bài tập ngữ pháp; chưa có bằng chứng dạy viết/nói chuyên sâu.; nhãn: Phù hợp một phần: dạy từ vựng/ngữ pháp lớp 12, hồ sơ nêu rõ chưa có bằng chứng dạy viết chuyên sâu. |
| P5-T009 | 2 | 81.700 | 82.700 | 0.7055 | 0.3333 | 0.6666 | Hồ sơ: Academic English cho học sinh THPT và học vien cần nền tảng.; nhãn: Phù hợp cao: dạy Academic English cho THPT và sửa bài Writing chi tiết về phát triển ý và coherence. |
| P5-T006 | 0 | 81.700 | 81.700 | 0.7 | 0 | 0 | Hồ sơ: Ngữ pháp và giao tiếp tiếng Anh cho học sinh phổ thông.; nhãn: Không phù hợp: chỉ dạy giao tiếp tình huống, phát âm và ngữ pháp phổ thông. |
| P5-T019 | 0 | 81.700 | 84.200 | 0.7137 | 0.8333 | 1.6666 | Hồ sơ: Tiếng Anh giao tiếp và ngữ pháp căn bản.; nhãn: Không phù hợp: chỉ dạy TOEIC và tiếng Anh giao tiếp, ngữ pháp căn bản. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q03-2: B4 thắng (Δ=+0.048557)
B2 Top-5: P5-T031, P5-T033, P5-T032, P5-T007, P5-T006. B4 Top-5: P5-T007, P5-T032, P5-T033, P5-T031, P5-T019. BM25: P5-T032, P5-T007, P5-T031, P5-T006, P5-T033. RRF: P5-T032, P5-T007, P5-T031, P5-T006, P5-T033.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T031 | 0 | 84.573 | 85.573 | 0.7322 | 0.3333 | 0.6666 | Hồ sơ: Luyện scanning, skimming, suy luận từ ngữ cảnh và quản lý thời gian bài đọc hiểu tiếng Anh THPT.; nhãn: Không phù hợp: chỉ chuyên chiến lược đọc hiểu (scanning/skimming), không dạy kỹ năng viết và sửa mạch đoạn văn. |
| P5-T033 | 1 | 84.573 | 86.073 | 0.7359 | 0.5 | 1 | Hồ sơ: Có nhắc reading, writing và speaking trong tài liệu ôn tập, nhưng hoạt động chính là flashcard và bài tập ngữ pháp; chưa có bằng chứng dạy viết/nói chuyên sâu.; nhãn: Phù hợp một phần: dạy từ vựng/ngữ pháp lớp 12, hồ sơ nêu rõ chưa có bằng chứng dạy viết chuyên sâu. |
| P5-T032 | 2 | 84.470 | 86.970 | 0.7431 | 0.8333 | 1.6666 | Hồ sơ: Phản hồi bản nháp về cấu trúc đoạn, coherence và lỗi ngữ pháp; bằng chứng chuyên môn tập trung vào kỹ năng viết.; nhãn: Phù hợp cao: chuyên phản hồi bản nháp viết tiếng Anh lớp 11–12 về cấu trúc đoạn, mạch liên kết (coherence) thay vì chỉ sửa lỗi lẻ. |
| P5-T007 | 0 | 84.367 | 87.367 | 0.7467 | 1 | 2 | Hồ sơ: Tiếng Anh ứng dụng kết hợp luyện nghe nói và từ vựng.; nhãn: Không phù hợp: chuyên TOEIC và nghe nói tiếng Anh ứng dụng, không đáp ứng nhu cầu sửa bản nháp viết học thuật. |
| P5-T006 | 0 | 82.963 | 82.963 | 0.69 | 0 | 0 | Hồ sơ: Ngữ pháp và giao tiếp tiếng Anh cho học sinh phổ thông.; nhãn: Không phù hợp: chỉ dạy giao tiếp tình huống, phát âm và ngữ pháp phổ thông. |
| P5-T019 | 0 | 82.654 | 84.654 | 0.7045 | 0.6667 | 1.3334 | Hồ sơ: Tiếng Anh giao tiếp và ngữ pháp căn bản.; nhãn: Không phù hợp: chỉ dạy TOEIC và tiếng Anh giao tiếp, ngữ pháp căn bản. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q05-2: B4 thắng (Δ=+0.203292)
B2 Top-5: P5-T005, P5-T037, P5-T036. B4 Top-5: P5-T037, P5-T005, P5-T036. BM25: P5-T037, P5-T005, P5-T036. RRF: P5-T037, P5-T005, P5-T036.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T005 | 1 | 86.080 | 87.580 | 0.7709 | 0.5 | 1 | Hồ sơ: Hóa học THPT theo chuyên đề phản ứng, cân bằng phương trình, mol và bài toán dung dịch. Mạnh về nhận diện lỗi sai và luyện bài tăng dần.; nhãn: Phù hợp một phần: dạy Hóa THPT theo chuyên đề phản ứng, cân bằng phương trình và dung dịch, nhưng chưa nêu riêng điện phân. |
| P5-T037 | 2 | 86.080 | 89.080 | 0.7817 | 1 | 2 | Hồ sơ: Tập trung điện phân, cân bằng ion và bài tổng hợp nhiều bước lớp 12; học phí tối thiểu 280000 đồng mỗi buổi.; nhãn: Phù hợp cao: chuyên hướng dẫn Hóa lớp 12 tập trung đúng điện phân, cân bằng ion và phân tích lỗi từng bước. |
| P5-T036 | 0 | 84.037 | 84.037 | 0.7133 | 0 | 0 | Hồ sơ: Phân biệt nhóm chức, lập chuỗi chuyển hóa và cân bằng phản ứng hữu cơ; luyện nhận diện điều kiện phản ứng.; nhãn: Không phù hợp: chỉ tập trung Hóa hữu cơ (nhóm chức, chuỗi chuyển hóa), không đáp ứng chuyên đề điện phân dung dịch. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q06-2: B4 thua (Δ=-0.064490)
B2 Top-5: P5-T038, P5-T008, P5-T039, P5-T007, P5-T020. B4 Top-5: P5-T038, P5-T007, P5-T008, P5-T039, P5-T020. BM25: P5-T039, P5-T038, P5-T007, P5-T008, P5-T020. RRF: P5-T008, P5-T039, P5-T007, P5-T038, P5-T020.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T038 | 0 | 93.440 | 95.240 | 0.933 | 0.6 | 1.2 | Hồ sơ: Luyện Listening Part 2–4, nhận diện paraphrase và phản xạ nghe theo chủ đề công sở.; nhãn: Không phù hợp: chỉ chuyên luyện TOEIC Listening Part 2–4, trái với nhu cầu học Reading Part 5 và không ưu tiên nghe. |
| P5-T008 | 2 | 84.243 | 86.643 | 0.7307 | 0.8 | 1.6 | Hồ sơ: Luyện TOEIC 650-900 với chiến lược Part 5-7, đọc nhanh, bẫy ngữ pháp và quản lý thời gian trong đề thi đầy đủ.; nhãn: Phù hợp cao: chuyên luyện TOEIC chiến lược Part 5–7 và nhận diện bẫy ngữ pháp đạt mục tiêu 650+. |
| P5-T039 | 2 | 84.140 | 84.740 | 0.7177 | 0.2 | 0.4 | Hồ sơ: Dạy TOEIC Reading Part 5–7, bẫy từ loại và phân bổ thời gian; không tập trung Listening.; nhãn: Phù hợp cao: chuyên dạy TOEIC Reading Part 5–7, nhận diện bẫy từ loại và không tập trung Listening đúng yêu cầu. |
| P5-T007 | 1 | 83.830 | 86.830 | 0.7351 | 1 | 2 | Hồ sơ: TOEIC Listening và Reading cho mục tiêu 500-750, chia kỹ năng theo dạng câu hỏi, từ vựng công sở và bộ đề ngắn để luyện đều mỗi tuần.; nhãn: Phù hợp một phần: luyện TOEIC 500–750 chia kỹ năng theo dạng câu hỏi, nhưng không nêu chuyên sâu bẫy từ loại Part 5. |
| P5-T020 | 1 | 81.890 | 83.090 | 0.6754 | 0.4 | 0.8 | Hồ sơ: TOEIC 650+ và 750+ theo chiến lược nghe đọc.; nhãn: Phù hợp một phần: luyện TOEIC 650+ theo chiến lược nghe đọc tổng quát, chưa nêu riêng kỹ thuật xử lý bẫy từ loại Part 5. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q07-1: B4 thua (Δ=-0.131205)
B2 Top-5: P5-T040, P5-T010, P5-T011, P5-T022, P5-T016. B4 Top-5: P5-T040, P5-T010, P5-T011, P5-T016, P5-T041. BM25: P5-T010, P5-T040, P5-T011, P5-T016, P5-T041. RRF: P5-T010, P5-T011, P5-T040, P5-T016, P5-T022.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T040 | 1 | 84.140 | 86.540 | 0.7531 | 0.8 | 1.6 | Hồ sơ: Java OOP: class/object, kế thừa, interface và unit test qua mini project console; phù hợp người mới.; nhãn: Phù hợp một phần: hướng dẫn Java người mới kiểm tra bằng unit test cơ bản, nhưng chưa nêu kỹ năng đọc stack trace/debug exception. |
| P5-T010 | 1 | 81.700 | 84.700 | 0.7164 | 1 | 2 | Hồ sơ: Java Core cho OOP, class/object, collection, exception và clean code trong mini project. Có review code theo từng commit để sửa lỗi tư duy lập trình.; nhãn: Phù hợp một phần: dạy Java Core có xử lý exception và review code, nhưng chưa nêu rõ kỹ năng viết unit test. |
| P5-T011 | 1 | 81.700 | 83.500 | 0.7098 | 0.6 | 1.2 | Hồ sơ: Java backend nền tảng, tập trung đọc log, debug lỗi runtime, viết controller/service đơn giản và thực hành API theo từng bước.; nhãn: Phù hợp một phần: chuyên đọc log, debug lỗi runtime Java từng bước, nhưng chưa có minh chứng hướng dẫn viết unit test. |
| P5-T022 | 1 | 79.260 | 79.260 | 0.66 | 0 | 0 | Hồ sơ: Java cơ bản, OOP và bài tập thực hành.; nhãn: Phù hợp một phần: dạy Java cơ bản và OOP thực hành, chưa có minh chứng về debug stack trace và unit test. |
| P5-T016 | 1 | 79.260 | 80.460 | 0.6666 | 0.4 | 0.8 | Hồ sơ: Java nhập môn cho sinh viên năm đầu: cú pháp, vòng lặp, hàm, OOP cơ bản và bài tập trên lớp trước khi làm mini app.; nhãn: Phù hợp một phần: dạy Java nhập môn bài tập và mini app, chưa nêu rõ đọc stack trace exception và viết unit test. |
| P5-T041 | 0 | 79.260 | 79.860 | 0.6633 | 0.2 | 0.4 | Hồ sơ: Trọng tâm là vòng lặp, cấu trúc dữ liệu và bài thuật toán; ít bằng chứng về Spring Security.; nhãn: Không phù hợp: chỉ tập trung cú pháp vòng lặp và bài thuật toán, không có minh chứng về debug exception hay unit test. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q07-2: B4 thua (Δ=-0.131205)
B2 Top-5: P5-T011, P5-T010, P5-T040, P5-T022, P5-T016. B4 Top-5: P5-T011, P5-T010, P5-T040, P5-T016, P5-T041. BM25: P5-T040, P5-T016, P5-T010, P5-T011, P5-T022. RRF: P5-T010, P5-T040, P5-T011, P5-T041, P5-T016.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T011 | 1 | 93.440 | 95.240 | 0.933 | 0.6 | 1.2 | Hồ sơ: Java backend nền tảng, tập trung đọc log, debug lỗi runtime, viết controller/service đơn giản và thực hành API theo từng bước.; nhãn: Phù hợp một phần: chuyên đọc log, debug lỗi runtime Java từng bước, nhưng chưa có minh chứng hướng dẫn viết unit test. |
| P5-T010 | 1 | 85.102 | 88.102 | 0.7537 | 1 | 2 | Hồ sơ: Java Core cho OOP, class/object, collection, exception và clean code trong mini project. Có review code theo từng commit để sửa lỗi tư duy lập trình.; nhãn: Phù hợp một phần: dạy Java Core có xử lý exception và review code, nhưng chưa nêu rõ kỹ năng viết unit test. |
| P5-T040 | 1 | 84.792 | 87.192 | 0.7494 | 0.8 | 1.6 | Hồ sơ: Java OOP: class/object, kế thừa, interface và unit test qua mini project console; phù hợp người mới.; nhãn: Phù hợp một phần: hướng dẫn Java người mới kiểm tra bằng unit test cơ bản, nhưng chưa nêu kỹ năng đọc stack trace/debug exception. |
| P5-T022 | 1 | 82.216 | 82.216 | 0.676 | 0 | 0 | Hồ sơ: Java cơ bản, OOP và bài tập thực hành.; nhãn: Phù hợp một phần: dạy Java cơ bản và OOP thực hành, chưa có minh chứng về debug stack trace và unit test. |
| P5-T016 | 1 | 82.113 | 82.713 | 0.6803 | 0.2 | 0.4 | Hồ sơ: Java nhập môn cho sinh viên năm đầu: cú pháp, vòng lặp, hàm, OOP cơ bản và bài tập trên lớp trước khi làm mini app.; nhãn: Phù hợp một phần: dạy Java nhập môn bài tập và mini app, chưa nêu rõ đọc stack trace exception và viết unit test. |
| P5-T041 | 0 | 81.031 | 82.231 | 0.6567 | 0.4 | 0.8 | Hồ sơ: Trọng tâm là vòng lặp, cấu trúc dữ liệu và bài thuật toán; ít bằng chứng về Spring Security.; nhãn: Không phù hợp: chỉ tập trung cú pháp vòng lặp và bài thuật toán, không có minh chứng về debug exception hay unit test. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q09-1: B4 thắng (Δ=+0.063390)
B2 Top-5: P5-T011, P5-T044, P5-T021, P5-T012. B4 Top-5: P5-T011, P5-T021, P5-T044, P5-T012. BM25: P5-T044, P5-T021, P5-T012, P5-T011. RRF: P5-T021, P5-T012, P5-T011, P5-T044.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T011 | 0 | 95.120 | 98.120 | 0.9364 | 1 | 2 | Hồ sơ: Spring Boot REST API cho người mới: controller, validation, exception handler, JPA cơ bản và kết nối PostgreSQL bằng ví dụ CRUD rõ ràng.; nhãn: Không phù hợp: chỉ dạy Spring Boot REST API CRUD cho người mới, chưa đáp ứng tối ưu JPA N+1 và integration test dự án. |
| P5-T044 | 1 | 95.120 | 95.120 | 0.92 | 0 | 0 | Hồ sơ: Thiết kế REST API, JWT cookie, CSRF, RBAC, kiểm thử service và JPA cho dự án Spring Boot.; nhãn: Phù hợp một phần: mentor dự án Spring Boot có kiểm thử service và JPA, nhưng chưa nêu chuyên sâu phát hiện lỗi N+1 và integration test. |
| P5-T021 | 2 | 95.120 | 97.120 | 0.9309 | 0.6667 | 1.3334 | Hồ sơ: Mentor Spring Boot project theo sprint nhỏ: thiết kế REST API, service layer, integration test, checklist deploy và phối hợp database/API gateway.; nhãn: Phù hợp cao: mentor dự án Spring Boot và SQL chuyên kiểm tra lỗi N+1 khi kết nối ORM và viết integration test. |
| P5-T012 | 1 | 83.652 | 84.652 | 0.7375 | 0.3333 | 0.6666 | Hồ sơ: Mentor Spring Boot project có đăng nhập, Spring Security, JWT, RBAC, phân quyền endpoint và cấu trúc service/repository cho sản phẩm thực tế.; nhãn: Phù hợp một phần: mentor dự án Spring Boot kiến trúc service/repository và unit test, chưa nêu rõ xử lý JPA N+1 và integration test. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*

### P5H-Q10-2: B4 thắng (Δ=+0.020566)
B2 Top-5: P5-T045, P5-T015, P5-T021, P5-T014, P5-T012. B4 Top-5: P5-T045, P5-T015, P5-T012, P5-T021, P5-T014. BM25: P5-T045, P5-T021, P5-T015, P5-T014, P5-T012. RRF: P5-T045, P5-T015, P5-T021, P5-T012, P5-T014.
| Alias | Nhãn | B2 score* | B4 score* | Specialty | Semantic signal | Rank boost | Bằng chứng và lý do nhãn |
|---|---:|---:|---:|---:|---:|---:|---|
| P5-T045 | 1 | 83.066 | 86.066 | 0.7117 | 1 | 2 | Hồ sơ: Chuẩn hóa 1NF–3NF, khóa ngoại, transaction và execution plan qua bài SQL nhiều bảng.; nhãn: Phù hợp một phần: dạy cơ sở dữ liệu năm 2–3 có nội dung transaction, nhưng trọng tâm là chuẩn hóa 1NF–3NF và execution plan, chưa nêu sâu isolation/deadlock. |
| P5-T015 | 0 | 81.456 | 83.706 | 0.6713 | 0.75 | 1.5 | Hồ sơ: Cơ sở dữ liệu nâng cao: thiết kế schema, index, execution plan, tối ưu truy vấn và phân tích trade-off cho ứng dụng nhiều bảng.; nhãn: Không phù hợp: chuyên thiết kế schema, index và execution plan tối ưu truy vấn, không có minh chứng về transaction isolation hay deadlock. |
| P5-T021 | 1 | 81.250 | 82.000 | 0.6604 | 0.25 | 0.5 | Hồ sơ: SQL cho ứng dụng Java backend: tối ưu truy vấn, index thực tế, transaction và kiểm tra lỗi N+1 khi kết nối ORM với database.; nhãn: Phù hợp một phần: dạy SQL ứng dụng có nhắc transaction và tối ưu truy vấn, nhưng chưa có minh chứng chuyên sâu về isolation level và xử lý deadlock. |
| P5-T014 | 0 | 81.250 | 81.250 | 0.655 | 0 | 0 | Hồ sơ: SQL thực hành với join, aggregation, subquery và đọc kết quả trên bộ dữ liệu mẫu. Phù hợp sinh viên cần làm bài tập phân tích dữ liệu.; nhãn: Không phù hợp: chỉ dạy SQL cơ bản (join, aggregation, subquery) cho phân tích dữ liệu, không dạy transaction hay deadlock. |
| P5-T012 | 1 | 81.044 | 82.544 | 0.6659 | 0.5 | 1 | Hồ sơ: Cơ sở dữ liệu cho backend Java: mô hình quan hệ, chuẩn hóa, transaction, thiết kế schema và mapping dữ liệu với service Spring Boot.; nhãn: Phù hợp một phần: dạy cơ sở dữ liệu cho backend có nội dung transaction, nhưng thiên về thiết kế schema/chuẩn hóa hơn cơ chế khóa và deadlock. |

*Score tái dựng offline từ response, chưa phải score được trả trực tiếp cho từng baseline. Ảnh hưởng nhân quả của semantic với nhãn cần nghiên cứu bổ sung.*
