import { mkdirSync, writeFileSync } from 'node:fs';
import { tutors } from './p2-tutor-spec.mjs';
import { profiles } from './p2-kltn-profile-spec.mjs';

if(tutors.length!==30||profiles.length!==30||tutors.some((t,i)=>t.code!==profiles[i].code))throw Error('P2 identity mapping mismatch');
const q=value=>value==null?'NULL':`'${String(value).replaceAll("'","''")}'`;
const seed=(columns,mapper)=>`WITH p2_seed(${columns}) AS (VALUES\n${tutors.map((t,i)=>`  (${mapper(t,profiles[i]).join(', ')})`).join(',\n')}\n)`;
const a=()=>seed('code,email,name,commune_code,bio,experience_years',(t,p)=>[q(t.code),q(t.email),q(p.name),q(t.commune),q(p.bio),t.experience??'NULL']);
const l=()=>seed('code,email,category_code,subject_code,levels,experience_years,tuition_min,tuition_max,modes,slots,description',(t,p)=>[q(t.code),q(t.email),q(t.category),q(t.subject),`ARRAY[${t.levels.split(',').map(q).join(',')}]`,t.experience??0,t.tuitionMin,t.tuitionMax,`ARRAY[${t.modes.split(',').map(q).join(',')}]`,q(t.slots),q(p.description)]);
const account=`-- Canonical P2 KLTN development seed. Loaded only by Account DevelopmentDataLoader (dev profile).
-- Fictional profiles, no real contact data. Stable email bridges Account and Learning.
-- The original research SQL in db/dev-data/research is historical evidence and is never auto-loaded.
${a()}
INSERT INTO users(email,password,full_name,province_code,province,commune_code,commune,bio,email_verified,account_status,created_at,updated_at)
SELECT s.email,'$2a$12$Snmh438f0RsYDwy.4PyIuOMTnVjN3J/teZxEkLp1x8JMiqz5hO4KW',s.name,'HO_CHI_MINH',province.name,commune.code,commune.name,s.bio,true,'ACTIVE',current_timestamp,current_timestamp
FROM p2_seed s JOIN administrative_communes commune ON commune.code=s.commune_code JOIN administrative_provinces province ON province.code=commune.province_code AND province.code='HO_CHI_MINH'
ON CONFLICT (email) DO UPDATE SET full_name=EXCLUDED.full_name,bio=EXCLUDED.bio,updated_at=current_timestamp;

${a()}
INSERT INTO user_roles(user_id,role) SELECT u.id,'TUTOR' FROM p2_seed s JOIN users u ON lower(u.email)=s.email ON CONFLICT (user_id,role) DO NOTHING;

${a()}
INSERT INTO tutors(user_id,bio,education,experience_years,verification_status,status,created_at,updated_at)
SELECT u.id,s.bio,NULL,s.experience_years,'APPROVED','APPROVED',current_timestamp,current_timestamp FROM p2_seed s JOIN users u ON lower(u.email)=s.email
ON CONFLICT (user_id) DO UPDATE SET bio=EXCLUDED.bio,education=NULL,experience_years=EXCLUDED.experience_years,updated_at=current_timestamp;

${a()}
INSERT INTO tutor_profiles(user_id,active,bio,created_at,updated_at)
SELECT u.id,true,s.bio,current_timestamp,current_timestamp FROM p2_seed s JOIN users u ON lower(u.email)=s.email
ON CONFLICT (user_id) DO UPDATE SET bio=EXCLUDED.bio,updated_at=current_timestamp;

${a()}
INSERT INTO tutor_applications(user_id,status,bio,education_level,institution,major,experience_summary,submitted_at,reviewed_at,review_note,applicant_full_name,applicant_email,created_at,updated_at)
SELECT u.id,'APPROVED',s.bio,NULL,NULL,NULL,CASE WHEN s.experience_years IS NULL THEN 'Chưa có bằng chứng số năm kinh nghiệm' ELSE 'Số năm trong hồ sơ giả lập: '||s.experience_years END,current_timestamp,current_timestamp,'Approved synthetic development profile',s.name,s.email,current_timestamp,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email WHERE NOT EXISTS(SELECT 1 FROM tutor_applications app WHERE app.user_id=u.id);

${a()}
UPDATE tutor_applications app SET bio=s.bio,education_level=NULL,institution=NULL,major=NULL,
experience_summary=CASE WHEN s.experience_years IS NULL THEN 'Chưa có bằng chứng số năm kinh nghiệm' ELSE 'Số năm trong hồ sơ giả lập: '||s.experience_years END,
applicant_full_name=s.name,applicant_email=s.email,updated_at=current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email WHERE app.user_id=u.id AND app.status='APPROVED'
AND (app.bio IS DISTINCT FROM s.bio OR app.applicant_full_name IS DISTINCT FROM s.name OR app.institution IS NOT NULL);
`;
const learning=`-- Canonical P2 KLTN development seed. Loaded only by Learning DevelopmentDataLoader (dev profile).
-- Run after Account dev seed. The original research SQL is never auto-loaded.
${l()}
INSERT INTO tutor_authorization_states(user_id,status,tutor_profile_id,source_event_id,updated_at)
SELECT u.id,'APPROVED',p.id,'p2-research-'||s.code,current_timestamp FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutor_profiles p ON p.user_id=u.id
ON CONFLICT (user_id) DO NOTHING;

${l()}
INSERT INTO tutor_authorization_teaching_modes(user_id,teaching_mode)
SELECT u.id,mode FROM p2_seed s JOIN users u ON lower(u.email)=s.email CROSS JOIN LATERAL unnest(s.modes) mode
ON CONFLICT (user_id,teaching_mode) DO NOTHING;

${l()}
UPDATE tutor_subject_registrations r SET description=s.description,updated_at=current_timestamp
FROM p2_seed s JOIN catalog_categories c ON c.code=s.category_code JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code
WHERE lower(r.tutor_email)=s.email AND r.subject_id=sub.id AND r.status='APPROVED' AND r.description IS DISTINCT FROM s.description;

${l()}
INSERT INTO tutor_subject_registrations(tutor_email,tutor_profile_id,program_type_id,education_level_id,category_id,subject_id,experience_years,tuition_min,tuition_max,description,status,submitted_at,reviewed_at,review_note,created_at,updated_at)
SELECT s.email,p.id,c.program_type_id,c.education_level_id,c.id,sub.id,s.experience_years,s.tuition_min,s.tuition_max,s.description,'APPROVED',current_timestamp,current_timestamp,'Approved synthetic development profile',current_timestamp,current_timestamp
FROM p2_seed s JOIN users u ON lower(u.email)=s.email JOIN tutor_profiles p ON p.user_id=u.id JOIN catalog_categories c ON c.code=s.category_code AND c.active=true JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code AND sub.active=true
WHERE NOT EXISTS(SELECT 1 FROM tutor_subject_registrations r WHERE lower(r.tutor_email)=s.email AND r.tutor_profile_id=p.id AND r.subject_id=sub.id);

${l()}
INSERT INTO tutor_subject_registration_levels(registration_id,level_id)
SELECT r.id,level.id FROM p2_seed s JOIN catalog_categories c ON c.code=s.category_code JOIN catalog_subjects sub ON sub.category_id=c.id AND sub.code=s.subject_code
JOIN tutor_subject_registrations r ON lower(r.tutor_email)=s.email AND r.subject_id=sub.id CROSS JOIN LATERAL unnest(s.levels) level_code
JOIN catalog_levels level ON level.subject_id=sub.id AND level.code=level_code AND level.active=true
ON CONFLICT (registration_id,level_id) DO NOTHING;

${l()}
INSERT INTO tutor_availabilities(tutor_email,day_of_week,start_time,end_time,created_at,updated_at)
SELECT s.email,split_part(slot,'@',1)::integer,split_part(split_part(slot,'@',2),'-',1),split_part(split_part(slot,'@',2),'-',2),current_timestamp,current_timestamp
FROM p2_seed s CROSS JOIN LATERAL regexp_split_to_table(s.slots,';') slot
WHERE NOT EXISTS(SELECT 1 FROM tutor_availabilities a WHERE lower(a.tutor_email)=s.email AND a.day_of_week=split_part(slot,'@',1)::integer AND a.start_time=split_part(split_part(slot,'@',2),'-',1) AND a.end_time=split_part(split_part(slot,'@',2),'-',2));
`;
for(const [path,content] of [
 ['backend/account-service/src/main/resources/db/dev-data/development_p2_tutors.sql',account],
 ['backend/learning-service/src/main/resources/db/dev-data/development_p2_tutors.sql',learning]
]){mkdirSync(path.slice(0,path.lastIndexOf('/')),{recursive:true});writeFileSync(path,content);}
console.log(JSON.stringify({profiles:profiles.length,accountBytes:Buffer.byteLength(account),learningBytes:Buffer.byteLength(learning)}));
