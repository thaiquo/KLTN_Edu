import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const base='docs/research/p2', out=`${base}/kltn-v2`;
if(existsSync(`${out}/manifest.json`))throw Error('KLTN v2 snapshot already exists; use a new version, do not overwrite annotation');
const read=name=>readFileSync(`${base}/${name}`);
const sha=b=>createHash('sha256').update(b).digest('hex');
const queries=JSON.parse(read('P2_QUERIES.json'));
const original=JSON.parse(read('P2_CANDIDATE_SNAPSHOT.json'));
const originalManifest=JSON.parse(read('P2_DATASET_MANIFEST.json'));
if(queries.length!==100||original.length!==700)throw Error('P2 source dataset changed');
const pages=[];
for(let page=0;page<2;page++){
 const r=await fetch(`http://localhost:8081/api/tutors/search-v2?page=${page}&size=50`);
 if(r.status!==200)throw Error(`Search V2 ${r.status}`);
 pages.push(await r.json());
}
const all=pages.flatMap(p=>p.content);
if(all.length!==60||pages[0].totalElements!==60)throw Error('Expected 60 public tutors');
const tutors=new Map(all.map(t=>[t.tutorId,t]));
const points=[];
let offset=null;
do{
 const r=await fetch('http://localhost:6333/collections/tutor_capabilities_v1/points/scroll',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({limit:256,offset,with_payload:true,with_vector:false})});
 if(r.status!==200)throw Error(`Qdrant ${r.status}`);
 const page=(await r.json()).result;
 points.push(...page.points);
 offset=page.next_page_offset;
}while(offset);
if(points.length!==161)throw Error(`Expected 161 points, got ${points.length}`);
const oldInventory=JSON.parse(read('P2_QDRANT_INVENTORY.json'));
const oldPoints=new Map(oldInventory.points.map(p=>[p.id,p]));
const p2New=points.filter(p=>p.payload?.tutorId>920030);
const changedPoints=p2New.filter(p=>oldPoints.get(p.id)?.documentHash!==p.payload.documentHash);
if(changedPoints.length!==54)throw Error(`Expected 54 changed P2 point hashes, got ${changedPoints.length}`);
const oldUnchanged=points.filter(p=>p.payload?.tutorId<=920030).every(p=>oldPoints.get(p.id)?.documentHash===p.payload.documentHash && oldPoints.get(p.id)?.indexedAt===p.payload.indexedAt);
if(!oldUnchanged)throw Error('Pre-P2 points changed unexpectedly');
const pointByTutor=new Map();
for(const p of points){const id=p.payload?.tutorId;if(!pointByTutor.has(id))pointByTutor.set(id,[]);pointByTutor.get(id).push({pointId:p.id,capabilityId:p.payload.capabilityId,subjectId:p.payload.subjectId,levelId:p.payload.levelId,documentHash:p.payload.documentHash,indexedAt:p.payload.indexedAt});}
const evidenceFor=t=>({bio:t.bio,subjectCapabilities:t.subjects.map(s=>({subjectId:s.subjectId,subjectName:s.subjectName,levels:s.levels.map(l=>({id:l.levelId,name:l.levelName})),description:s.description,experienceYears:s.experienceYears,tuitionMin:Number(s.tuitionMin),tuitionMax:Number(s.tuitionMax)})),teachingModes:t.teachingModes,availability:t.availability.map(a=>({dayOfWeek:a.dayOfWeek,startTime:a.startTime,endTime:a.endTime}))});
const timestamp=new Date().toISOString();
let changedRows=0;
const pairs=original.map(old=>{
 if(old.tutorId<=920030)return {...old,snapshotVersion:'p2-kltn-v2',sourceTimestamp:timestamp,changedFromP2:false};
 const tutor=tutors.get(old.tutorId);
 if(!tutor)throw Error(`Tutor ${old.tutorId} absent`);
 const publicEvidence=evidenceFor(tutor);
 const candidateDocumentSha256=sha(JSON.stringify(publicEvidence));
 if(candidateDocumentSha256!==old.candidateDocumentSha256)changedRows++;
 return {...old,snapshotVersion:'p2-kltn-v2',sourceTimestamp:timestamp,publicEvidence,candidateDocumentSha256,capabilities:pointByTutor.get(old.tutorId)??[],changedFromP2:true};
});
if(changedRows===0)throw Error('No changed candidate evidence');
const queryMap=new Map(queries.map(q=>[q.queryId,q]));
const annotation=pairs.map(p=>{const e=p.publicEvidence,q=queryMap.get(p.queryId);return {queryId:p.queryId,pseudonymousTutorId:p.pseudonymousTutorId,queryText:q.text,subjectCode:q.subjectCode,levelCode:q.levelCode,hardViolations:p.hardViolations.join('|'),bio:e.bio,subjectEvidence:e.subjectCapabilities.map(s=>`${s.subjectName}: ${s.description}`).join(' | '),scheduleEvidence:e.availability.map(a=>`${a.dayOfWeek}@${a.startTime}-${a.endTime}`).join(';'),tuitionEvidence:e.subjectCapabilities.map(s=>`${s.subjectName}:${s.tuitionMin}-${s.tuitionMax}`).join(';'),label:'',evidenceNote:'',candidateSnapshotSha256:''}});
const candidateSnapshotSha256=sha(JSON.stringify(pairs));
for(const row of annotation)row.candidateSnapshotSha256=candidateSnapshotSha256;
const csv=rows=>{const fields=Object.keys(rows[0]);return [fields.join(','),...rows.map(row=>fields.map(f=>`"${String(row[f]).replaceAll('"','""')}"`).join(','))].join('\n')+'\n'};
mkdirSync(out,{recursive:true});
const files={};
for(const [name,data] of [['candidate-snapshot.json',JSON.stringify(pairs,null,2)+'\n'],['annotation-a.csv',csv(annotation)],['annotation-b.csv',csv(annotation)],['adjudication.csv',csv(annotation.map(r=>({queryId:r.queryId,pseudonymousTutorId:r.pseudonymousTutorId,labelA:'',labelB:'',finalLabel:'',adjudicator:'',rationale:''})))],['qdrant-inventory.json',JSON.stringify({capturedAt:timestamp,collection:'tutor_capabilities_v1',points:points.map(p=>({id:p.id,...p.payload})).sort((a,b)=>a.id.localeCompare(b.id))},null,2)+'\n']]){writeFileSync(`${out}/${name}`,data);files[name]=sha(data);}
const manifest={schemaVersion:'p2-kltn-v2',createdAt:timestamp,sourceP2ManifestSha256:sha(read('P2_DATASET_MANIFEST.json')),sourceP2CandidateCanonicalSha256:originalManifest.candidateSnapshotSha256,queryFile:'../P2_QUERIES.json',queryFileSha256:sha(read('P2_QUERIES.json')),queryCount:queries.length,pairCount:pairs.length,changedEvidenceRows:changedRows,unchangedEvidenceRows:pairs.length-changedRows,candidateSnapshotSha256,qdrantPoints:points.length,changedP2PointHashes:changedPoints.length,oldPointMetadataUnchanged:oldUnchanged,files,humanLabels:'PENDING'};
writeFileSync(`${out}/manifest.json`,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({queryCount:queries.length,pairs:pairs.length,changedRows,qdrantPoints:points.length,changedPointHashes:changedPoints.length}));
