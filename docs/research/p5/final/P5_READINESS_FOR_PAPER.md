# P5 – Readiness for paper

**Trạng thái hiện tại: `READY_FOR_HONEST_RESULTS_WRITEUP_WITH_LIMITATIONS`.** Có thể viết phần thiết kế, nguồn dữ liệu, giao thức holdout, kết quả xếp hạng/kiểm định P5, latency localhost và giới hạn P4-FIX. Phải trình bày nhãn P5 là workbook người dùng gửi có khai reviewer Huỳnh Ngọc Quốc Thái và AI hỗ trợ bản nháp, chưa có log xác minh độc lập quy trình duyệt từng hàng. Không viết B4 vượt B2 hoặc BM25 có ý nghĩa thống kê.

| Nội dung bản thảo | Trạng thái | Điều kiện trước khi kết luận |
|---|---|---|
| Kiến trúc/ranking P4-FIX, λ=3, snapshot/Qdrant | Có bằng chứng kỹ thuật | Trích source/JAR/manifest hiện tại. |
| 700 nhãn P4-FIX và 33 adjudication | Có bằng chứng dữ liệu | Mô tả AI-assisted/human-approved, A/B độc lập **theo xác nhận người dùng**, không nhận là kiểm chứng bên ngoài. |
| Holdout P5 mới | 20 query/10 family, 108 nhãn đã nhận và khóa hash | Nêu truy vấn do Agent soạn, một bộ nhãn P5 có AI hỗ trợ, không phải hai người chấm độc lập P5. |
| B0–B4, BM25, RRF, cosine | Runtime/ranking hoàn thành | Không trình bày cosine như phương pháp độc lập với B3 trong tập này. |
| NDCG/Recall/CI/p-value P5 | Đã tính trên nhãn người dùng gửi | Trích `P5_BENCHMARK_RESULTS.json` và `P5_STATISTICAL_TESTS.json` cùng giới hạn provenance, 10 family và phương pháp Holm. |
| B4 tốt hơn B2 có ý nghĩa thống kê | **Không được hỗ trợ** | P5 ΔNDCG@5 +0,00133, family CI95 [-0,03633; 0,03260], Holm p=1. Cần báo kết quả trung thực. |
| BM25/RRF so với B4 | Trung bình NDCG cao hơn B4 trên P5 | Không tuyên bố ưu thế có ý nghĩa sau Holm; đề xuất kiểm chứng trên tập độc lập lớn hơn nếu nghiên cứu tiếp. |
| Hiệu năng production/E2E | Chưa có P5 evidence | Cần đo môi trường và frontend mục tiêu riêng nếu bài báo khẳng định. |

Không sửa hoặc thay thế baseline P0–P4. Bản thảo cần cập nhật bảng kết quả P5, nguồn nhãn, kết quả bất lợi cho B4, hạn chế tập tổng hợp và lời đáp phản biện. Tài liệu tham khảo/định dạng SSRC cần rà khi sửa bản thảo; chưa chỉnh Overleaf hoặc Word trong bước P5 này.
