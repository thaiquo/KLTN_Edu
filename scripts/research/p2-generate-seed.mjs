import { mkdirSync, writeFileSync } from 'node:fs';
import { tutors } from './p2-tutor-spec.mjs';

if (tutors.length !== 30 || new Set(tutors.map(t => t.email)).size !== 30) throw new Error('Expected 30 unique synthetic tutors');
const q = value => value == null ? 'NULL' : `'${String(value).replaceAll("'", "''")}'`;
const values = (columns, mapper) => `CREATE TEMP TABLE p2_seed (${columns}) ON COMMIT DROP;\nINSERT INTO p2_seed VALUES\n${tutors.map(mapper).map(row => `  (${row.join(', ')})`).join(',\n')};\n`;
const guard = `BEGIN;\nDO $$ BEGIN\n  IF current_database() <> 'kltn_db' THEN RAISE EXCEPTION 'P2 seed requires verified local kltn_db'; END IF;\nEND $$;\n`;
const account = `${guard}
-- Run only against the verified local Docker PostgreSQL after a tested backup.
-- Preview: SELECT count(*) FROM users WHERE email LIKE 'p2-tutor-%@educonnect.invalid';
${values('code text, email text, commune_code text, bio text, experience_years integer', t => [q(t.code), q(t.email), q(t.commune), q(t.bio), t.experience ?? 'NULL'])}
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
`;
const learning = `${guard}
-- Run after the Account script, on the verified local Learning schema.
-- Preview: SELECT count(*) FROM tutor_subject_registrations WHERE tutor_email LIKE 'p2-tutor-%@educonnect.invalid';
${values('code text, email text, category_code text, subject_code text, levels text[], experience_years integer, tuition_min numeric, tuition_max numeric, modes text[], slots text, description text', t => [q(t.code),q(t.email),q(t.category),q(t.subject),`ARRAY[${t.levels.split(',').map(q).join(',')}]`,t.experience ?? 0,t.tuitionMin,t.tuitionMax,`ARRAY[${t.modes.split(',').map(q).join(',')}]`,q(t.slots),q(t.description)])}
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
`;
const accountPath='backend/account-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_account.sql';
const learningPath='backend/learning-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_learning.sql';
for (const [path,content] of [[accountPath,account],[learningPath,learning]]) { mkdirSync(path.slice(0,path.lastIndexOf('/')),{recursive:true}); writeFileSync(path,content); }
console.log(JSON.stringify({tutors:tutors.length,accountPath,learningPath}));
