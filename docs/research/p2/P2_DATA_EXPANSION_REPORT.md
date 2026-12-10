# P2 — mở rộng dữ liệu gia sư và bộ đánh giá AI Matching

Ngày kiểm thử: **2026-12-05**, chỉ trên Docker/localhost. Source HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`, worktree có thay đổi P0/P1/P2 chưa commit; không có bằng chứng binary Java đang chạy được build đúng từ HEAD. Không sửa thuật toán, weights, λ, P4/P5 artifacts hoặc baseline P1.

## A–B. PostgreSQL local và dữ liệu

`.env` trỏ `jdbc:postgresql://localhost:5432/kltn_db`; Docker `kltn-postgres` chạy PostgreSQL 16, volume local. Schema thực tế là `public` trong một DB `kltn_db`, không có hai DB vật lý `account_db`/`learning_db`. Scripts tách theo ownership dịch vụ và không giả định transaction xuyên hai DB. Port 5433 thuộc container khác, không sử dụng. Đã kiểm tra schema, FK, catalog, Search V2, trạng thái APPROVED và ID sequence trước ghi.

| SELECT kiểm chứng | Trước | Sau |
|---|---:|---:|
| `SELECT count(*) FROM tutors` | 30 | 60 |
| `SELECT count(*) FROM tutor_subject_registrations` | 44 | 74 |
| `SELECT count(*) FROM tutor_availabilities` | 95 | 155 |
| `SELECT count(*) FROM tutor_authorization_states WHERE status='APPROVED'` | 30 | 60 |
| P2 approved tutor/profile/registration | 0 | 30/30/30 |

Tutor IDs P2: `920032–920061` (user/profile/registration IDs do DB sinh, không giả định bằng nhau). 30 email `p2-tutor-XX@educonnect.invalid`, không có liên hệ thật. 26 mã phường TP.HCM, 6 category, môn Toán/Văn/Anh/Lý/Hóa/TOEIC/Java/Python/Spring Boot/CSDL; học phí đăng ký 120.000–450.000 VND/buổi; 54 level links, 41 teaching-mode links và 60 slot lịch. P2-06 thiếu bằng chứng số năm kinh nghiệm ở Account (`NULL`); Learning bắt buộc số nguyên nên seed dùng `0` làm sentinel chưa biết, không được diễn giải là xác minh 0 năm. 30 ứng dụng/hồ sơ được đặt APPROVED cho bộ synthetic local, không thể hiện quy trình duyệt người thật.

`GET /api/tutors/search-v2?page=0&size=50` → 200, `totalElements=60`; trang đầu có 30 P2. Query Toán 12/ONLINE (`subjectId=5&levelId=9&teachingMode=ONLINE`) → 200, 10 ứng viên gồm 5 P2 (`920032–920035`, `920037`). Đây là bằng chứng công khai từ API, vượt kiểm tra số INSERT.

## C. SQL, backup, DBeaver và rollback

Backup **trước INSERT**: `.runtime/p2-backup/kltn-db-before-p2-20261205-111805.dump`, `pg_dump -Fc`, 395.645 bytes, `pg_restore -l` đọc được 804 entries, SHA-256 `43d16f2fa366650384464e66e892ab6ad148e6f1fefceb371b3323f9668766ea`. Đây là snapshot toàn DB trước P2; chưa thử restore vào DB riêng nên chỉ xác nhận format/readability, không tuyên bố khôi phục đã thử. Không đẩy backup lên Git.

Seed source: [`p2-tutor-spec.mjs`](../../../scripts/research/p2-tutor-spec.mjs), generator [`p2-generate-seed.mjs`](../../../scripts/research/p2-generate-seed.mjs). DBeaver SQL theo thứ tự:

1. [`p2_synthetic_tutors_account.sql`](../../../backend/account-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_account.sql) — users, role, tutors, profiles, applications.
2. [`p2_synthetic_tutors_learning.sql`](../../../backend/learning-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_learning.sql) — authorization, modes, approved registrations, levels, availability.

Trong DBeaver, chọn connection Docker **localhost:5432 / kltn_db**, xác minh `SELECT current_database(), inet_server_addr(), inet_server_port()` và count trước; lưu backup, mở từng file bằng UTF-8, chạy toàn script với auto-commit phù hợp vì file tự có `BEGIN/COMMIT`. Mỗi script kiểm tra catalog và expected count; lỗi trước COMMIT phải `ROLLBACK` trong cùng connection. Không chạy development seed cũ vì nó có UPSERT/DELETE dữ liệu cũ. Trên local đã chạy hai script thành công, sau đó chạy lại: tất cả INSERT nghiệp vụ `0`, count không đổi. Hash trong manifest cho phép kiểm tra đúng file đã dùng.

Rollback khi thật sự cần: dừng writes mới, kiểm tra không có class/contract/feedback tham chiếu P2; backup trạng thái hiện tại; xóa riêng 54 Qdrant points P2 theo inventory (hoặc giữ lại nếu đang điều tra), xóa Learning theo thứ tự registration-level → registration, availability, modes, authorization; rồi Account application → profile/tutor/role/user, luôn lọc chính xác email `.invalid` P2 và kiểm tra row count trong từng transaction. Nếu có tham chiếu mới, dừng và lập kế hoạch migration riêng. `pg_restore` toàn DB sẽ ghi đè thay đổi sau P2 nên chỉ dùng trên clone cô lập sau khi kiểm tra. Không thực hiện rollback trong nhiệm vụ này.

## D. Qdrant

Collection local `tutor_capabilities_v1`, Qdrant 1.18.3, vector 768/Cosine, model payload `gemini-embedding-2`. Trước: 107 points. Snapshot trước sync `.runtime/p2-backup/tutor_capabilities_v1-6001823834465180-2026-12-05-04-24-14.snapshot`, 1.472.000 bytes, SHA-256 `13e17ec8afdd823b47e1491cb06e857113045b81e781850f9e3751b44dac5a4e`. STAFF `POST /api/ai/semantic/index/sync` → 200 trong 49.819 ms: 60 tutors, 161 capabilities, `indexed=54`, `skipped=107`, `failed=0`, `staleRemoved=0`. Sau: 161 points, gồm 54 của P2; 30 tutors có nhiều level/capability nên không mong đợi 30 points. Snapshot sau sync `.runtime/p2-backup/tutor_capabilities_v1-6001823834465180-2026-12-05-04-30-39.snapshot`, 1.877.504 bytes, SHA-256 `05b0567321e3129d1ecc31adf450f23e7ba7115c5917736c745bdda4edb2ed0a`.

[`P2_QDRANT_INVENTORY.json`](P2_QDRANT_INVENTORY.json) lưu toàn bộ 161 point IDs, tutor/capability/subject/level IDs, `documentHash`, `indexedAt`, model và dimensions; không lưu vector. Cả 107 point cũ khớp chính xác inventory P1 theo ID/hash/timestamp; digest cũ vẫn `7a42dfaee85d42b7fccd1ed389dd758eb139155d57c0852882443dcdfe101c05`. Digest 161 point mới được ghi trong inventory. Không reindex/xóa collection cũ.

## E–F. Runtime API và test

Đã dùng login Student và Staff development qua CSRF/JWT trong tiến trình script, không lưu hoặc ghi token/cookie/password vào evidence. Evidence request/response đã lược bí mật: `.runtime/p2-sync-evidence.json`, `.runtime/p2-runtime-match-evidence.json`. Script: [`p2-sync-local.mjs`](../../../scripts/research/p2-sync-local.mjs), [`p2-runtime-match.mjs`](../../../scripts/research/p2-runtime-match.mjs). Các lệnh chỉ gọi localhost. Một yêu cầu Gemini Analyze được dùng; model cấu hình `.env` là `gemini-3.5-flash-lite`, response 4.450 ms. Không ghi raw prompt chứa dữ liệu xác thực (prompt học tập không chứa bí mật).

| Case | API/request lược gọn | Response thực tế | Kết quả |
|---|---|---|---|
| Search V2 | `GET :8081/api/tutors/search-v2?subjectId=5&levelId=9&teachingMode=ONLINE` | 200; 10 ứng viên, 5 P2 | PASS |
| Analyze | `POST :8085/api/ai/matching/analyze`, nhu cầu Toán 12 online, hình học không gian, thứ 2 19–21h, max 260k | 200 `EXTRACTED`; Toán/lớp 12, lịch đúng, `budget.min=null,max=260000,target=260000`; 4.450 ms | PASS một ca |
| Ground | `POST /api/ai/matching/ground` từ Analyze response | 200 `GROUNDED`, ready, subject 5/level 9, budget max-only giữ nguyên; 242 ms | PASS |
| Match HARD/HARD | subject 5/level 9, online, lịch thứ 2 19–21h, `budgetMin=null,budgetMax=260000` | 200; 10→6 eligible; lịch loại 3, budget loại 2 (có giao nhau); P2-01 top 98%, semantic boost 3, lý do có bằng chứng/lịch/mode | PASS |
| Match SOFT/SOFT | cùng nhu cầu | 200; 10→10 eligible, không loại ngân sách/lịch; P2-01 top 98%, semantic used | PASS |
| Match SOFT lịch/HARD budget | cùng nhu cầu | 200; 10→8 eligible, budget loại 2 | PASS |
| No candidate | lịch Chủ nhật 00:01–00:02 HARD và budget max 1 VND HARD | 200; 10→0; `constraintFiltering.relaxationSuggestions` gợi ý nới lịch và ngân sách | PASS |

Sau Match, P2-02 xuất hiện với lý do “hồ sơ nhấn mạnh hình học không gian” dù mô tả chủ ý nói **không nêu kinh nghiệm** chuyên đề này. Đây là ca lexical/negation có thể gây giải thích quá mức; cần chấm độc lập và phân tích ở P3, không sửa ranking trong P2. Số lượng và vị trí gia sư mới không chứng minh chất lượng cao hơn P5. Không chạy frontend E2E mới trong P2; P0 đã có E2E riêng, runtime P2 ở đây là API.

AI service `./mvnw.cmd -q test` → exit 0; 341 tests, 0 failures/errors, 4 skipped theo 32 Surefire XML. Dataset verifier `node scripts/research/p2-verify-dataset.mjs` → PASS 100 queries, 700 pairs, 15/5 family split, 161 point metadata, 0 human labels. Seed idempotence và các API trên PASS. Không có thay đổi source nghiệp vụ hay test harness sản phẩm trong P2.

## G–I. Dataset, annotation và điều kiện P3

Dataset draft riêng: [`P2_QUERIES.json`](P2_QUERIES.json) 100 query từ 20 intent families × 5 biến thể; [`P2_CANDIDATE_SNAPSHOT.json`](P2_CANDIDATE_SNAPSHOT.json) 7 ứng viên cố định/query = 700 cặp, lấy từ universe Search V2 60 tutors (53 tutor xuất hiện trong ít nhất một cặp). Có HARD-ineligible, ca topic mismatch, lịch/ngân sách, lexical/semantic, thiếu bằng chứng kinh nghiệm. `P2_SPLIT_MANIFEST.json`: 15 families/75 queries TUNING, 5 families/25 queries TEST; paraphrase/biến thể của một nhu cầu luôn cùng split. Candidate snapshot giữ cùng tập ứng viên cho mọi thuật toán; đây là tập đánh giá được dựng từ API thực, chưa phải kết quả chạy B0–B4. [`P2_DATASET_MANIFEST.json`](P2_DATASET_MANIFEST.json) có SHA-256 từng file, canonical candidate hash và source hashes/provenance. Hash chỉ khóa bản nháp local; cần archive bất biến sau review.

[`P2_ANNOTATION_A.csv`](P2_ANNOTATION_A.csv), [`P2_ANNOTATION_B.csv`](P2_ANNOTATION_B.csv) có 700 dòng riêng, không điền nhãn; [`P2_ADJUDICATION.csv`](P2_ADJUDICATION.csv) có ô A/B/final/rationale trống. Rubric và cách làm mù tại [`P2_ANNOTATION_GUIDELINES.md`](P2_ANNOTATION_GUIDELINES.md). **HUMAN ANNOTATION PENDING**: chưa có hai người chấm, κ, phân xử, nhãn cuối, benchmark P2 hay kết luận cải thiện. Điều kiện P3 tại [`P2_READINESS_FOR_P3.md`](P2_READINESS_FOR_P3.md).

Các hạn chế còn lại: dataset toàn synthetic/local; 5 query variants trong mỗi family chia sẻ candidate set và phải tính CI theo query/family thích hợp; 25 query TEST chỉ là 5 families, cần thêm nguồn độc lập/time-separated để tăng external validity. Có 20 ca max 1 VND dự kiến empty nhưng chưa chạy đủ 100 query qua Match; không được ghi là runtime PASS cho từng ca. Chưa thử restore backup, chưa chứng minh provenance binary backend, chưa có đánh giá Gemini extraction trên gold độc lập. P4/P5 và P1 không thay đổi.
