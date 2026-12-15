# Tích hợp 30 gia sư P2 vào development seed KLTN

Ngày 2026-12-05. Phạm vi: Docker/PostgreSQL/Qdrant/Frontend **local**. Git HEAD `7fb2628f8cf2f4407d0ec0744263d045cd7ff2d5`, worktree đã có thay đổi P0/P1/P2 và các thay đổi của nhiệm vụ này; không commit, push, merge, reset, checkout hay thao tác VPS. Binary backend đang chạy không có provenance build tuyệt đối từ HEAD; mã seed mới được kiểm bằng SQL, Java tests và database scratch.

## 1. Nghiên cứu cũ đã dùng

| Tài liệu/artifact | Nội dung dùng | Quyết định |
|---|---|---|
| `docs/research/P0_AI_MATCHING_REVIEW_AUDIT.md` mục J.6 | Budget max-only đã FIXED, E2E P0 PASS, API Analyze/Ground/Match | Giữ nguyên fix và thuật toán; thử lại đúng các ca liên quan dữ liệu mới. |
| `docs/research/p1/` gồm baseline manifest, protocol, readiness, inventory | P4/P5 immutable, 107 point P1, protocol split/annotation | Không chạy lại P5, không sửa manifest P1; so 107 point cũ theo ID/hash/timestamp. |
| `docs/research/p2/` gồm report, manifest, queries, 700 pairs, A/B | 30 P2 synthetic, 20 nhóm nhu cầu, các ca khó, nhãn người chấm trống | Giữ toàn bộ bản P2 đầu; tạo snapshot `kltn-v2` khi bằng chứng hồ sơ thay đổi. |
| `backend/ai-service/scripts/p4/` và `p5-run-1.json`, `p5-run-2.json` | Bằng chứng benchmark lịch sử và công cụ tái lập | Không chỉnh hoặc chạy lại benchmark. |
| Account/Learning development SQL, P2 research SQL, generator/spec | Thứ tự FK, APPROVED, catalog, ID bridge qua email/user/profile | Nạp canonical P2 trong hai DevelopmentDataLoader `dev`; research SQL cũ không tự nạp. |

Đã rà phần AI Matching, API, frontend card/detail và các audit Markdown liên quan trong phạm vi này. Không điều tra lại bốn SHA lịch sử P1 hoặc đánh giá P4/P5.

## 2. Seed trước/sau và idempotence

Trước thay đổi, Account `DevelopmentDataLoader` nạp `development_accounts.sql` rồi `development_users.sql`; Learning nạp `development_learning.sql`. Hai SQL `db/dev-data/research/p2_synthetic_tutors_*.sql` không được nạp tự động. Sau thay đổi, từng loader nạp thêm `db/dev-data/development_p2_tutors.sql` của **chính dịch vụ đó** sau seed gốc. Không đưa dữ liệu vào Flyway. Chỉ một luồng tự động nạp P2; SQL research gốc giữ làm bằng chứng và chỉ chạy thủ công khi chủ ý.

Canonical seed được sinh từ [`p2-tutor-spec.mjs`](../../../scripts/research/p2-tutor-spec.mjs) và [`p2-kltn-profile-spec.mjs`](../../../scripts/research/p2-kltn-profile-spec.mjs) bằng [`p2-generate-kltn-development-seed.mjs`](../../../scripts/research/p2-generate-kltn-development-seed.mjs). Account [SQL](../../../backend/account-service/src/main/resources/db/dev-data/development_p2_tutors.sql) dùng email `.invalid` ổn định để `INSERT ... ON CONFLICT` cập nhật tên/bio đúng 30 hồ sơ hiện có; User/Tutor/Profile/Application có cùng user ID, không giả định tutor/profile/registration ID bằng nhau. Learning [SQL](../../../backend/learning-service/src/main/resources/db/dev-data/development_p2_tutors.sql) giữ môn/cấp/lịch/giá/mode, chỉ cập nhật description và chèn bản ghi thiếu bằng `NOT EXISTS`/`ON CONFLICT DO NOTHING`.

**Fresh-seed simulation:** khôi phục backup trước P2 vào database tạm `kltn_p2_seed_test` (30 tutor), chạy hai canonical SQL: thêm 30 Account tutors, 30 Learning registrations, 54 level links, 60 lịch; kết quả 60 tutors/30 P2 registrations. Database tạm đã xóa. Trên `kltn_db` đã có P2, lần chạy đầu cập nhật 30 tên/bio/description, không tăng count; lần chạy lại 0 user/registration/level/mode/availability mới, `UPDATE description=0`, tổng vẫn 60. Đây là kiểm chứng SQL từ trạng thái 30 và 60; chưa khởi động lại hai service bằng binary mới chỉ để kiểm `@Profile(dev)`.

## 3. 30 hồ sơ đã chuẩn hóa

Tên/bio hiển thị không chứa mã P2. Không tạo bằng cấp/chứng chỉ/thành tích giả. `tutors.education` và trường học/major trong application của 30 P2 đặt `NULL` vì chưa có bằng chứng. P2-06 vẫn `experience_years=NULL` ở Account và sentinel `0` bắt buộc trong Learning, không được diễn giải là đã xác minh 0 năm. Các mã nghiên cứu tiếp tục nằm trong email/source event và bảng mapping sau.

| Mã / tutor ID | Tên giả lập | Môn | Điểm khác biệt giữ lại |
|---|---|---|---|
| P2-01 / 920032 | Nguyễn Minh Kha | Toán | Hình học không gian, vector. |
| P2-02 / 920033 | Trần Gia Bảo | Toán | Mạnh đại số; **chưa có nhiều kinh nghiệm hình không gian**. |
| P2-03 / 920034 | Lê Hoàng Phúc | Toán | Đúng chuyên đề, vướng lịch thứ 2 HARD. |
| P2-04 / 920035 | Phạm Quốc Huy | Toán | Đúng chuyên đề/lịch, vượt trần ngân sách 260k. |
| P2-05 / 920036 | Võ Thanh An | Toán | Chỉ lớp 10–11. |
| P2-06 / 920037 | Đặng Nhật Minh | Toán | Có tài liệu hình học, thiếu bằng chứng số năm kinh nghiệm. |
| P2-07 / 920038 | Bùi Thảo Nguyên | Văn | Phân tích nhân vật và dẫn chứng. |
| P2-08 / 920039 | Huỳnh Ngọc Lan | Văn | Nghị luận xã hội, khác phân tích tác phẩm. |
| P2-09 / 920040 | Đỗ Khánh Vy | Văn | Nền tảng lớp 10–11, sửa diễn đạt. |
| P2-10 / 920041 | Nguyễn Hải Yến | Văn | Điểm nhìn trần thuật, mức phí cao. |
| P2-11 / 920042 | Trần Bảo Trâm | Anh | Phát âm và hội thoại nền tảng. |
| P2-12 / 920043 | Lê Đức Quang | Anh | Đọc hiểu THPT. |
| P2-13 / 920044 | Phan Minh Châu | Anh | Sửa bản nháp viết, semantic evidence mạnh. |
| P2-14 / 920045 | Vũ Hồng Anh | Anh | Nhiều keyword nhưng chủ yếu flashcard/ngữ pháp. |
| P2-15 / 920046 | Ngô Thành Đạt | Lý | Điện xoay chiều/RLC. |
| P2-16 / 920047 | Mai Quốc Việt | Lý | Dao động; ít bằng chứng điện xoay chiều. |
| P2-17 / 920048 | Cao Minh Tú | Lý | Nền tảng lớp 10–11. |
| P2-18 / 920049 | Đinh Thu Hà | Hóa | Chuỗi chuyển hóa hữu cơ. |
| P2-19 / 920050 | Lý Hoàng Nam | Hóa | Điện phân, mức phí cao. |
| P2-20 / 920051 | Tạ Ngọc Mai | Hóa | Mol và dung dịch lớp 10–11. |
| P2-21 / 920052 | Nguyễn Bảo Linh | TOEIC | Listening Part 2–4. |
| P2-22 / 920053 | Trịnh Minh Tâm | TOEIC | Reading Part 5–7, không tập trung nghe. |
| P2-23 / 920054 | Hoàng Gia Hân | TOEIC | Đề đủ thời lượng, điểm mục tiêu cao. |
| P2-24 / 920055 | Phạm Anh Khoa | Java | OOP cho người mới. |
| P2-25 / 920056 | Nguyễn Trọng Kiên | Java | Concurrency/REST, không có tối thứ 2. |
| P2-26 / 920057 | Lâm Đức Hòa | Java | Cấu trúc dữ liệu; ít bằng chứng Spring Security. |
| P2-27 / 920058 | Võ Quỳnh Như | Python | Pandas và dữ liệu. |
| P2-28 / 920059 | Đoàn Minh Đức | Python | Automation/pytest, khác pandas. |
| P2-29 / 920060 | Hồ Nhật Quang | Spring Boot | JWT cookie, CSRF, RBAC. |
| P2-30 / 920061 | Dương Khánh Linh | CSDL | Chuẩn hóa và execution plan. |

## 4. PostgreSQL, backup và rollback

Đã xác minh Docker `kltn-postgres` PostgreSQL 16 ở localhost:5432, `.env` `DB_URL=jdbc:postgresql://localhost:5432/kltn_db`, không dùng 5433/VPS. Backup **trước ghi**: `.runtime/p2-kltn-backup/kltn-before-p2-kltn.dump`, 402.767 bytes, `pg_restore -l` đọc được, SHA-256 `d0f96a6b4bb375b903050c40c73db7fad3d1a36225e938f41301b3a2171c06a4`. Đây là snapshot có 60 tutor trước chuẩn hóa; chưa thực hiện restore lên DB chính.

| SELECT | Trước | Sau |
|---|---:|---:|
| tutors toàn DB | 60 | 60 |
| 30 email P2 có tên `Gia sư mô phỏng…` | 30 | 0 |
| P2 tên khác nhau / APPROVED Tutor+Profile+Authorization | 30 / 30 | 30 / 30 |
| subject registrations toàn DB | 74 | 74 |
| availability toàn DB | 155 | 155 |
| P2 description chứa mã `P2-` | 0 | 0 |

Rollback nếu cần: giữ backup trên, dừng các write mới, xác minh DB local và lấy snapshot trạng thái mới trước khi thay đổi. Khôi phục **chỉ** các cột P2 đã sửa từ bản trước cập nhật (users.full_name/bio, tutors.bio/education, tutor_profiles.bio, tutor_applications các trường mô tả, Learning registration.description) trong transaction có kiểm tra 30 email. Qdrant sẽ cần sync lại những documentHash tương ứng; không restore toàn collection/DB khi có phát sinh mới. Không rollback trong nhiệm vụ này.

## 5. Qdrant và research snapshot mới

Trước sync: 161 points; snapshot `.runtime/p2-kltn-backup/tutor_capabilities_v1-6001823834465180-2026-12-05-04-47-46.snapshot`, SHA-256 `31d056df59b80be8eba297e8a8bc531d70d70656ec9c18f619b824591b53f5da`. Staff `POST /api/ai/semantic/index/sync` → 200, 43.429 ms, 161 capabilities xét, **54 updated/107 skipped/0 failed/0 stale removed**. Sau: 161 points; snapshot `.runtime/p2-kltn-backup/tutor_capabilities_v1-6001823834465180-2026-12-05-04-51-28.snapshot`, SHA-256 `52e53b8147549ac312c0b13fd3348620439e6b0e48efe16451366f6c530046c3`. 54 point P2 giữ ID nhưng đổi `documentHash/indexedAt`; 107 point cũ giữ nguyên metadata. Digest mới của 161 dòng `pointId|documentHash` đã sort: `00a1d2c3ca08af36cf70c252fca387fc9e11207aae4c2a374d2ad6902fbf6a6d`.

Bộ P2 gốc (`P2_QUERIES.json`, 700-pair snapshot, A/B, manifest, inventory, report) **không ghi đè**. Phiên bản mới ở [`kltn-v2/manifest.json`](kltn-v2/manifest.json), [`candidate-snapshot.json`](kltn-v2/candidate-snapshot.json), [`qdrant-inventory.json`](kltn-v2/qdrant-inventory.json), A/B/adjudication mới và README. Giữ nguyên 100 query IDs, 700 pair IDs, 20 family và split; **410 pair evidence** của P2 đổi theo hồ sơ, **290 pair evidence** cũ giữ nguyên. 54 Qdrant document hash đổi; annotation A/B mới vẫn **0 human labels**. Verifier [`p2-verify-kltn-snapshot.mjs`](../../../scripts/research/p2-verify-kltn-snapshot.mjs) PASS; không chạy benchmark B0–B4.

## 6. Runtime và kiểm thử

Evidence API lược bí mật nằm trong `.runtime/p2-kltn-backup/sync-evidence.json`, `runtime-match-evidence.json`, `search-v2-correction.json`; không lưu cookie/token/password. `.env` cấu hình Gemini generation `gemini-3.5-flash-lite`; Analyze một request tiếng Việt 5.426 ms. Search V2 theo Toán 12/ONLINE → HTTP 200, 10 ứng viên trong đó 5 P2 với tên mới. Một harness P2 ban đầu tìm mã `P2-` trong tên nên báo `p2Ids=[]` dù Match đã trả P2 IDs; sửa harness mới dùng dải ID rồi kiểm tra Search V2 riêng. Đây là lỗi harness, không phải lỗi dữ liệu.

| Ca | Kết quả thực tế | Trạng thái |
|---|---|---|
| Analyze → Ground | 200 `EXTRACTED` Toán/lớp 12/lịch thứ 2 19–21h/budget max-only 260k → 200 `GROUNDED` subject 5/level 9, giữ `min=null,max=260000` | PASS một ca |
| Match HARD lịch + ngân sách | HTTP 200; 10→6 eligible, P2 có trong ranking, semantic used | PASS |
| Match SOFT cả hai | HTTP 200; 10→10 eligible, semantic used | PASS |
| HARD chỉ ngân sách | HTTP 200; 10→8 eligible | PASS |
| Empty HARD | HTTP 200; 10→0, gợi ý nới lịch và ngân sách | PASS |
| Java Search V2 | Account 5/5; Learning 3/3, 0 lỗi | PASS |
| Frontend build | `npm run build` exit 0 | PASS |
| Playwright Chromium headless riêng | Thẻ Nguyễn Minh Kha và trang chi tiết: tên/bio/môn/giá/lịch/avatar chữ cái, screenshot `frontend-web/test-results/p2-kltn/` | **1/1 PASS** sau sửa thời gian chờ harness |
| Dataset integrity | P2 gốc verifier PASS; `kltn-v2` 100/700, 410 changed/290 unchanged, 161 points, 0 labels | PASS cấu trúc |

Playwright lần đầu timeout assertion 5 giây khi đồng thời chạy build/Java tests; trace khi đó cho thấy request detail-v2 chưa trả, sau đó endpoint đúng trả 200. Harness được sửa chờ response cụ thể rồi test PASS. Vì Playwright dọn output directory ở lần chạy lại, trace thất bại đầu không còn file; hai screenshot PASS có ở output hiện tại. Không coi lần thất bại đó là lỗi sản phẩm. Avatar URL vẫn `null` cho P2; các giao diện dùng avatar minh họa bằng chữ cái tên, không dùng ảnh thật. `PublicTutorProfilePage` được chỉnh lấy hai chữ cái cuối giống marketplace/home để hình đại diện nhất quán. Không redesign UI.

**Vấn đề P3 còn lại:** P2-02 vẫn được lý do Match mô tả “nhấn mạnh hình học không gian” mặc dù bio nói *chưa có nhiều kinh nghiệm* ở chuyên đề này. Đây là lỗi diễn giải phủ định của lý do/lexical và có thể ảnh hưởng đánh giá chất lượng; không thay ranking trong nhiệm vụ dữ liệu. Human A/B labels, κ, adjudication và so sánh held-out vẫn PENDING. Không tuyên bố chất lượng AI tăng.

## 7. Rà soát và dọn dẹp file

Đã kiểm tra references/import trong loaders, generator, test và tài liệu. Không xóa file dựa trên tiền tố P0/P1/P2. Các file `db/dev-data/research` không nằm trong loaders; canonical `development_p2_tutors.sql` là nguồn tự động duy nhất. Không có dependency bị chuyển sang SQL research gốc. `git diff --name-only` không có xóa P1/P4/P5; `git status` cho thấy các thay đổi P0/P1 có sẵn và file P2 mới, không commit.

| Nhóm | File | Lý do / vị trí |
|---|---|---|
| KEEP | Hai `DevelopmentDataLoader.java`, hai `development_p2_tutors.sql`, `p2-tutor-spec.mjs`, `p2-kltn-profile-spec.mjs`, generator canonical | Seed `dev` và tái tạo 30 hồ sơ đúng ownership, kiểm thử từ 30 và 60. |
| KEEP | `p2-build-kltn-snapshot.mjs`, `p2-verify-kltn-snapshot.mjs`, `p2-kltn-sync-local.mjs`, `p2-kltn-runtime-match.mjs`, Playwright spec/config | Tái lập snapshot và runtime, không phụ thuộc Chrome cá nhân. |
| ARCHIVE | P0 report/harness; toàn bộ `docs/research/p1/`; P4/P5 artifacts và `p5-run-1/2.json` | Bằng chứng lịch sử, không sửa/xóa. |
| ARCHIVE | Hai SQL `db/dev-data/research/p2_synthetic_tutors_*.sql`, `p2-generate-seed.mjs`, P2 original report/dataset/manifest/A/B | Bằng chứng P2 ban đầu và provenance; không tự động nạp. |
| ARCHIVE | `docs/research/p2/kltn-v2/`; backup PostgreSQL và Qdrant trước/sau ở `.runtime/p2-kltn-backup/`; screenshot PASS ở `frontend-web/test-results/p2-kltn/` | Bằng chứng phiên bản sau chuẩn hóa, rollback và E2E. |
| DELETE | Database scratch `kltn_p2_seed_test` | Đã xóa sau khi xác nhận 60 tutors và 30 P2 registrations trên clone. |
| DELETE (chưa thực hiện) | `frontend-web/dist/`, `frontend-web/test-results/p2-kltn/.last-run.json` | File build/metadata có thể tái tạo; **automatic approval review từ chối** lệnh xóa dù đã kiểm path. Giữ nguyên, không tìm cách khác để vượt chặn. |
| CHƯA XÓA | Các script P2 generator/runtime và SQL research gốc | Còn dependency nghiên cứu/provenance; không đủ cơ sở xếp DELETE. |

Sau rà soát, SQL idempotence, SELECT 60 tutors, Search V2, Qdrant 161 points, API Match, Java tests, frontend build, Playwright và hai dataset verifiers đều PASS như bảng trên. Việc xóa hai file tạm được đề xuất còn **BLOCKED bởi automatic approval review**; vì vậy không tuyên bố dọn dẹp đã hoàn tất tuyệt đối.
