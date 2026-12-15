import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = p => new URL(p, root);
const load = p => JSON.parse(readFileSync(at(p), 'utf8'));
const hash = p => createHash('sha256').update(readFileSync(at(p))).digest('hex');
const queries = load('docs/research/p5/final/P5_HOLDOUT_QUERIES.json');
const snapshot = load('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json');
const byQuery = Map.groupBy(snapshot, r => r.queryId);
const output = at('docs/research/p5/final/P5_RUNTIME_CAPTURE.json');
const revision = process.env.P5_SOURCE_REVISION;
const password = process.env.P5_DEV_PASSWORD;
if (!revision || !password) throw Error('Source revision and development credential required');
const prior = existsSync(output) ? load('docs/research/p5/final/P5_RUNTIME_CAPTURE.json') : null;
if (prior && (prior.sourceRevision !== revision || prior.querySha256 !== hash('docs/research/p5/final/P5_HOLDOUT_QUERIES.json')
  || prior.candidateSnapshotSha256 !== hash('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json'))) throw Error('Cannot resume with changed inputs');
const data = prior ?? {schemaVersion:'p5-runtime-capture-v1',startedAt:new Date().toISOString(),sourceRevision:revision,
  querySha256:hash('docs/research/p5/final/P5_HOLDOUT_QUERIES.json'),
  candidateSnapshotSha256:hash('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json'),mockedApis:false,
  auth:{},manualScopes:[],cases:[]};
const save = () => writeFileSync(output, JSON.stringify(data,null,2)+'\n');
if (!prior) save();
async function login(email, expectedRole) {
  const csrf = await fetch('http://localhost:8081/api/auth/csrf', {signal:AbortSignal.timeout(10000)});
  const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
  if (csrf.status!==204 || !xsrf) throw Error(`CSRF ${csrf.status}`);
  const res = await fetch('http://localhost:8081/api/auth/login',{method:'POST',
    headers:{'content-type':'application/json',cookie:`XSRF-TOKEN=${xsrf}`,'x-xsrf-token':decodeURIComponent(xsrf)},
    body:JSON.stringify({email,password}),signal:AbortSignal.timeout(10000)});
  const token=res.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
  const role=(await res.json()).activeRole;
  if(res.status!==200 || role!==expectedRole || !token) throw Error(`Login ${email}: ${res.status}/${role}`);
  return {token, evidence:{http:res.status,role,csrfHttp:csrf.status,cookieJwtIssued:true}};
}
const student=await login('student1@gmail.com','STUDENT');
const staff=await login('tanthinh@gmail.com','STAFF');
data.auth={student:student.evidence,staff:staff.evidence}; save();
for(const q of queries){
  if(data.cases.some(c=>c.queryId===q.queryId && c.match.http===200 && c.semantic.http===200))continue;
  const rows=byQuery.get(q.queryId)??[];
  const allowed=new Map(rows.map(r=>[r.tutorId,r.pseudonymousTutorId]));
  const scope=`${q.subjectId}|${q.levelId}|${q.teachingMode}`;
  if(!data.manualScopes.some(s=>s.scope===scope)){
    const url=new URL('http://localhost:8081/api/tutors/search-v2');
    for(const [k,v] of Object.entries({subjectId:q.subjectId,levelId:q.levelId,teachingMode:q.teachingMode,page:0,size:50,sort:'fullName,asc'}))url.searchParams.set(k,v);
    const start=performance.now(),res=await fetch(url,{signal:AbortSignal.timeout(10000)}),body=await res.json();
    const order=(body.content??[]).filter(t=>allowed.has(t.tutorId??t.tutorProfileId)).map(t=>allowed.get(t.tutorId??t.tutorProfileId));
    data.manualScopes.push({scope,http:res.status,durationMs:Math.round(performance.now()-start),totalElements:body.totalElements,order});save();
    if(res.status!==200 || order.length!==rows.length || new Set(order).size!==order.length)throw Error(`Manual scope mismatch ${scope}`);
  }
  const matchRequest={subjectId:q.subjectId,levelId:q.levelId,teachingMode:q.teachingMode,budgetMin:q.budgetMin,
    budgetMax:q.budgetMax,preferredSchedules:q.preferredSchedules,learningGoal:q.learningGoal,
    weakTopics:q.weakTopics,tutorPreferences:q.tutorPreferences,scheduleConstraintMode:q.scheduleConstraintMode,
    budgetConstraintMode:q.budgetConstraintMode};
  const cap=rows.flatMap(r=>r.publicEvidence.subjectCapabilities).find(c=>c.subjectId===q.subjectId&&c.levels.some(l=>l.id===q.levelId));
  if(!cap)throw Error(`Catalog evidence missing ${q.queryId}`);
  const semanticRequest={subjectId:q.subjectId,subjectName:cap.subjectName,levelId:q.levelId,
    levelName:cap.levels.find(l=>l.id===q.levelId).name,teachingMode:q.teachingMode,
    learningGoal:q.learningGoal,weakTopics:q.weakTopics,tutorPreferences:q.tutorPreferences,topK:20};
  async function post(path,token,request){
    const start=performance.now();let http=null,body={},error=null;
    try{const r=await fetch(`http://localhost:8085${path}`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
      body:JSON.stringify(request),signal:AbortSignal.timeout(60000)});http=r.status;body=await r.json();}catch(e){error=e.name;}
    return {http,durationMs:Math.round(performance.now()-start),error,body};
  }
  const m=await post('/api/ai/matching/tutors',student.token,matchRequest);
  const s=await post('/api/ai/semantic/search',staff.token,semanticRequest);
  const mr=m.body.results??[],sr=s.body.candidates??[];
  const row={queryId:q.queryId,intentFamilyId:q.intentFamilyId,scope,
    match:{http:m.http,durationMs:m.durationMs,error:m.error,request:matchRequest,totalCandidates:m.body.totalCandidates??null,
      eligibleCandidates:m.body.eligibleCandidates??null,offSnapshotReturned:mr.filter(x=>!allowed.has(x.tutorId)).length,
      results:mr.filter(x=>allowed.has(x.tutorId)).map(x=>({tutorAlias:allowed.get(x.tutorId),matchPercentage:x.matchPercentage,
        rating:x.averageRating,reviewCount:x.reviewCount,rawScore:x.scoreBreakdown?.rawScore,
        semantic:x.scoreBreakdown?.semantic,criteria:x.scoreBreakdown?.criteria,
        matchingReasons:x.matchingReasons,mismatchReasons:x.mismatchReasons}))},
    semantic:{http:s.http,durationMs:s.durationMs,error:s.error,request:semanticRequest,status:s.body.status,
      qdrantHitCount:s.body.qdrantHitCount,offSnapshotReturned:sr.filter(x=>!allowed.has(x.tutorId)).length,
      candidates:sr.filter(x=>allowed.has(x.tutorId)).map(x=>({tutorAlias:allowed.get(x.tutorId),semanticSimilarity:x.semanticSimilarity}))}};
  const i=data.cases.findIndex(c=>c.queryId===q.queryId);if(i<0)data.cases.push(row);else data.cases[i]=row;save();
  console.log(`${q.queryId}: Match ${m.http} ${row.match.results.length}/${rows.length}; Semantic ${s.http} ${row.semantic.candidates.length}`);
  if(m.http!==200||s.http!==200){data.stoppedReason=`Runtime failure ${q.queryId}`;save();break;}
  await new Promise(resolve=>setTimeout(resolve,500));
}
data.completedAt=new Date().toISOString();save();
