BEGIN;
DO $$ BEGIN
  IF current_database() <> 'kltn_db' THEN RAISE EXCEPTION 'P2 seed requires verified local kltn_db'; END IF;
END $$;

-- Run after the Account script, on the verified local Learning schema.
-- Preview: SELECT count(*) FROM tutor_subject_registrations WHERE tutor_email LIKE 'p2-tutor-%@educonnect.invalid';
CREATE TEMP TABLE p2_seed (code text, email text, category_code text, subject_code text, levels text[], experience_years integer, tuition_min numeric, tuition_max numeric, modes text[], slots text, description text) ON COMMIT DROP;
INSERT INTO p2_seed VALUES
  ('P2-01', 'p2-tutor-01@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_12','NATIONAL_EXAM'], 6, 180000, 250000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:30;4@18:00-21:30', 'Dựng hình chóp và lăng trụ, tìm góc giữa đường thẳng và mặt phẳng, kiểm tra lời giải bằng vector; có bộ bài tập tăng dần cho lớp 12.'),
  ('P2-02', 'p2-tutor-02@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_12'], 5, 170000, 230000, ARRAY['ONLINE'], '2@18:00-21:30;6@18:00-21:30', 'Khảo sát hàm số, cực trị, mũ logarit và giải phương trình; hồ sơ không nêu kinh nghiệm hình học không gian dù cùng môn và cấp.'),
  ('P2-03', 'p2-tutor-03@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_12','NATIONAL_EXAM'], 8, 210000, 290000, ARRAY['ONLINE','OFFLINE'], '3@18:00-21:30;5@18:00-21:30', 'Có giáo án khoảng cách điểm đến mặt phẳng, thể tích và tọa độ Oxyz; lịch chỉ thứ 3 và thứ 5, không bao phủ thứ 2 bắt buộc.'),
  ('P2-04', 'p2-tutor-04@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_12'], 9, 320000, 420000, ARRAY['ONLINE'], '2@18:00-21:30;4@18:00-21:30', 'Hướng dẫn dựng hình và chứng minh quan hệ vuông góc cho học sinh khá giỏi; học phí tối thiểu vượt trần 260000 dù lịch và chuyên đề phù hợp.'),
  ('P2-05', 'p2-tutor-05@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_10','GRADE_11'], 2, 120000, 180000, ARRAY['OFFLINE'], '2@14:00-17:00;7@08:00-11:00', 'Chuyên phương trình bậc hai, bất đẳng thức cơ bản và kỹ năng trình bày; không nhận lớp 12 để thử lọc cấp học.'),
  ('P2-06', 'p2-tutor-06@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'MATHEMATICS', ARRAY['GRADE_12'], 0, 190000, 260000, ARRAY['ONLINE'], '2@18:00-21:30;4@18:00-21:30', 'Mô tả bài học về vector và hình không gian rõ ràng nhưng không có bằng chứng số năm kinh nghiệm cá nhân; cần đánh dấu thiếu dữ liệu, không tự gán nhãn 0.'),
  ('P2-07', 'p2-tutor-07@educonnect.invalid', 'HIGH_SCHOOL_SOCIAL', 'LITERATURE', ARRAY['GRADE_11','GRADE_12'], 7, 200000, 280000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;5@18:00-21:00', 'Phân tích hình tượng nhân vật, lập luận theo luận điểm và dùng dẫn chứng chính xác cho bài nghị luận lớp 12.'),
  ('P2-08', 'p2-tutor-08@educonnect.invalid', 'HIGH_SCHOOL_SOCIAL', 'LITERATURE', ARRAY['GRADE_12','NATIONAL_EXAM'], 4, 150000, 220000, ARRAY['ONLINE'], '3@18:30-21:30;7@09:00-12:00', 'Rèn tìm ý, phản biện và tổ chức đoạn văn 200 chữ; cùng môn nhưng thiên nghị luận xã hội thay vì phân tích tác phẩm.'),
  ('P2-09', 'p2-tutor-09@educonnect.invalid', 'HIGH_SCHOOL_SOCIAL', 'LITERATURE', ARRAY['GRADE_10','GRADE_11'], 3, 140000, 200000, ARRAY['OFFLINE'], '4@15:00-18:00;8@08:00-11:00', 'Kèm học sinh lớp 10-11 đọc văn bản, viết câu và sửa lỗi diễn đạt theo từng bản nháp.'),
  ('P2-10', 'p2-tutor-10@educonnect.invalid', 'HIGH_SCHOOL_SOCIAL', 'LITERATURE', ARRAY['GRADE_12'], 9, 300000, 400000, ARRAY['ONLINE'], '2@18:00-21:00;6@18:00-21:00', 'So sánh điểm nhìn trần thuật và ngôn ngữ nghệ thuật trong truyện Việt Nam hiện đại, cung cấp rubric phân tích đoạn trích.'),
  ('P2-11', 'p2-tutor-11@educonnect.invalid', 'HIGH_SCHOOL_LANGUAGE', 'ENGLISH', ARRAY['GRADE_10','GRADE_11'], 3, 130000, 190000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;4@18:00-21:00', 'Rèn thì cơ bản, âm cuối và phản xạ hội thoại ngắn; không quảng bá luyện thi IELTS/TOEIC.'),
  ('P2-12', 'p2-tutor-12@educonnect.invalid', 'HIGH_SCHOOL_LANGUAGE', 'ENGLISH', ARRAY['GRADE_12'], 6, 220000, 300000, ARRAY['ONLINE'], '3@18:00-21:00;5@18:00-21:00', 'Dạy scanning, skimming, suy luận ngữ cảnh và quản lý thời gian phần đọc hiểu kỳ thi tốt nghiệp.'),
  ('P2-13', 'p2-tutor-13@educonnect.invalid', 'HIGH_SCHOOL_LANGUAGE', 'ENGLISH', ARRAY['GRADE_11','GRADE_12'], 5, 180000, 250000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;7@09:00-12:00', 'Cho phản hồi từng bản nháp về cấu trúc đoạn, coherence và lỗi ngữ pháp; lexical chung yếu nhưng bằng chứng gần nhu cầu viết.'),
  ('P2-14', 'p2-tutor-14@educonnect.invalid', 'HIGH_SCHOOL_LANGUAGE', 'ENGLISH', ARRAY['GRADE_12'], 4, 180000, 260000, ARRAY['ONLINE'], '2@18:00-21:00;4@18:00-21:00', 'Hồ sơ nhắc nhiều từ khóa reading, writing, speaking nhưng chủ yếu luyện flashcard và chọn đáp án ngữ pháp; cần kiểm tra lexical cao nhưng chuyên môn hẹp.'),
  ('P2-15', 'p2-tutor-15@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'PHYSICS', ARRAY['GRADE_11','GRADE_12'], 7, 200000, 280000, ARRAY['ONLINE','OFFLINE'], '2@18:30-21:30;4@18:30-21:30', 'Giải thích pha, điện áp, cộng hưởng RLC bằng sơ đồ và dữ liệu đo giả lập; luyện bài điện xoay chiều lớp 12.'),
  ('P2-16', 'p2-tutor-16@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'PHYSICS', ARRAY['GRADE_12','NATIONAL_EXAM'], 5, 170000, 240000, ARRAY['ONLINE'], '3@18:00-21:00;6@18:00-21:00', 'Dạy con lắc, bảo toàn năng lượng và đồ thị dao động; ít bằng chứng về điện xoay chiều dù cùng Vật lý 12.'),
  ('P2-17', 'p2-tutor-17@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'PHYSICS', ARRAY['GRADE_10','GRADE_11'], 2, 130000, 190000, ARRAY['OFFLINE'], '5@15:00-18:00;8@08:00-11:00', 'Giải thích lực, chuyển động và cách đọc đồ thị vận tốc cho học sinh lớp 10-11 cần lấy lại gốc.'),
  ('P2-18', 'p2-tutor-18@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'CHEMISTRY', ARRAY['GRADE_11','GRADE_12'], 6, 190000, 270000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;5@18:00-21:00', 'Phân biệt nhóm chức, lập chuỗi chuyển hóa và cân bằng phản ứng hữu cơ; có bài tập nhận diện điều kiện phản ứng.'),
  ('P2-19', 'p2-tutor-19@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'CHEMISTRY', ARRAY['GRADE_12','NATIONAL_EXAM'], 8, 280000, 380000, ARRAY['ONLINE'], '2@18:00-21:00;4@18:00-21:00', 'Tập trung điện phân, cân bằng ion và bài tổng hợp nhiều bước; mức phí cao tạo ca vượt ngân sách bắt buộc.'),
  ('P2-20', 'p2-tutor-20@educonnect.invalid', 'HIGH_SCHOOL_NATURAL', 'CHEMISTRY', ARRAY['GRADE_10','GRADE_11'], 3, 140000, 200000, ARRAY['OFFLINE'], '3@15:00-18:00;7@09:00-12:00', 'Tính số mol, nồng độ và pha dung dịch theo ví dụ trực quan; không nhận luyện đề lớp 12.'),
  ('P2-21', 'p2-tutor-21@educonnect.invalid', 'LANGUAGE_CERT', 'TOEIC', ARRAY['TOEIC_500','TOEIC_650'], 4, 180000, 250000, ARRAY['ONLINE'], '2@18:00-21:00;4@18:00-21:00', 'Luyện nghe Part 2-4, nhận diện paraphrase và tốc độ phản xạ; có bài nghe theo chủ đề công sở.'),
  ('P2-22', 'p2-tutor-22@educonnect.invalid', 'LANGUAGE_CERT', 'TOEIC', ARRAY['TOEIC_650','TOEIC_750'], 6, 230000, 320000, ARRAY['ONLINE','OFFLINE'], '3@18:00-21:00;5@18:00-21:00', 'Dạy đọc nhanh email/thông báo, bẫy từ loại và phân bổ thời gian; không tập trung luyện nghe.'),
  ('P2-23', 'p2-tutor-23@educonnect.invalid', 'LANGUAGE_CERT', 'TOEIC', ARRAY['TOEIC_750','TOEIC_900'], 9, 350000, 450000, ARRAY['ONLINE'], '2@18:00-21:00;6@18:00-21:00', 'Thiết kế đề đủ 200 câu, phân tích lỗi nghe/đọc và đo tốc độ làm bài qua mỗi tuần; mức phí cao.'),
  ('P2-24', 'p2-tutor-24@educonnect.invalid', 'IT_TECH', 'JAVA', ARRAY['BEGINNER','INTERMEDIATE'], 3, 150000, 220000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;4@18:00-21:00', 'Giải thích class/object, kế thừa, interface và unit test cơ bản qua mini project console; phù hợp sinh viên năm đầu.'),
  ('P2-25', 'p2-tutor-25@educonnect.invalid', 'IT_TECH', 'JAVA', ARRAY['INTERMEDIATE','PROJECT_MENTORING'], 7, 270000, 370000, ARRAY['ONLINE'], '3@18:00-21:00;5@18:00-21:00', 'Phân tích thread safety, transaction boundary và log lỗi cho REST service; lịch không trùng tối thứ 2.'),
  ('P2-26', 'p2-tutor-26@educonnect.invalid', 'IT_TECH', 'JAVA', ARRAY['BEGINNER','INTERMEDIATE'], 5, 200000, 280000, ARRAY['ONLINE'], '2@18:00-21:00;6@18:00-21:00', 'Nhấn mạnh cấu trúc dữ liệu, vòng lặp và bài phỏng vấn, ít bằng chứng về Spring Security dù cùng ngôn ngữ.'),
  ('P2-27', 'p2-tutor-27@educonnect.invalid', 'IT_TECH', 'PYTHON', ARRAY['BEGINNER','INTERMEDIATE'], 4, 170000, 240000, ARRAY['ONLINE','OFFLINE'], '2@18:00-21:00;7@09:00-12:00', 'Dùng pandas để làm sạch bảng nhỏ, nhóm dữ liệu và tạo biểu đồ; kết hợp bài tập SQL cơ bản.'),
  ('P2-28', 'p2-tutor-28@educonnect.invalid', 'IT_TECH', 'PYTHON', ARRAY['INTERMEDIATE','ADVANCED'], 6, 250000, 340000, ARRAY['ONLINE'], '3@18:00-21:00;5@18:00-21:00', 'Viết script xử lý file, pytest và mock API; khác hướng phân tích dữ liệu dù cùng Python.'),
  ('P2-29', 'p2-tutor-29@educonnect.invalid', 'IT_TECH', 'SPRING_BOOT', ARRAY['BEGINNER','PROJECT_MENTORING'], 8, 290000, 390000, ARRAY['ONLINE'], '2@18:00-21:00;4@18:00-21:00', 'Thiết kế REST API, JWT cookie, CSRF, phân quyền RBAC, kiểm thử service và truy vấn JPA cho dự án backend.'),
  ('P2-30', 'p2-tutor-30@educonnect.invalid', 'UNIVERSITY_IT', 'DATABASE_SYSTEMS', ARRAY['YEAR_2','YEAR_3'], 7, 230000, 320000, ARRAY['ONLINE','OFFLINE'], '3@18:00-21:00;7@09:00-12:00', 'Chuẩn hóa 1NF-3NF, khóa ngoại, transaction và execution plan; sử dụng bài tập SQL có dữ liệu nhiều bảng.');

DO $$ BEGIN
 IF (SELECT count(*) FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutors t ON t.user_id=u.id AND t.status='APPROVED' JOIN tutor_profiles p ON p.user_id=u.id AND p.active) <> 30
 THEN RAISE EXCEPTION 'P2 Account seed missing'; END IF;
 IF (SELECT count(*) FROM p2_seed s JOIN catalog_categories c ON c.code=s.category_code AND c.active JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code AND sub.active) <> 30
 THEN RAISE EXCEPTION 'P2 subject catalog mismatch'; END IF;
 IF (SELECT count(*) FROM p2_seed s JOIN catalog_categories c ON c.code=s.category_code JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code CROSS JOIN LATERAL unnest(s.levels) level_code JOIN catalog_levels l ON l.subject_id=sub.id AND l.code=level_code AND l.active) <> (SELECT sum(cardinality(levels)) FROM p2_seed)
 THEN RAISE EXCEPTION 'P2 level catalog mismatch'; END IF;
END $$;
INSERT INTO tutor_authorization_states(user_id,status,tutor_profile_id,source_event_id,updated_at)
SELECT u.id,'APPROVED',p.id,'p2-research-'||s.code,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutor_profiles p ON p.user_id=u.id
ON CONFLICT (user_id) DO NOTHING;
INSERT INTO tutor_authorization_teaching_modes(user_id,teaching_mode)
SELECT u.id,mode FROM p2_seed s JOIN users u ON lower(u.email)=s.email CROSS JOIN LATERAL unnest(s.modes) mode
ON CONFLICT (user_id,teaching_mode) DO NOTHING;
INSERT INTO tutor_subject_registrations(tutor_email,tutor_profile_id,program_type_id,education_level_id,category_id,subject_id,experience_years,tuition_min,tuition_max,description,status,submitted_at,reviewed_at,review_note,created_at,updated_at)
SELECT s.email,p.id,c.program_type_id,c.education_level_id,c.id,sub.id,s.experience_years,s.tuition_min,s.tuition_max,s.description,'APPROVED',current_timestamp,current_timestamp,'Approved synthetic local research seed',current_timestamp,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutor_profiles p ON p.user_id=u.id
JOIN catalog_categories c ON c.code=s.category_code JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code
WHERE NOT EXISTS (SELECT 1 FROM tutor_subject_registrations r WHERE lower(r.tutor_email)=s.email AND r.tutor_profile_id=p.id AND r.subject_id=sub.id);
INSERT INTO tutor_subject_registration_levels(registration_id,level_id)
SELECT r.id,l.id FROM p2_seed s JOIN catalog_categories c ON c.code=s.category_code JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code
JOIN tutor_subject_registrations r ON lower(r.tutor_email)=s.email AND r.subject_id=sub.id
CROSS JOIN LATERAL unnest(s.levels) level_code JOIN catalog_levels l ON l.subject_id=sub.id AND l.code=level_code
ON CONFLICT (registration_id,level_id) DO NOTHING;
INSERT INTO tutor_availabilities(tutor_email,day_of_week,start_time,end_time,created_at,updated_at)
SELECT s.email,split_part(slot,'@',1)::integer,split_part(split_part(slot,'@',2),'-',1),split_part(split_part(slot,'@',2),'-',2),current_timestamp,current_timestamp
FROM p2_seed s CROSS JOIN LATERAL regexp_split_to_table(s.slots,';') slot
WHERE NOT EXISTS (SELECT 1 FROM tutor_availabilities a WHERE lower(a.tutor_email)=s.email AND a.day_of_week=split_part(slot,'@',1)::integer AND a.start_time=split_part(split_part(slot,'@',2),'-',1) AND a.end_time=split_part(split_part(slot,'@',2),'-',2));
DO $$ BEGIN
 IF (SELECT count(*) FROM tutor_subject_registrations r JOIN p2_seed s ON lower(r.tutor_email)=s.email WHERE r.status='APPROVED') <> 30
 THEN RAISE EXCEPTION 'P2 Learning registration verification failed'; END IF;
END $$;
SELECT count(*) AS p2_registrations FROM tutor_subject_registrations WHERE tutor_email LIKE 'p2-tutor-%@educonnect.invalid';
SELECT count(*) AS p2_availabilities FROM tutor_availabilities WHERE tutor_email LIKE 'p2-tutor-%@educonnect.invalid';
COMMIT;
