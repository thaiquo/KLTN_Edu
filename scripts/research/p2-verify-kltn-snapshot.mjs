import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const base='docs/research/p2',out=`${base}/kltn-v2`;
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=(path)=>readFileSync(path);
const manifest=JSON.parse(read(`${out}/manifest.json`));
const pairs=JSON.parse(read(`${out}/candidate-snapshot.json`));
const original=JSON.parse(read(`${base}/P2_CANDIDATE_SNAPSHOT.json`));
const queries=JSON.parse(read(`${base}/P2_QUERIES.json`));
if(sha(read(`${base}/P2_DATASET_MANIFEST.json`))!==manifest.sourceP2ManifestSha256)throw Error('P2 manifest changed');
if(sha(read(`${base}/P2_QUERIES.json`))!==manifest.queryFileSha256)throw Error('Queries changed');
for(const [name,hash] of Object.entries(manifest.files))if(sha(read(`${out}/${name}`))!==hash)throw Error(`Hash mismatch ${name}`);
if(sha(JSON.stringify(pairs))!==manifest.candidateSnapshotSha256)throw Error('Canonical candidate mismatch');
if(queries.length!==100||pairs.length!==700||original.length!==700)throw Error('Dataset count mismatch');
let changed=0;
for(let i=0;i<pairs.length;i++){
 const a=original[i],b=pairs[i];
 if(a.queryId!==b.queryId||a.tutorId!==b.tutorId||a.pseudonymousTutorId!==b.pseudonymousTutorId||JSON.stringify(a.hardViolations)!==JSON.stringify(b.hardViolations))throw Error(`Pair mapping mismatch ${i}`);
 if(a.candidateDocumentSha256!==b.candidateDocumentSha256)changed++;
 if(a.tutorId<=920030 && a.candidateDocumentSha256!==b.candidateDocumentSha256)throw Error(`Historical tutor evidence changed ${i}`);
}
if(changed!==manifest.changedEvidenceRows||manifest.qdrantPoints!==161||manifest.changedP2PointHashes!==54||!manifest.oldPointMetadataUnchanged)throw Error('Changed-row/point verification failed');
for(const name of ['annotation-a.csv','annotation-b.csv']){
 const lines=read(`${out}/${name}`).toString().trimEnd().split('\n');
 if(lines.length!==701||lines.slice(1).some(line=>!line.includes(',"","",')))throw Error(`Annotation labels not blank ${name}`);
}
console.log(JSON.stringify({status:'PASS',queries:queries.length,pairs:pairs.length,changedEvidenceRows:changed,unchangedEvidenceRows:pairs.length-changed,points:manifest.qdrantPoints,humanLabels:0}));
