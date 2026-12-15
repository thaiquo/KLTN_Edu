import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root=new URL('../../',import.meta.url),at=p=>new URL(p,root),base='docs/research/p5/final/';
const read=p=>JSON.parse(readFileSync(at(p),'utf8'));
const sha=p=>createHash('sha256').update(readFileSync(at(p))).digest('hex');
const write=(p,v)=>writeFileSync(at(base+p),JSON.stringify(v,null,2)+'\n');
const q=read(base+'P5_HOLDOUT_QUERIES.json'),snap=read(base+'P5_CANDIDATE_SNAPSHOT.json'),meta=read(base+'P5_CANDIDATE_SNAPSHOT_META.json'),
  runtime=read(base+'P5_RUNTIME_CAPTURE.json'),benchmark=read(base+'P5_BENCHMARK_RESULTS.json');
const submitted=read(base+'P5_LABEL_SUBMISSION_VALIDATION.json');
const statistics=read(base+'P5_STATISTICAL_TESTS.json');
const p4=read('docs/research/p4/fix/P4_FIX_ADJUDICATION_FINAL_MANIFEST.json');
const p4repro=read('docs/research/p4/fix/P4_FIX_REPRODUCIBILITY.json');
const p4eval=read('docs/research/p4/fix/P4_FIX_FINAL_EVALUATION.json'),p4stats=read('docs/research/p4/fix/P4_FIX_FINAL_STATISTICS.json');
const required=20;
if(q.length!==required||snap.length!==108||runtime.cases.length!==required||benchmark.cases.length!==required)throw Error('P5 coverage');
if(sha(base+'P5_HOLDOUT_QUERIES.json')!==meta.queryFileSha256||sha(base+'P5_CANDIDATE_SNAPSHOT.json')!==meta.candidateSnapshotSha256)throw Error('Frozen P5 hash changed');
if(sha('docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv')!==p4.artifactSha256['docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv'])throw Error('P4 final labels changed');
if(sha('docs/research/p4/fix/P4_ADJUDICATION_APPROVED.csv')!==p4.artifactSha256['docs/research/p4/fix/P4_ADJUDICATION_APPROVED.csv'])throw Error('P4 adjudication changed');
if(sha('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv')!==p4repro.dataFilesSha256['docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv'])throw Error('P4 proposals changed');
for(const [path,expected] of Object.entries(p4repro.sourceFilesSha256))if(sha(path)!==expected)throw Error(`P4 matching source changed: ${path}`);
function parseCsv(input){const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'){
      if(quoted&&input[i+1]==='"'){field+='"';i++;}else quoted=!quoted;
    }else if(c===','&&!quoted){row.push(field);field='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&input[i+1]==='\n')i++;row.push(field);field='';if(row.some(x=>x!==''))rows.push(row);row=[];}
    else field+=c;}
  if(field||row.length){row.push(field);rows.push(row);}return rows;}
const csv=parseCsv(readFileSync(at('docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv'),'utf8'));
const head=csv[0],ix=Object.fromEntries(head.map((x,i)=>[x,i]));
const labels=csv.slice(1);
const keys=labels.map(r=>`${r[ix.queryId]}|${r[ix.pseudonymousTutorId]}`),provenance=Object.groupBy(labels,r=>r[ix.labelProvenance]);
if(labels.length!==700||new Set(keys).size!==700||labels.some(r=>!['0','1','2'].includes(r[ix.finalLabel]))||
  (provenance.AB_AGREEMENT_AI_ASSISTED_REVIEWED??[]).length!==667||
  (provenance.AI_ASSISTED_HUMAN_APPROVED??[]).length!==33)throw Error('P4 labels structure/provenance');
if(labels.some(r=>r[ix.candidateSnapshotSha256]!==p4eval.candidateSnapshotSha256)||
  provenance.AB_AGREEMENT_AI_ASSISTED_REVIEWED.some(r=>r[ix.labelA]!==r[ix.labelB]||r[ix.finalLabel]!==r[ix.labelA])||
  provenance.AI_ASSISTED_HUMAN_APPROVED.some(r=>r[ix.labelA]===r[ix.labelB]))throw Error('P4 snapshot or label lineage');
if(runtime.cases.some(c=>c.match.http!==200||c.semantic.http!==200||c.match.offSnapshotReturned||c.semantic.offSnapshotReturned)||
  benchmark.cases.some(c=>c.b4DisagreementWithProductionOrder))throw Error('P5 runtime checks');
if(submitted.pairCount!==108||submitted.finalLabelsSha256!==sha(base+'P5_FINAL_HOLDOUT_LABELS.csv')||
  submitted.submittedWorkbookSha256!==sha(base+'P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx')||
  submitted.candidateSnapshotSha256!==sha(base+'P5_CANDIDATE_SNAPSHOT.json')||
  benchmark.finalLabelsSha256!==submitted.finalLabelsSha256||statistics.finalLabelsSha256!==submitted.finalLabelsSha256||
  benchmark.labelGate!=='USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED'||
  statistics.status!=='USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED')throw Error('P5 label/evaluation lineage');
const percentile=(a,p)=>{const b=[...a].sort((x,y)=>x-y);const pos=(b.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return Math.round((b[lo]+(b[hi]-b[lo])*(pos-lo))*100)/100;};
const latencies={match:runtime.cases.map(c=>c.match.durationMs),semantic:runtime.cases.map(c=>c.semantic.durationMs),
  accountSearchV2:runtime.manualScopes.map(s=>s.durationMs)};
const latency=read(base+'P5_LATENCY_RESULTS.json');
if(latency.methods.match.n!==20||latency.methods.semantic.n!==20||
  latency.methods.match.p95Ms!==percentile(latencies.match,.95)||
  latency.methods.semantic.p95Ms!==percentile(latencies.semantic,.95))throw Error('P5 latency lineage');
const files=[base+'P5_HOLDOUT_PROTOCOL.md',base+'P5_HOLDOUT_QUERIES.json',base+'P5_CANDIDATE_SNAPSHOT.json',
  base+'P5_HOLDOUT_LABEL_REVIEW.xlsx',base+'P5_RUNTIME_CAPTURE.json',base+'P5_BENCHMARK_RESULTS.json',
  base+'P5_BENCHMARK_RESULTS_PRELABEL.json',base+'P5_STATISTICAL_TESTS_PRELABEL.json',
  base+'P5_REPRODUCIBILITY_MANIFEST_PRELABEL.json',base+'P5_STATISTICAL_TESTS.json',base+'P5_LATENCY_RESULTS.json',
  base+'P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx',base+'P5_FINAL_HOLDOUT_LABELS.csv',
  base+'P5_LABEL_SUBMISSION_VALIDATION.json',
  base+'P5_ANNOTATION_PROVENANCE.md',base+'P5_REVIEWER_RESPONSE_MATRIX.md',
  base+'P5_FINAL_RESEARCH_EVALUATION.md',base+'P5_READINESS_FOR_PAPER.md',
  'scripts/research/p5-final-build-queries.mjs','scripts/research/p5-final-snapshot.mjs',
  'scripts/research/p5-final-label-workbook.mjs','scripts/research/p5-final-runtime.mjs','scripts/research/p5-final-benchmark.mjs',
  'scripts/research/p5-final-evidence.mjs','scripts/research/p5-finalize-labels.py',
  'scripts/research/p5-final-evaluate.mjs','scripts/research/p5-final-statistics.py'];
const headRevision=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('.',root),encoding:'utf8'}).trim();
const manifest={schemaVersion:'p5-final-reproducibility-v2',createdAt:new Date().toISOString(),status:'LABELED_HOLDOUT_EVALUATION_COMPLETE_WITH_LIMITATIONS',
  branch:execFileSync('git',['branch','--show-current'],{cwd:new URL('.',root),encoding:'utf8'}).trim(),head:headRevision,
  runtimeSourceRevision:runtime.sourceRevision,dirtyWorktree:true,mockedApis:false,queryCount:q.length,familyCount:new Set(q.map(x=>x.intentFamilyId)).size,
  candidatePairs:snap.length,uniqueTutorCount:meta.uniqueTutorCount,accountSearchV2TutorCount:meta.accountSearchTotalTutors,
  qdrant:{pointCount:meta.qdrantPointCount,pointDocumentDigest:meta.qdrantPointDocumentDigest},
  p4FinalLabels:{count:700,agreement:667,aiAssistedHumanApproved:33,sha256:sha('docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv')},
  p5UserSubmittedReviewedLabels:108,externalHumanReviewVerification:false,
  submittedWorkbookSha256:submitted.submittedWorkbookSha256,finalP5LabelsSha256:submitted.finalLabelsSha256,
  primaryComparison:statistics.primaryComparison,lambda:3,methodVersion:'P4-FIX',artifactSha256:Object.fromEntries(files.map(p=>[p,sha(p)])),
  checks:{p4FinalHashPreserved:true,p5SnapshotHashPreserved:true,matchHttp200:20,semanticHttp200:20,
    manualSearchHttp200:runtime.manualScopes.filter(s=>s.http===200).length,hardAndCandidateAssertionsPassed:true,
    b4OrderMatchesProduction:20,cosineSameOrderAsB3:benchmark.cases.filter(c=>c.cosineDuplicatesB3).length,
    submitted108LabelsValidated:true,statisticsComplete:true}};
write('P5_REPRODUCIBILITY_MANIFEST.json',manifest);
console.log(JSON.stringify({status:manifest.status,p4Labels:labels.length,p5Queries:q.length,match200:20,semantic200:20,
  matchP95:percentile(latencies.match,.95),semanticP95:percentile(latencies.semantic,.95)}));
