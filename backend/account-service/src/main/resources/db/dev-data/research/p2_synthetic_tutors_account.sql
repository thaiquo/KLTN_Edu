BEGIN;
DO $$ BEGIN
  IF current_database() <> 'kltn_db' THEN RAISE EXCEPTION 'P2 seed requires verified local kltn_db'; END IF;
END $$;

-- Run only against the verified local Docker PostgreSQL after a tested backup.
-- Preview: SELECT count(*) FROM users WHERE email LIKE 'p2-tutor-%@educonnect.invalid';
CREATE TEMP TABLE p2_seed (code text, email text, commune_code text, bio text, experience_years integer) ON COMMIT DROP;
INSERT INTO p2_seed VALUES
  ('P2-01', 'p2-tutor-01@educonnect.invalid', 'HCM_SAI_GON', 'P2-01 dạy hình học không gian qua mô hình tọa độ và hình vẽ.', 6),
  ('P2-02', 'p2-tutor-02@educonnect.invalid', 'HCM_BEN_THANH', 'P2-02 mạnh đại số và hàm số lớp 12.', 5),
  ('P2-03', 'p2-tutor-03@educonnect.invalid', 'HCM_CAU_ONG_LANH', 'P2-03 kèm hình học không gian theo bài vận dụng.', 8),
  ('P2-04', 'p2-tutor-04@educonnect.invalid', 'HCM_BAN_CO', 'P2-04 chuyên hình học không gian nâng cao.', 9),
  ('P2-05', 'p2-tutor-05@educonnect.invalid', 'HCM_XUAN_HOA', 'P2-05 củng cố Toán lớp 10 và 11 tại nhà.', 2),
  ('P2-06', 'p2-tutor-06@educonnect.invalid', 'HCM_NHIEU_LOC', 'P2-06 luyện thi Toán có tài liệu hình học.', NULL),
  ('P2-07', 'p2-tutor-07@educonnect.invalid', 'HCM_TAN_DINH', 'P2-07 hướng dẫn đọc hiểu và nghị luận văn học.', 7),
  ('P2-08', 'p2-tutor-08@educonnect.invalid', 'HCM_CHO_QUAN', 'P2-08 luyện viết nghị luận xã hội.', 4),
  ('P2-09', 'p2-tutor-09@educonnect.invalid', 'HCM_AN_DONG', 'P2-09 hỗ trợ diễn đạt và chính tả.', 3),
  ('P2-10', 'p2-tutor-10@educonnect.invalid', 'HCM_CHO_LON', 'P2-10 giảng dạy văn học hiện đại nâng cao.', 9),
  ('P2-11', 'p2-tutor-11@educonnect.invalid', 'HCM_BINH_TAY', 'P2-11 dạy tiếng Anh nền tảng và phát âm.', 3),
  ('P2-12', 'p2-tutor-12@educonnect.invalid', 'HCM_HOA_HUNG', 'P2-12 luyện đọc hiểu tiếng Anh THPT.', 6),
  ('P2-13', 'p2-tutor-13@educonnect.invalid', 'HCM_VUON_LAI', 'P2-13 sửa viết tiếng Anh học thuật cơ bản.', 5),
  ('P2-14', 'p2-tutor-14@educonnect.invalid', 'HCM_PHU_THO_HOA', 'P2-14 luyện từ vựng và ngữ pháp kỳ thi THPT.', 4),
  ('P2-15', 'p2-tutor-15@educonnect.invalid', 'HCM_TAN_SON_NHI', 'P2-15 dạy điện xoay chiều theo thí nghiệm.', 7),
  ('P2-16', 'p2-tutor-16@educonnect.invalid', 'HCM_TAN_SON_HOA', 'P2-16 chuyên cơ học và dao động.', 5),
  ('P2-17', 'p2-tutor-17@educonnect.invalid', 'HCM_BAY_HIEN', 'P2-17 kèm Vật lý nền tảng.', 2),
  ('P2-18', 'p2-tutor-18@educonnect.invalid', 'HCM_GIA_DINH', 'P2-18 hướng dẫn hóa hữu cơ qua sơ đồ phản ứng.', 6),
  ('P2-19', 'p2-tutor-19@educonnect.invalid', 'HCM_BINH_THANH', 'P2-19 luyện đề Hóa nâng cao.', 8),
  ('P2-20', 'p2-tutor-20@educonnect.invalid', 'HCM_THANH_MY_TAY', 'P2-20 dạy mol và dung dịch từ nền tảng.', 3),
  ('P2-21', 'p2-tutor-21@educonnect.invalid', 'HCM_HANH_THONG', 'P2-21 luyện TOEIC Listening cho mục tiêu 650.', 4),
  ('P2-22', 'p2-tutor-22@educonnect.invalid', 'HCM_GO_VAP', 'P2-22 hướng dẫn TOEIC Reading Part 5-7.', 6),
  ('P2-23', 'p2-tutor-23@educonnect.invalid', 'HCM_AN_NHON', 'P2-23 luyện TOEIC điểm cao có kiểm tra tiến bộ.', 9),
  ('P2-24', 'p2-tutor-24@educonnect.invalid', 'HCM_THU_DUC', 'P2-24 dạy Java OOP từ ví dụ nhỏ.', 3),
  ('P2-25', 'p2-tutor-25@educonnect.invalid', 'HCM_LINH_XUAN', 'P2-25 mentor Java concurrency và backend.', 7),
  ('P2-26', 'p2-tutor-26@educonnect.invalid', 'HCM_HIEP_BINH', 'P2-26 luyện cú pháp Java và thuật toán.', 5),
  ('P2-27', 'p2-tutor-27@educonnect.invalid', 'HCM_SAI_GON', 'P2-27 dạy Python xử lý dữ liệu.', 4),
  ('P2-28', 'p2-tutor-28@educonnect.invalid', 'HCM_BEN_THANH', 'P2-28 hướng dẫn Python automation và kiểm thử.', 6),
  ('P2-29', 'p2-tutor-29@educonnect.invalid', 'HCM_AN_DONG', 'P2-29 mentor Spring Boot Security.', 8),
  ('P2-30', 'p2-tutor-30@educonnect.invalid', 'HCM_GIA_DINH', 'P2-30 dạy thiết kế cơ sở dữ liệu quan hệ.', 7);

DO $$ BEGIN
 IF (SELECT count(*) FROM p2_seed s JOIN administrative_communes c ON c.code=s.commune_code WHERE c.province_code='HO_CHI_MINH') <> 30 THEN
  RAISE EXCEPTION 'P2 commune catalog mismatch';
 END IF;
 IF EXISTS (SELECT 1 FROM users u JOIN p2_seed s ON lower(u.email)=s.email LEFT JOIN tutors t ON t.user_id=u.id WHERE t.id IS NULL) THEN
  RAISE EXCEPTION 'P2 email collision with non-tutor user';
 END IF;
END $$;
INSERT INTO users (email,password,full_name,province_code,province,commune_code,commune,bio,email_verified,account_status,created_at,updated_at)
SELECT s.email,'$2a$12$Snmh438f0RsYDwy.4PyIuOMTnVjN3J/teZxEkLp1x8JMiqz5hO4KW',
  'Gia sư mô phỏng '||s.code,'HO_CHI_MINH',p.name,c.code,c.name,s.bio,true,'ACTIVE',current_timestamp,current_timestamp
FROM p2_seed s JOIN administrative_communes c ON c.code=s.commune_code JOIN administrative_provinces p ON p.code=c.province_code
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE lower(u.email)=s.email);
INSERT INTO user_roles(user_id,role)
SELECT u.id,'TUTOR' FROM p2_seed s JOIN users u ON lower(u.email)=s.email
ON CONFLICT (user_id,role) DO NOTHING;
INSERT INTO tutors(user_id,bio,education,experience_years,verification_status,status,created_at,updated_at)
SELECT u.id,s.bio,'Hồ sơ giả lập phục vụ nghiên cứu',s.experience_years,'APPROVED','APPROVED',current_timestamp,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email
WHERE NOT EXISTS (SELECT 1 FROM tutors t WHERE t.user_id=u.id);
INSERT INTO tutor_profiles(user_id,active,bio,created_at,updated_at)
SELECT u.id,true,s.bio,current_timestamp,current_timestamp FROM p2_seed s JOIN users u ON lower(u.email)=s.email
WHERE NOT EXISTS (SELECT 1 FROM tutor_profiles p WHERE p.user_id=u.id);
INSERT INTO tutor_applications(user_id,status,bio,education_level,institution,major,experience_summary,submitted_at,reviewed_at,review_note,created_at,updated_at)
SELECT u.id,'APPROVED',s.bio,'Không xác minh','Hồ sơ mô phỏng P2','Dữ liệu nghiên cứu',
  CASE WHEN s.experience_years IS NULL THEN 'Chưa có bằng chứng số năm kinh nghiệm' ELSE 'Số năm trong hồ sơ mô phỏng: '||s.experience_years END,
  current_timestamp,current_timestamp,'Approved synthetic local research seed',current_timestamp,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email
WHERE NOT EXISTS (SELECT 1 FROM tutor_applications a WHERE a.user_id=u.id);
DO $$ BEGIN
 IF (SELECT count(*) FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutors t ON t.user_id=u.id AND t.status='APPROVED' JOIN tutor_profiles p ON p.user_id=u.id AND p.active) <> 30
 THEN RAISE EXCEPTION 'P2 account verification failed'; END IF;
END $$;
SELECT count(*) AS p2_users FROM users WHERE email LIKE 'p2-tutor-%@educonnect.invalid';
SELECT count(*) AS p2_approved_tutors FROM tutors t JOIN users u ON u.id=t.user_id WHERE u.email LIKE 'p2-tutor-%@educonnect.invalid' AND t.status='APPROVED';
COMMIT;
