import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tutors as p2Spec } from './p2-tutor-spec.mjs';

const out='docs/research/p2';
if(existsSync(`${out}/P2_DATASET_MANIFEST.json`)) {
 const replacingDraft=process.argv.includes('--replace-draft');
 const current=JSON.parse(readFileSync(`${out}/P2_DATASET_MANIFEST.json`,'utf8'));
 const blanks=['P2_ANNOTATION_A.csv','P2_ANNOTATION_B.csv'].every(name=>readFileSync(`${out}/${name}`,'utf8').split('\n').slice(1).filter(Boolean).every(line=>line.includes(',"","",')));
 if(!replacingDraft||current.humanLabels!=='PENDING'||!blanks) throw Error('P2 dataset already exists; choose a new version instead of overwriting annotated files');
}
mkdirSync(out,{recursive:true});
const families=[
 ['MATHEMATICS','GRADE_12','hình học không gian và khoảng cách đến mặt phẳng','P2-01','P2-02','P2-03','P2-04','P2-06'],
 ['MATHEMATICS','GRADE_12','hàm số, cực trị và mũ logarit','P2-02','P2-01','P2-04'],
 ['MATHEMATICS','GRADE_10','phương trình bậc hai và bất đẳng thức cơ bản','P2-05','P2-01'],
 ['MATHEMATICS','GRADE_12','luyện đề thi tốt nghiệp với lời giải hình học','P2-01','P2-03','P2-06'],
 ['LITERATURE','GRADE_12','phân tích hình tượng nhân vật trong truyện hiện đại','P2-07','P2-08','P2-10'],
 ['LITERATURE','GRADE_12','viết đoạn nghị luận xã hội có phản biện','P2-08','P2-07'],
 ['ENGLISH','GRADE_12','đọc hiểu văn bản dài và suy luận ngữ cảnh','P2-12','P2-14'],
 ['ENGLISH','GRADE_12','sửa bản nháp viết tiếng Anh và lập luận đoạn văn','P2-13','P2-14'],
 ['ENGLISH','GRADE_10','phát âm âm cuối và phản xạ hội thoại','P2-11','P2-12'],
 ['PHYSICS','GRADE_12','điện xoay chiều và mạch RLC qua thí nghiệm','P2-15','P2-16'],
 ['PHYSICS','GRADE_12','dao động con lắc và bảo toàn năng lượng','P2-16','P2-15'],
 ['CHEMISTRY','GRADE_12','sơ đồ phản ứng hữu cơ và chuỗi chuyển hóa','P2-18','P2-19'],
 ['CHEMISTRY','GRADE_11','tính số mol và nồng độ dung dịch','P2-20','P2-18'],
 ['TOEIC','TOEIC_650','nghe Part 2 đến Part 4 và nhận diện paraphrase','P2-21','P2-22'],
 ['TOEIC','TOEIC_750','đọc email và thông báo Part 7 trong thời gian giới hạn','P2-22','P2-23'],
 ['JAVA','BEGINNER','OOP, kế thừa và interface qua mini project','P2-24','P2-26'],
 ['JAVA','INTERMEDIATE','thread safety và transaction cho REST service','P2-25','P2-26'],
 ['PYTHON','INTERMEDIATE','pandas làm sạch dữ liệu và biểu đồ','P2-27','P2-28'],
 ['SPRING_BOOT','PROJECT_MENTORING','JWT cookie, CSRF và RBAC cho Spring Boot API','P2-29','P2-25'],
 ['DATABASE_SYSTEMS','YEAR_3','chuẩn hóa 3NF, khóa ngoại và execution plan SQL','P2-30','P2-27']
];
if(families.length!==20) throw Error('Expected 20 families');
const pages=[];
for(let page=0;page<2;page++){
 const response=await fetch(`http://localhost:8081/api/tutors/search-v2?page=${page}&size=50`);
 if(response.status!==200) throw Error(`Search V2 HTTP ${response.status}`);
 pages.push(await response.json());
}
const all=pages.flatMap(p=>p.content);
if(pages[0].totalElements!==60 || all.length!==60) throw Error('Expected exact verified 60-tutor snapshot');
const codeToId=new Map(p2Spec.map((t,i)=>[t.code,all.find(a=>a.fullName===`Gia sư mô phỏng ${t.code}`)?.tutorId]));
if([...codeToId.values()].some(id=>!id)) throw Error('Missing new tutor in Search V2');
const sha=b=>createHash('sha256').update(b).digest('hex');
const save=(name,obj)=>{const b=JSON.stringify(obj,null,2)+'\n';writeFileSync(`${out}/${name}`,b);return sha(b)};
const qdrant=[];
let offset=null;
do {
 const response=await fetch('http://localhost:6333/collections/tutor_capabilities_v1/points/scroll',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({limit:256,offset,with_payload:true,with_vector:false})});
 if(response.status!==200) throw Error(`Qdrant scroll ${response.status}`);
 const data=(await response.json()).result;
 qdrant.push(...data.points);
 offset=data.next_page_offset;
} while(offset);
const byTutor=new Map();
for(const p of qdrant){const id=p.payload?.tutorId;if(id){if(!byTutor.has(id))byTutor.set(id,[]);byTutor.get(id).push({pointId:p.id,capabilityId:p.payload.capabilityId,subjectId:p.payload.subjectId,levelId:p.payload.levelId,documentHash:p.payload.documentHash,indexedAt:p.payload.indexedAt});}}
const sourceTimestamp=new Date().toISOString();
const queryRows=[],candidateRows=[],annotationRows=[];
const variants=[
 [2,'19:00','21:00',260000,'HARD','HARD','Tìm gia sư'],
 [2,'19:00','21:00',260000,'SOFT','SOFT','Mình cần người hướng dẫn'],
 [3,'19:00','21:00',220000,'HARD','SOFT','Muốn học cùng gia sư về'],
 [7,'09:00','11:00',350000,'SOFT','HARD','Cần hỗ trợ chuyên sâu về'],
 [2,'19:00','21:00',1,'HARD','HARD','Chỉ có thể học với chi phí rất thấp về']
];
const subjectNames={MATHEMATICS:'Toán',LITERATURE:'Ngữ văn',ENGLISH:'Tiếng Anh',PHYSICS:'Vật lý',CHEMISTRY:'Hóa học',TOEIC:'TOEIC',JAVA:'Java',PYTHON:'Python',SPRING_BOOT:'Spring Boot',DATABASE_SYSTEMS:'Cơ sở dữ liệu'};
const levelNames={GRADE_10:'lớp 10',GRADE_11:'lớp 11',GRADE_12:'lớp 12',TOEIC_650:'mục tiêu 650',TOEIC_750:'mục tiêu 750',BEGINNER:'cho người mới',INTERMEDIATE:'trung cấp',PROJECT_MENTORING:'làm dự án',YEAR_3:'năm 3'};
for(let fi=0;fi<families.length;fi++){
 const [subjectCode,levelCode,topic,...priorityCodes]=families[fi];
 const wanted=priorityCodes.map(c=>codeToId.get(c)).filter(Boolean);
 const matches=all.filter(t=>t.subjects.some(s=>s.subjectName && s.levels?.some(l=>l.levelName) && s.subjectId===subjectIdFor(subjectCode) && s.levels.some(l=>l.levelId===levelIdFor(subjectCode,levelCode))));
 const chosen=[];
 for(const id of [...wanted,...matches.map(t=>t.tutorId),...all.map(t=>t.tutorId)]) if(!chosen.includes(id) && all.some(t=>t.tutorId===id)) chosen.push(id);
 const selected=chosen.slice(0,7).map(id=>all.find(t=>t.tutorId===id));
 if(selected.length!==7) throw Error(`Candidate shortage family ${fi+1}`);
 for(let vi=0;vi<5;vi++){
  const [day,start,end,max,scheduleMode,budgetMode,prefix]=variants[vi];
  const queryId=`P2-Q${String(fi+1).padStart(2,'0')}-${vi+1}`;
  const text=`${prefix} ${subjectNames[subjectCode]} ${levelNames[levelCode]} để học ${topic}. Tôi ${scheduleMode==='HARD'?'chỉ học được':'ưu tiên học'} ${day===2?'thứ 2':day===3?'thứ 3':'thứ 7'} ${start}-${end}; ${budgetMode==='HARD'?'ngân sách không quá':'mong muốn khoảng'} ${max} đồng mỗi buổi.`;
  queryRows.push({queryId,intentFamilyId:`P2-F${String(fi+1).padStart(2,'0')}`,split:fi%4===0?'TEST':'TUNING',text,subjectCode,subjectId:subjectIdFor(subjectCode),levelCode,levelId:levelIdFor(subjectCode,levelCode),teachingMode:'ONLINE',preferredSchedule:{dayOfWeek:day,startTime:start,endTime:end},budgetMax:max,scheduleConstraintMode:scheduleMode,budgetConstraintMode:budgetMode,weakTopics:[topic]});
  for(const tutor of selected){
   const pseudonymousTutorId=tutor.fullName.match(/P2-\d\d/)?.[0]??`BASE-${tutor.tutorId}`;
   const matched=tutor.subjects.filter(s=>s.subjectId===subjectIdFor(subjectCode));
   const subjectLevel=matched.some(s=>s.levels.some(l=>l.levelId===levelIdFor(subjectCode,levelCode)));
   const scheduleOk=tutor.availability.some(a=>a.dayOfWeek===day && a.startTime<=start && a.endTime>=end);
   const budgetOk=matched.some(s=>Number(s.tuitionMin)<=max);
   const hardViolations=[...(!subjectLevel?['SUBJECT_OR_LEVEL']:[]),...(!tutor.teachingModes.includes('ONLINE')?['MODE']:[]),...(scheduleMode==='HARD'&&!scheduleOk?['SCHEDULE']:[]),...(budgetMode==='HARD'&&!budgetOk?['BUDGET']:[])];
   const publicEvidence={bio:tutor.bio,subjectCapabilities:tutor.subjects.map(s=>({subjectId:s.subjectId,subjectName:s.subjectName,levels:s.levels.map(l=>({id:l.levelId,name:l.levelName})),description:s.description,experienceYears:s.experienceYears,tuitionMin:Number(s.tuitionMin),tuitionMax:Number(s.tuitionMax)})),teachingModes:tutor.teachingModes,availability:tutor.availability.map(a=>({dayOfWeek:a.dayOfWeek,startTime:a.startTime,endTime:a.endTime}))};
   const candidateDocumentSha256=sha(JSON.stringify(publicEvidence));
   const pair={snapshotVersion:'p2-v1',sourceTimestamp,queryId,pseudonymousTutorId,tutorId:tutor.tutorId,capabilities:byTutor.get(tutor.tutorId)??[],hardViolations,candidateDocumentSha256,publicEvidence};
   candidateRows.push(pair);
   annotationRows.push({queryId,pseudonymousTutorId,queryText:text,subjectCode,levelCode,hardViolations:hardViolations.join('|'),bio:tutor.bio,subjectEvidence:publicEvidence.subjectCapabilities.map(s=>`${s.subjectName}: ${s.description}`).join(' | '),scheduleEvidence:publicEvidence.availability.map(a=>`${a.dayOfWeek}@${a.startTime}-${a.endTime}`).join(';'),tuitionEvidence:publicEvidence.subjectCapabilities.map(s=>`${s.subjectName}:${s.tuitionMin}-${s.tuitionMax}`).join(';'),label:'',evidenceNote:''});
  }
 }
}
function subjectIdFor(code){return {MATHEMATICS:5,LITERATURE:2,ENGLISH:1,PHYSICS:4,CHEMISTRY:3,TOEIC:8,JAVA:93,PYTHON:94,SPRING_BOOT:9,DATABASE_SYSTEMS:54}[code]}
function levelIdFor(subject,level){return {MATHEMATICS:{GRADE_10:11,GRADE_12:9},LITERATURE:{GRADE_12:155},ENGLISH:{GRADE_10:1,GRADE_12:139},PHYSICS:{GRADE_12:6},CHEMISTRY:{GRADE_11:4,GRADE_12:3},TOEIC:{TOEIC_650:636,TOEIC_750:14},JAVA:{BEGINNER:377,INTERMEDIATE:414},PYTHON:{INTERMEDIATE:415},SPRING_BOOT:{PROJECT_MENTORING:509},DATABASE_SYSTEMS:{YEAR_3:243}}[subject]?.[level]}
const candidateSnapshotSha256=sha(JSON.stringify(candidateRows));
for(const row of annotationRows) row.candidateSnapshotSha256=candidateSnapshotSha256;
const files={};
files['P2_QUERIES.json']=save('P2_QUERIES.json',queryRows);
files['P2_CANDIDATE_SNAPSHOT.json']=save('P2_CANDIDATE_SNAPSHOT.json',candidateRows);
const csv=(rows)=>{const fields=Object.keys(rows[0]);return [fields.join(','),...rows.map(r=>fields.map(f=>`"${String(r[f]).replaceAll('"','""')}"`).join(','))].join('\n')+'\n'};
for(const name of ['P2_ANNOTATION_A.csv','P2_ANNOTATION_B.csv']){const b=csv(annotationRows);writeFileSync(`${out}/${name}`,b);files[name]=sha(b)}
const adjudicationRows=annotationRows.map(r=>({queryId:r.queryId,pseudonymousTutorId:r.pseudonymousTutorId,labelA:'',labelB:'',finalLabel:'',adjudicator:'',rationale:''}));
{const b=csv(adjudicationRows);writeFileSync(`${out}/P2_ADJUDICATION.csv`,b);files['P2_ADJUDICATION.csv']=sha(b)}
const split={algorithm:'intent-family-modulo-4-v1',assignedBeforeLabels:true,tuningFamilies:queryRows.filter(q=>q.split==='TUNING'&&q.queryId.endsWith('-1')).map(q=>q.intentFamilyId),testFamilies:queryRows.filter(q=>q.split==='TEST'&&q.queryId.endsWith('-1')).map(q=>q.intentFamilyId)};
files['P2_SPLIT_MANIFEST.json']=save('P2_SPLIT_MANIFEST.json',split);
const collection=await (await fetch('http://localhost:6333/collections/tutor_capabilities_v1')).json();
const p1=JSON.parse(readFileSync('docs/research/p1/qdrant-current-inventory.json','utf8'));
const oldPoints=qdrant.filter(p=>Number(p.payload?.tutorId)<=920030);
const oldDigest=sha(oldPoints.map(p=>`${p.id}|${p.payload?.documentHash??''}`).sort().join('\n'));
const oldExactMatch=p1.points.every(p=>oldPoints.some(q=>q.id===p.id&&q.payload?.documentHash===p.documentHash&&q.payload?.indexedAt===p.indexedAt));
if(oldPoints.length!==107||!oldExactMatch||oldDigest!==p1.canonicalPointDocumentHashSha256) throw Error('P1 Qdrant points changed');
const inventory={collectedAt:new Date().toISOString(),collection:'tutor_capabilities_v1',pointCount:collection.result.points_count,scrolledPoints:qdrant.length,vector:collection.result.config.params.vectors,embeddingModel:'gemini-embedding-2',documentHashDigest:sha(qdrant.map(p=>`${p.id}|${p.payload?.documentHash??''}`).sort().join('\n')),newTutorPoints:qdrant.filter(p=>Number(p.payload?.tutorId)>920030).length,oldTutorPoints:oldPoints.length,p1OldPointDigest:oldDigest,p1OldPointsExactMatch:oldExactMatch,points:qdrant.map(p=>({id:p.id,...p.payload})).sort((a,b)=>a.id.localeCompare(b.id))};
files['P2_QDRANT_INVENTORY.json']=save('P2_QDRANT_INVENTORY.json',inventory);
const manifest={schemaVersion:'p2-v1',createdAt:new Date().toISOString(),source:'Local Search V2 pages 0-1, PostgreSQL kltn_db and Qdrant scroll',sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceFileSha256:Object.fromEntries(['scripts/research/p2-tutor-spec.mjs','scripts/research/p2-generate-seed.mjs','scripts/research/p2-build-dataset.mjs','backend/account-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_account.sql','backend/learning-service/src/main/resources/db/dev-data/research/p2_synthetic_tutors_learning.sql'].map(path=>[path,sha(readFileSync(path))])),queryCount:queryRows.length,intentFamilyCount:families.length,pairCount:candidateRows.length,tutorUniverseCount:all.length,tutorsInPairs:new Set(candidateRows.map(p=>p.tutorId)).size,candidateSnapshotSha256,splitCounts:{tuningQueries:queryRows.filter(q=>q.split==='TUNING').length,testQueries:queryRows.filter(q=>q.split==='TEST').length},files,humanLabels:'PENDING'};
save('P2_DATASET_MANIFEST.json',manifest);
console.log(JSON.stringify({queries:queryRows.length,pairs:candidateRows.length,universe:all.length,pointCount:qdrant.length,newTutorPoints:inventory.newTutorPoints,splitCounts:manifest.splitCounts}));
