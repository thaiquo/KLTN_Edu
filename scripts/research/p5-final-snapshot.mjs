import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const at = p => new URL(p, root);
const sha = v => createHash('sha256').update(v).digest('hex');
const queries = JSON.parse(readFileSync(at('docs/research/p5/final/P5_HOLDOUT_QUERIES.json'),'utf8'));
const prior = JSON.parse(readFileSync(at('docs/research/p4/fix/P4_FIX_REPRODUCIBILITY.json'),'utf8'));
const output = at('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json');
const metaOutput = at('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT_META.json');
if (existsSync(output) || existsSync(metaOutput)) throw Error('P5 candidate snapshot already frozen');
const allResponse = await fetch('http://localhost:8081/api/tutors/search-v2?page=0&size=100', {signal:AbortSignal.timeout(10000)});
const allBody = await allResponse.json();
if (allResponse.status!==200 || allBody.totalElements!==60) throw Error(`Expected 60 public tutors, got ${allResponse.status}/${allBody.totalElements}`);
const scopes = new Map();
for (const q of queries) {
  const key = `${q.subjectId}|${q.levelId}|${q.teachingMode}`;
  if (scopes.has(key)) continue;
  const url = new URL('http://localhost:8081/api/tutors/search-v2');
  for (const [name,value] of Object.entries({subjectId:q.subjectId,levelId:q.levelId,
      teachingMode:q.teachingMode,page:0,size:50,sort:'fullName,asc'})) url.searchParams.set(name,value);
  const response = await fetch(url,{signal:AbortSignal.timeout(10000)});
  const body = await response.json();
  if(response.status!==200 || body.totalElements!==body.content?.length || body.totalElements<3)
    throw Error(`Search V2 scope ${key}: ${response.status}/${body.totalElements}`);
  scopes.set(key,{responseStatus:response.status,tutors:body.content});
}
const uniqueIds=[...new Set([...scopes.values()].flatMap(s=>s.tutors.map(t=>t.tutorId)))].sort((a,b)=>a-b);
const aliasById=new Map(uniqueIds.map((id,i)=>[id,`P5-T${String(i+1).padStart(3,'0')}`]));
let points=[],offset=null;
do {
  const request={limit:256,with_payload:true,with_vector:false};
  if(offset!==null)request.offset=offset;
  const response=await fetch('http://localhost:6333/collections/tutor_capabilities_v1/points/scroll',
    {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(10000)});
  if(response.status!==200)throw Error(`Qdrant scroll HTTP ${response.status}`);
  const page=(await response.json()).result;points.push(...page.points);offset=page.next_page_offset;
}while(offset!==null&&offset!==undefined);
const digest=sha(points.map(p=>`${p.id}|${p.payload?.documentHash??''}`).sort().join('\n'));
if(points.length!==161 || digest!==prior.qdrant.livePointDocumentHashDigest)throw Error('Qdrant inventory changed from P4-FIX');
const pointByTutor=new Map();
for(const p of points){const id=p.payload?.tutorId;if(!pointByTutor.has(id))pointByTutor.set(id,[]);
  pointByTutor.get(id).push({pointId:p.id,capabilityId:p.payload?.capabilityId,subjectId:p.payload?.subjectId,
    levelId:p.payload?.levelId,documentHash:p.payload?.documentHash});}
const rows=[];
for(const q of queries){
  const scope=scopes.get(`${q.subjectId}|${q.levelId}|${q.teachingMode}`);
  for(const t of scope.tutors){
    const capability=t.subjects?.find(s=>s.subjectId===q.subjectId&&s.levels?.some(l=>l.levelId===q.levelId));
    if(!capability)throw Error(`No capability ${q.queryId}/${t.tutorId}`);
    const hardViolations=[];
    if(q.budgetConstraintMode==='HARD' && q.budgetMax!==null
        && Number(capability.tuitionMin)>q.budgetMax)hardViolations.push('BUDGET_MIN_EXCEEDS_MAX');
    const publicEvidence={bio:t.bio??'',subjectCapabilities:t.subjects.map(s=>({subjectId:s.subjectId,
      subjectName:s.subjectName,levels:s.levels.map(l=>({id:l.levelId,name:l.levelName})),
      description:s.description,experienceYears:s.experienceYears,tuitionMin:Number(s.tuitionMin),
      tuitionMax:Number(s.tuitionMax)})),teachingModes:t.teachingModes,
      availability:t.availability?.map(a=>({dayOfWeek:a.dayOfWeek,startTime:a.startTime,endTime:a.endTime}))??[]};
    rows.push({snapshotVersion:'p5-holdout-v1',queryId:q.queryId,intentFamilyId:q.intentFamilyId,
      pseudonymousTutorId:aliasById.get(t.tutorId),tutorId:t.tutorId,hardViolations,
      candidateDocumentSha256:sha(JSON.stringify(publicEvidence)),publicEvidence,
      capabilities:pointByTutor.get(t.tutorId)??[]});
  }
}
const frozen=JSON.stringify(rows,null,2)+'\n';
const meta={schemaVersion:'p5-holdout-snapshot-v1',createdAt:new Date().toISOString(),
  queryFileSha256:sha(readFileSync(at('docs/research/p5/final/P5_HOLDOUT_QUERIES.json'))),
  candidateSnapshotSha256:sha(frozen),queryCount:queries.length,pairCount:rows.length,
  uniqueTutorCount:uniqueIds.length,accountSearchTotalTutors:allBody.totalElements,
  qdrantPointCount:points.length,qdrantPointDocumentDigest:digest,
  scopeCounts:Object.fromEntries([...scopes].map(([key,value])=>[key,value.tutors.length])),
  source:'READ_ONLY_ACCOUNT_SEARCH_V2_AND_QDRANT_METADATA',
  candidateSelection:'ALL_PUBLIC_TUTORS_IN_SUBJECT_LEVEL_ONLINE_SCOPE_BEFORE_RANKING'};
writeFileSync(output,frozen);
writeFileSync(metaOutput,JSON.stringify(meta,null,2)+'\n');
console.log(JSON.stringify({queries:queries.length,pairs:rows.length,tutors:uniqueIds.length,
  hardExcluded:rows.filter(r=>r.hardViolations.length).length,qdrant:points.length}));
