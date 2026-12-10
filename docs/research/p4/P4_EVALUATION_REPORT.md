# P4 – Đánh giá thuật toán sau P3-FIX

**Benchmark kỹ thuật hoàn tất; human-relevance gate LABEL_GATE_BLOCKED.** Đây là phân tích exploratory trên hai file reviewed AI-assisted được báo cáo là đã xem/duyệt, không phải kết luận bằng nhãn độc lập đã phân xử. TEST 25 query đã bị quan sát ở P3/P3-FIX, không phải holdout mù.

## Tài liệu và công cụ tái sử dụng

- [P1 experiment protocol](../p1/experiment-data-protocol.md): snapshot bất biến, family split, denominator và chống leakage.
- [Audit công thức](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-03), [thiết kế dữ liệu/ablation](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-04), [paper blueprint](../archive/initial-audit/CONSOLIDATED_INITIAL_AUDIT.md#audit-06): mục tiêu và metric. Audit là lịch sử; source/runtime P3-FIX quyết định công thức hiện hành.
- Script lịch sử backend/ai-service/scripts/p4/p4-evaluation.mjs định nghĩa B0 Search V2, B1 structured bỏ specialty, B2 structured có lexical specialty, B3 semantic-only, B4 full hybrid. Dùng lại đúng tên này. Blueprint cũ mô tả B3 là lexical specialty và B1 là subject/level only: **mâu thuẫn với script lịch sử**, nên không dùng định nghĩa blueprint để gán nhãn kết quả mới.
- backend/ai-service/scripts/p4/p4-metrics.mjs cung cấp NDCG, Recall, Precision, MRR; 14 test metric/evaluator/snapshot lịch sử và 4 test harness mới PASS. Trong thư mục ưu tiên không có DOCX nghiên cứu P4; DOCX hợp đồng ở docs/contract không liên quan nên không đọc.

## Dataset và phiên bản

100 query, 20 family (75 TUNING/25 TEST), 700 cặp và đúng 7 cặp/query. HARD loại 400 cặp; 27 kết quả API ngoài snapshot được loại khỏi mọi ranking. B4 offline khớp thứ tự Match API 100/100. Match API 100/100 HTTP 200; semantic 20/20 family HTTP 200; Search V2 20/20 HTTP 200. Runtime dùng JAR SHA 01efcfafdc79a4b952d7b7496bdfb40130e6af9d18b38202b0b317db1a02ef91, model embedding gemini-embedding-2, lambda 3.0. [Manifest](P4_REPRODUCIBILITY_MANIFEST.json) xác nhận Qdrant 161 point với digest bất biến và Account Search V2 60 gia sư.

BM25 mới: index bio + capability description + subject/level của đúng 7 snapshot candidates, dùng Intl.Segmenter('vi') cho query/document, k1=1.2, b=0.75. RRF mới: hợp nhất ranking thực B1 + BM25 + B3 với k=60. Cả hai là P4 snapshot v1, không thay thuật toán sản phẩm. B3 giữ đặc tính historical retrieval-only; nếu thiếu hit sẽ có coverage thấp. Mỗi phương pháp dùng cùng HARD eligibility và không thêm tutor ngoài snapshot. [Chi tiết từng query](P4_BENCHMARK_RESULTS.json).

## Metric exploratory theo từng file reviewed

NDCG@5 dùng gain 2^label−1; Recall/Precision/MRR dùng relevant ≥1. NDCG/Recall của query không có relevant là null và loại khỏi macro, Precision@5 dùng mẫu số cố định 5, MRR=0 nếu không có relevant. 78/100 query có relevant; nhiều query còn dưới 5 eligible nên Recall@5 và NDCG dễ bão hòa. Không gộp nhãn A/B thành final label.

| Phương pháp | NDCG@5 A | NDCG@5 B | Recall@5 A | Recall@5 B | NDCG sample |
| --- | ---: | ---: | ---: | ---: | ---: |
| B0 | 0.9493 | 0.9323 | 0.9389 | 0.9463 | 78/100 |
| B1 | 0.9666 | 0.9520 | 0.9389 | 0.9399 | 78/100 |
| B2 | 0.9951 | 0.9826 | 0.9389 | 0.9431 | 78/100 |
| B3 | 0.9920 | 0.9843 | 0.9389 | 0.9463 | 78/100 |
| B4 | 1.0000 | 0.9967 | 0.9389 | 0.9431 | 78/100 |
| BM25 | 0.9916 | 0.9718 | 0.9389 | 0.9431 | 78/100 |
| RRF | 0.9937 | 0.9856 | 0.9389 | 0.9463 | 78/100 |

Các giá trị A/B gần 1 là dấu hiệu hiệu ứng trần và cần kiểm tra nguy cơ label leakage, nhất là khi nguồn AI-assisted không có log chứng minh mù với ranking. Không suy ra B4 vượt trội. Runtime P2-Q01-1: đối chứng dương P2-01 nhận 98%, boost 3 và lý do chuyên đề có bằng chứng; tutor P2-02 với mô tả hạn chế về hình học nhận 87%, boost 1.6668 và chỉ có mismatch chung “chưa nêu rõ” khi weak topic là cụm ghép dài. Ca đơn chủ đề P3-FIX từng chặn boost cho cùng tutor. Đây là giới hạn sản phẩm hiện hành, không sửa production trong P4. [Response đã lọc](P4_RUNTIME_CAPTURE.json).

## Ablation, sensitivity và kiểm định

| Biến thể | Top1 khác B4 | Query đổi thứ tự |
| --- | ---: | ---: |
| structuredOnly | 29/100 | 48 |
| structuredLexical | 12/100 | 30 |
| structuredSemanticSpecialty | NOT_IMPLEMENTED_IN_RUNTIME | N/A |
| structuredSemanticRankBoost | 4/100 | 27 |
| fullHybrid | 0/100 | 0 |
| fullWithoutSemanticSpecialty | 0/100 | 0 |
| fullWithoutRankBoost | 12/100 | 30 |

Semantic specialty trong source hiện gọi specialtyScore(..., null), nên biến thể chỉ bật thành phần này là NOT_IMPLEMENTED và bỏ nó khỏi Full không đổi ranking. [Ablation chi tiết](P4_ABLATION_RESULTS.json). Sensitivity offline trên **75 TUNING** với specialty ×{0.5,1,1.5} và λ∈{0,1.5,3,4.5,6}; λ=0 ở trọng số gốc đổi top1 9/75, λ=6 đổi 2/75. Đây là độ nhạy thứ hạng, không chọn cấu hình tối ưu theo nhãn. [Toàn bộ cấu hình](P4_SENSITIVITY_RESULTS.json).

Paired bootstrap/permutation theo query và family cluster được tính riêng cho A/B với Holm cho 12 so sánh NDCG/Recall. Ví dụ family-clustered ALL trên 78 query có relevant:

| So sánh NDCG@5 | A: Δ [CI95], pHolm | B: Δ [CI95], pHolm |
| --- | --- | --- |
| B4–B0 | 0.0507 [0.0257, 0.0760], pHolm 0.0180 | 0.0644 [0.0371, 0.0955], pHolm 0.0060 |
| B4–B2 | 0.0049 [0.0000, 0.0153], pHolm 1.0000 | 0.0141 [0.0000, 0.0375], pHolm 1.0000 |
| B4–B3 | 0.0080 [0.0000, 0.0173], pHolm 1.0000 | 0.0124 [0.0011, 0.0238], pHolm 0.5317 |
| B4–BM25 | 0.0084 [0.0012, 0.0172], pHolm 1.0000 | 0.0249 [0.0117, 0.0386], pHolm 0.0110 |
| B4–RRF | 0.0063 [0.0000, 0.0149], pHolm 1.0000 | 0.0111 [0.0027, 0.0207], pHolm 0.5172 |

TEST chỉ có 5 family/20 query có relevant; CI/p-value nhạy với cụm tương tự. Kết quả thống kê là exploratory vì nhãn chưa phân xử và độc lập chưa chứng minh. [Các phép thử và wins/ties/losses](P4_STATISTICAL_TESTS.json).

## Runtime và giới hạn

HARD violation rate trong ranking = 0/300 eligible outputs; 22/100 query rỗng, gồm các ca budget=1. SOFT không loại ứng viên chỉ vì ngân sách/lịch, được kiểm qua HARD markers và response theo từng query. Source hiện không áp dụng semantic specialty dù tài liệu audit cũ mô tả khả năng này. P3-FIX negation guard không bao quát mọi cụm weak topic ghép. Không chỉnh weights, lambda, seed, PostgreSQL hay Qdrant; không chạy lại benchmark P4/P5 lịch sử. Frontend không đổi nên không chạy Playwright P4.
