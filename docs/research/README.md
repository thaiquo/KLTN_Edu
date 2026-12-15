# Hồ sơ nghiên cứu khoa học EduConnect

Thư mục `docs/research/` là điểm vào chung cho bằng chứng NCKH về AI Matching. Dataset, nhãn, snapshot và manifest P1–P5 được giữ nguyên vị trí để bảo toàn tham chiếu và hash. Công cụ AI Service cũ và audit ban đầu đã chuyển vào `archive/`; đường dẫn lịch sử được ghi trong README và relocation manifest. [FILE_CATALOG.csv](FILE_CATALOG.csv) phân loại từng file: **KEEP** (đang dùng), **ARCHIVE** (bằng chứng lịch sử cần giữ). Không dùng ngày sửa file để kết luận một kết quả là mới nhất.

```text
docs/research/
  README.md, FILE_CATALOG.csv, P0_AI_MATCHING_REVIEW_AUDIT.md
  p1/, p2/, p3/, p4/, p5/       # dữ liệu và kết quả theo giai đoạn
  reviewer-response-final/      # bằng chứng sau phản biện
  archive/
    initial-audit/              # một file hợp nhất 7 báo cáo audit ban đầu
    ai-service-scripts/         # 29 file NCKH cũ, không thuộc runtime AI Service
    RELOCATION_MANIFEST.json    # ánh xạ script cũ sang vị trí mới
```

## Đọc từ đâu

| Mục đích | File nên đọc | Trạng thái |
| --- | --- | --- |
| Tổng quan kết quả đã kiểm chứng | [P5_FINAL_RESEARCH_EVALUATION.md](p5/final/P5_FINAL_RESEARCH_EVALUATION.md), [P5_READINESS_FOR_PAPER.md](p5/final/P5_READINESS_FOR_PAPER.md) | Kết quả P5 hiện có; xem giới hạn trong chính báo cáo. |
| Nhãn và tính tái lập P5 | [P5_FINAL_HOLDOUT_LABELS.csv](p5/final/P5_FINAL_HOLDOUT_LABELS.csv), [P5_REPRODUCIBILITY_MANIFEST.json](p5/final/P5_REPRODUCIBILITY_MANIFEST.json), [P5_ANNOTATION_PROVENANCE.md](p5/final/P5_ANNOTATION_PROVENANCE.md) | Nguồn của metric P5; không ghi đè. |
| Nhãn và đánh giá P4 đã chốt | [P4_FINAL_RELEVANCE_LABELS.csv](p4/fix/P4_FINAL_RELEVANCE_LABELS.csv), [P4_FIX_ADJUDICATION_FINAL_MANIFEST.json](p4/fix/P4_FIX_ADJUDICATION_FINAL_MANIFEST.json), [P4_FIX_REPORT.md](p4/fix/P4_FIX_REPORT.md) | 667 cặp đồng thuận A/B có AI hỗ trợ và 33 cặp đề xuất AI được người duyệt chấp thuận; không mô tả là chấm độc lập hoàn toàn. |
| Gold P3 | [P3_GOLD_REVIEW_REPORT.md](p3/gold-review-finalization/P3_GOLD_REVIEW_REPORT.md), [P3_GOLD_REVIEW_PENDING.xlsx](p3/gold-review-finalization/P3_GOLD_REVIEW_PENDING.xlsx), [SPRING_BOOT_GOLD_DECISION_REPORT.md](p3/gold-review-finalization/SPRING_BOOT_GOLD_DECISION_REPORT.md) | Đang chờ quyết định từng dòng; chưa có Gold FINAL được duyệt đủ 100 truy vấn. |
| Nội dung phục vụ sửa bài sau phản biện | [REVIEWER_FINAL_REPORT.md](reviewer-response-final/REVIEWER_FINAL_REPORT.md), [REVIEWER_RESPONSE_MATRIX.md](reviewer-response-final/REVIEWER_RESPONSE_MATRIX.md), [PAPER_REVISION_AUDIT.md](p5/paper/PAPER_REVISION_AUDIT.md) | Đối chiếu số liệu, diễn giải và giới hạn trước khi trích vào bài. |
| Bản nguồn bài báo | [overleaf-revision/main.tex](p5/paper/overleaf-revision/main.tex) | Bản sửa hiện có; `overleaf-source/` và bản preview là bằng chứng phiên bản trước. |

## Cấu trúc và tên gọi

- `P0_AI_MATCHING_REVIEW_AUDIT.md`: audit ban đầu và kiểm chứng runtime P0; tài liệu lịch sử.
- `p1/`: baseline đóng băng và protocol; `p2/`: dataset, annotation, snapshot và manifest. `p2/kltn-v2/` là nhánh dữ liệu KLTN v2, không thay thế các bản P2 gốc.
- `p3/`: thí nghiệm Analyze/Ground; `p3/fix/`: bằng chứng sau sửa; `p3/gold-review-finalization/`: đề xuất rà soát Gold, **chưa phải** Gold FINAL.
- `p4/`: benchmark và báo cáo exploratory ban đầu; `p4/fix/`: nhãn đã duyệt, đánh giá và manifest sau adjudication. Giữ cả hai để không đánh đồng kết quả trước và sau khi chốt nhãn.
- `p5/final/`: holdout, nhãn, runtime capture, benchmark, thống kê và manifest P5; `p5/paper/`: bản thảo, preview và lịch sử sửa bài.
- `reviewer-response-final/`: phân tích và tài liệu phục vụ phản hồi phản biện; không tự nâng mức bằng chứng của P3 Gold.

## Công cụ và tài liệu liên quan ở đường dẫn cố định

- [`archive/ai-service-scripts/`](archive/ai-service-scripts/) chứa 29 file NCKH cũ đã chuyển ra khỏi `backend/ai-service/`: 27 file trong `p4/` (12 script/test `.mjs`, 8 manifest/guide `.json`, 7 bộ nhãn `.csv`) và 2 script benchmark/probe. Đây là **kho lưu trữ lịch sử**, không phải nơi bắt đầu đọc kết quả mới.
- [RELOCATION_MANIFEST.json](archive/RELOCATION_MANIFEST.json) ánh xạ đường dẫn cũ sang đường dẫn mới và xác minh byte/SHA-256. `p1/baseline-manifest.json` vẫn ghi đường dẫn gốc như lúc khóa baseline; bản gốc không bị sửa. Các script tái lập còn cần `p4-metrics.mjs` và `dataset-v1.mjs` đã được cập nhật import sang vị trí mới.
- Khi dùng lại lệnh trong báo cáo P0/P1 lịch sử, thay tiền tố `backend/ai-service/scripts/` bằng `docs/research/archive/ai-service-scripts/`; các lệnh in trong báo cáo được giữ nguyên như bằng chứng tại thời điểm viết.
- [`scripts/research/`](../../scripts/research/) chứa công cụ tạo, xác minh, tính metric và manifest P1–P5. Các script có thể ghi lại artifact; đọc source và chỉ chạy với đầu ra riêng khi cần tái lập.
- [CONSOLIDATED_INITIAL_AUDIT.md](archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md) hợp nhất 7 báo cáo audit thiết kế ban đầu, trước P0–P5. Mỗi phần ghi tên và SHA-256 của file nguồn trước khi hợp nhất. Một số nhận định readiness đã cũ; dùng như tài liệu lịch sử, không dùng thay kết quả P5.
- [`docs/AI_MATCHING.md`](../AI_MATCHING.md) là baseline kỹ thuật; [`p5-run-1.json`](../../p5-run-1.json) và [`p5-run-2.json`](../../p5-run-2.json) là hai run lịch sử phải bảo toàn.

## Quy tắc chọn bản và dọn dẹp

1. Chọn nhãn/metric theo manifest và provenance cùng pha, không ghép artifact chỉ vì tên giống nhau.
2. Một số CSV trùng byte nhưng là biểu mẫu A/B riêng hoặc có vai trò đầu vào và kết quả khác nhau. Không xóa theo SHA-256 đơn thuần.
3. Các bản `PRELABEL`, `pilot rejected`, báo cáo trước `fix` và Overleaf gốc là lịch sử, không phải kết quả cuối; vẫn giữ để kiểm tra diễn tiến nghiên cứu.
4. Chỉ xóa file tạm có thể tái tạo sau khi kiểm tra không có tham chiếu. Không xóa dataset, nhãn, snapshot, manifest, báo cáo, backup hay script tái lập.
5. Danh mục này không thay thế kết luận trong các báo cáo. Trạng thái P3 Gold và giới hạn thống kê phải được đọc từ báo cáo tương ứng.

Rà soát thư mục: 09/12/2026. Không chạy lại Gemini, Match, benchmark hoặc sửa dữ liệu nghiên cứu trong lần sắp xếp này.

## Nhật ký dọn dẹp 09/12/2026

- Đã xóa hai file bytecode có thể tạo lại từ source Python tương ứng: `scripts/research/__pycache__/p3-gold-review-audit.cpython-312.pyc` và `scripts/research/__pycache__/reviewer-final-evidence.cpython-312.pyc`. Đã xác minh source còn tồn tại và không có tham chiếu tới tên bytecode.
- Không xóa các CSV P2/P4 có cùng hash: P2 giữ biểu mẫu A/B riêng và đường dẫn trong manifest/report; P4 giữ cả file adjudication và final labels vì vai trò provenance khác nhau dù nội dung byte giống nhau.
- Đã chuyển 29 file NCKH cũ từ `backend/ai-service/scripts/` sang `docs/research/archive/ai-service-scripts/`, giữ nguyên byte, và cập nhật import trong `scripts/research/`. Không sửa manifest baseline P1 và báo cáo lịch sử; dùng `archive/RELOCATION_MANIFEST.json` để đối chiếu đường dẫn lịch sử.
- Đã hợp nhất 7 báo cáo từ `docs/research-audit/` vào một file tại `docs/research/archive/initial-audit/`, sửa các liên kết nội bộ và tham chiếu trong báo cáo/script liên quan, rồi xóa 7 file riêng. Chưa chuyển `scripts/research/` vì đây là mã tái lập P1–P5 đang chạy; catalog chỉ mục các script ở đường dẫn hiện tại.
- Kiểm thử sau chuyển: 14/14 test trong `archive/ai-service-scripts/p4/` PASS; cú pháp 6 script nghiên cứu cập nhật PASS; 29/29 artifact baseline P1 khớp số byte và SHA-256 khi tra qua relocation manifest. `scripts/research/p4-benchmark.test.mjs` đạt 3/4: một assertion kiểm tra mẫu source `TutorMatchingService.java` cũ không còn khớp với source đang sửa trong worktree, không liên quan đến đường dẫn di chuyển; chưa sửa test hoặc thuật toán ở nhiệm vụ dọn file.
