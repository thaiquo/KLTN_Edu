# SSRC-II'2026 bài 2056 – đối chiếu trước khi nộp bản sửa

## Source và quyết định sửa

- Đầu vào người dùng: `T:\Nghiên_cứu_khoa_học_Thịnh_Thái (2).pdf` (9 trang) và `T:\EduConnect-SSRC-10-trang-Overleaf (3).zip`; source gốc được trích nguyên vào `overleaf-source/`, bản sửa riêng trong `overleaf-revision/`.
- PDF/source cũ dùng 60 truy vấn/300 cặp/21 gia sư, 5 tài liệu, chưa có A/B agreement hoặc BM25/RRF. Đó là kết quả lịch sử, không thay bảng P5. Bản mới trình bày P4-FIX 100 truy vấn/700 cặp và P5 holdout 20 truy vấn/108 cặp với nguồn nhãn phân biệt.
- Bảng P5 lấy từ `docs/research/p5/final/P5_BENCHMARK_RESULTS.json`, kiểm định từ `P5_STATISTICAL_TESTS.json`, nhãn từ `P5_FINAL_HOLDOUT_LABELS.csv`, latency từ `P5_LATENCY_RESULTS.json`. Không chạy lại Gemini/Match để viết bài. Kết luận B4–B2 không có ý nghĩa sau Holm; BM25/RRF có trung bình cao hơn B4 nhưng không có chứng cứ ưu thế sau Holm.
- P3-FIX raw Gemini 29/100 full tương đương, Analyze sau Java 80/100, Ground subject/level ID 95/100 và 90/100; gold do parser quy tắc tạo, chưa được người độc lập duyệt. Bài mới không gọi đó là độ chính xác Gemini trên người dùng thật.
- Bài ghi 667/700 A/B đồng thuận, Cohen κ=0,9112, weighted κ=0,9362, tách xác nhận người dùng rằng A/B chấm riêng khỏi chứng cứ có thể kiểm tra bằng artifact; 33 bất đồng do Gemini đề xuất và Nguyễn Tấn Thịnh duyệt. P5 chỉ có một bộ nhãn người dùng gửi lại, khai reviewer Huỳnh Ngọc Quốc Thái và AI hỗ trợ bản nháp, nên không tính kappa P5.

## Đối chiếu phản biện

| Ý kiến | Cách xử lý trong source sửa | Giới hạn vẫn phải công bố |
|---|---|---|
| AI gán nhãn và A/B độc lập | Ghi model/prompt cho 33 adjudication; tách AI hỗ trợ A/B và xác nhận chấm riêng; số đồng thuận/kappa | Chưa có log ngoài về quy trình chấm riêng, không biết model AI dùng trong A/B. |
| λ, trọng số, sensitivity | Công thức tổng tác động tối đa 3 điểm (specialty ≤1, rank ≤2), bảng hệ số source, P4 ablation/sensitivity | Sensitivity lịch sử offline TUNING; không chọn λ mới theo P5. |
| Hồ sơ đủ HARD nhưng nhãn 0 | P5 có 30/108 cặp như vậy | P5 không có ca bị budget HARD loại. |
| Gemini extraction | P3-FIX raw/normalized/Ground tách riêng | Gold quy tắc bản nháp, không đại diện người dùng thật. |
| Đối chứng BM25/RRF/cosine và kiểm định | Bảng B0–B4, BM25, RRF; cosine trùng B3; CI/permutation/Holm theo family | 20 truy vấn tổng hợp, 10 family, công suất thấp. |
| Giao diện/hình thức | Bỏ chuỗi ảnh UI và hình cột cũ; mô tả E2E ngắn, 4 chữ số thập phân; thêm header SSRC; còn hai tác giả/hai email | Cần so với template chính thức nếu hội nghị phát hành mẫu khác. |

## Kiểm tra thư mục tài liệu mới

- [Burke 2002](https://link.springer.com/article/10.1023/A:1021240730564): title, tạp chí, volume và trang khớp.
- [Felfernig và Burke 2008](https://experts.colorado.edu/display/pubid_293222): DOI đúng nhưng venue là **10th International Conference on Electronic Commerce (ICEC 2008)**, không phải ACM RecSys. Source đã sửa venue.
- [Robertson và Zaragoza 2009](https://doi.org/10.1561/1500000019): BM25, volume 3(4), tr. 333–389.
- [Palomares và cộng sự 2021](https://www.sciencedirect.com/science/article/pii/S1566253520304267): Information Fusion; dùng làm bối cảnh gợi ý hai phía, không nhận đã đo sự chấp nhận của gia sư.
- [Leite da Silva và cộng sự 2023](https://doi.org/10.1007/s10639-022-11341-9), [PhoBERT 2020](https://aclanthology.org/2020.findings-emnlp.92/), [Cohen 1960](https://journals.sagepub.com/doi/10.1177/001316446002000104), [Siafis và cộng sự 2024](https://www.mdpi.com/2227-7102/14/7/723) được kiểm tra tên/nguồn. PhoBERT chỉ là related work.
- [Qdrant](https://qdrant.tech/documentation/) và [Gemini Embeddings](https://ai.google.dev/gemini-api/docs/embeddings) là tài liệu chính thức; Gemini docs có ví dụ `gemini-embedding-2` với 768 chiều. Cấu hình thực tế vẫn dựa trên manifest P5/source, không suy từ docs rằng mọi model/version tương lai giống nhau.

## Kiểm tra trước nộp

- Bản sửa biên dịch thành công bằng Tectonic 0.17.0/XeLaTeX, 4 trang; đã kiểm tra hình ảnh cả 4 trang. Không có lỗi LaTeX, citation/reference thiếu hoặc cảnh báo tràn lề. Bố cục hiện là bài ngắn 4 trang; chưa đối chiếu với mẫu hoặc giới hạn trang chính thức của SSRC.
- ZIP nguồn chỉ gồm `main.tex` và `README.txt`, có thể tải lên Overleaf như dự án riêng. PDF preview được tạo từ đúng source này.

Tác giả cần xác nhận thứ tự tên, email liên hệ/corresponding author và mẫu SSRC chính thức. Source hiện dùng bố cục hai cột tham chiếu của bản gốc, đã thêm header theo phiếu phản biện. File Overleaf của người dùng vẫn được giữ nguyên; bản sửa là gói riêng. Việc upload/nộp hội nghị chưa được thực hiện.
