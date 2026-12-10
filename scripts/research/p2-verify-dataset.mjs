import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='docs/research/p2';
const json=name=>JSON.parse(readFileSync(`${dir}/${name}`,'utf8'));
const manifest=json('P2_DATASET_MANIFEST.json'), queries=json('P2_QUERIES.json'), pairs=json('P2_CANDIDATE_SNAPSHOT.json'), inventory=json('P2_QDRANT_INVENTORY.json'), split=json('P2_SPLIT_MANIFEST.json');
const digest=b=>createHash('sha256').update(b).digest('hex');
for(const [name,expected] of Object.entries(manifest.files)) if(digest(readFileSync(`${dir}/${name}`))!==expected) throw Error(`File hash mismatch ${name}`);
for(const [path,expected] of Object.entries(manifest.sourceFileSha256)) if(digest(readFileSync(path))!==expected) throw Error(`Source hash mismatch ${path}`);
if(digest(JSON.stringify(pairs))!==manifest.candidateSnapshotSha256) throw Error('Canonical candidate hash mismatch');
if(queries.length!==100||pairs.length!==700||inventory.points.length!==161||!inventory.p1OldPointsExactMatch) throw Error('Counts/index mismatch');
const queryIds=new Set(queries.map(q=>q.queryId));
if(queryIds.size!==100||new Set(pairs.map(p=>`${p.queryId}|${p.pseudonymousTutorId}`)).size!==700) throw Error('Duplicate ID');
for(const q of queries){const group=pairs.filter(p=>p.queryId===q.queryId);if(group.length!==7)throw Error(`Candidate count ${q.queryId}`);}
const tuning=new Set(split.tuningFamilies), test=new Set(split.testFamilies);
if(tuning.size!==15||test.size!==5||[...tuning].some(x=>test.has(x))) throw Error('Split overlap');
if(queries.some(q=>q.split!==(tuning.has(q.intentFamilyId)?'TUNING':'TEST')))throw Error('Split mismatch');
for(const name of ['P2_ANNOTATION_A.csv','P2_ANNOTATION_B.csv']){
 const text=readFileSync(`${dir}/${name}`,'utf8');
 if(text.trimEnd().split('\n').length!==701||!text.startsWith('queryId,pseudonymousTutorId,'))throw Error(`Annotation structure ${name}`);
 if(text.split('\n').slice(1).filter(Boolean).some(line=>!line.includes(',"","",')))throw Error(`Nonblank label ${name}`);
}
console.log(JSON.stringify({status:'PASS',queries:queries.length,pairs:pairs.length,tuningFamilies:tuning.size,testFamilies:test.size,points:inventory.points.length,humanLabels:0}));
