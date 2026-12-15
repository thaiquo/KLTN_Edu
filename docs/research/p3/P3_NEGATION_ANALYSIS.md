# P3 – Phân tích lỗi diễn giải câu phủ định

Ngày 2026-12-05; source HEAD `7fb2628` với thay đổi local chưa commit. **Kết luận: FAIL về độ trung thực của lý do gợi ý**, chưa sửa thuật toán hay dữ liệu để giữ nguyên bằng chứng trước sửa.

## Chuỗi bằng chứng P2-02 / tutor 920033

| Bước | Bằng chứng |
| --- | --- |
| Hồ sơ PostgreSQL qua Account Search V2 | `GET http://localhost:8081/api/tutors/search-v2?subjectId=5&levelId=9&page=0&size=50` trả tutor 920033. Bio nêu “Tôi chưa có nhiều kinh nghiệm hướng dẫn hình học không gian”; [snapshot P2](../p2/kltn-v2/candidate-snapshot.json) giữ cả bio và mô tả đăng ký “Chưa có nhiều kinh nghiệm hình học không gian”. |
| Semantic document | `TutorSemanticDocumentBuilder.java:11–29` nối nguyên văn bio và teaching description, không phân tích phủ định. `TutorSemanticIndexService.java:153–174` dùng document này để embed và hash. |
| Qdrant | Read-only retrieve point `57797e6b-2303-3447-a482-09370d1ac79a` trong `tutor_capabilities_v1`: `tutorId=920033`, `capabilityId=65`, `subjectId=5`, `levelId=9`, `documentHash=4bf74318e26b75a5f2ecfcc6db32f0f62319b28635aa1392ec0003034807d7ef`, model `gemini-embedding-2`. Payload chỉ có metadata/hash, không có text để kiểm lại embedding từ payload; chuỗi đầu vào có thể kiểm từ builder và snapshot. Không reindex. |
| Match runtime P2 và kiểm lại P3 | [Bằng chứng response trước P3](../../../.runtime/p2-kltn-backup/runtime-match-evidence.json) và [P3_EXTRACTION_RESULTS.json](P3_EXTRACTION_RESULTS.json) mục `negationMatch`: một `POST /api/ai/matching/tutors` thật với structured mode `ONLINE` từ metadata P2, HARD lịch/budget; HTTP 200 trong 3273 ms. Tutor 920033 nhận `matchPercentage=97`, `semanticUsed=true`, `rankBoost=1.6668`, lý do “Hồ sơ giảng dạy nhấn mạnh ‘hình học không gian’”, `mismatchReasons=[]`. Không gọi Gemini cho probe này. Artifact `.runtime` được giữ local, còn kết quả P3 nằm trong file P3. |

## Nguyên nhân trong source

`TutorMatchingService.java:1003–1027` gộp subject/category/bio/description thành tập token; `significantTerms()` bỏ nhiều từ dừng, gồm cả “nhiều”, “kinh”, “nghiệm”. `phraseSupported()` chỉ cần ít nhất 50% token chủ đề trùng, **không xét phạm vi phủ định**. `buildExplanation()` ở dòng 932–937 chuyển kết quả trùng token thành câu khẳng định “Hồ sơ giảng dạy nhấn mạnh…”. Đây là thành phần sinh lý do sai trực tiếp.

Đường điểm chuyên đề tại dòng 742–799 cũng so token và, nếu có kết quả semantic, nâng normalized specialty score tối thiểu bằng `0.82 + 0.18 × semanticSignal`. Qdrant có thể truy hồi văn bản chứa cụm từ dù cụm từ nằm trong câu phủ định. Rank boost ở dòng 462–529 được cộng riêng theo thứ hạng semantic có giới hạn. Vì vậy **retrieval, specialty score, rank boost và matchingReasons là bốn cơ chế khác nhau**; response P2 xác nhận ba tác động sau cùng cùng xuất hiện nhưng chưa có phép thử phản thực tế để quy phần trăm ảnh hưởng của riêng câu phủ định lên thứ hạng.

| Câu trong hồ sơ giả định | Kết luận đúng về chủ đề | Rủi ro của logic token hiện tại |
| --- | --- | --- |
| “Chưa có kinh nghiệm hình học không gian” | Không khẳng định thế mạnh | Vẫn có token chủ đề, có thể sinh lý do tích cực. |
| “Không chuyên hình học không gian” | Không khẳng định chuyên môn | “không” không được kiểm như phủ định có phạm vi. |
| “Chỉ dạy đại số, không dạy hình học không gian” | Mismatch hình học | Token hình học còn trong profile, có thể khẳng định sai. |
| “Thiếu bằng chứng chuyên môn hình học không gian” | Chưa rõ năng lực | Có thể diễn giải thành năng lực đã được chứng minh. |
| “Có thế mạnh hình học không gian” | Có thể giải thích tích cực | Cần đối chứng dương khi sửa. |

Năm câu trong bảng là **phân tích phản thực tế từ source**, không phải năm ca runtime đã chạy. Ca 920033 là ca runtime có bằng chứng trực tiếp. Các test hiện có (`TutorMatchingServiceTest`) kiểm câu tích cực và câu không có chủ đề nhưng không bao phủ chủ đề nằm trong mệnh đề phủ định.

## Ảnh hưởng và hướng xử lý trước P4

Lỗi này có thể khẳng định sai năng lực gia sư với Student và làm sai lập luận trong bài nghiên cứu. Trước P4, thêm tập regression phủ định và đối chứng dương; chặn lý do khẳng định khi cụm chủ đề chỉ xuất hiện trong mệnh đề phủ định. Sau đó đo riêng ảnh hưởng lên specialty score và semantic rank với snapshot cố định. Nếu sửa cả scoring/retrieval, phải version hóa thực nghiệm mới, không thay thế âm thầm P2/P3 trước sửa. P3 giữ nguyên source matching và Qdrant.
