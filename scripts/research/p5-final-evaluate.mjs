import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {ndcgAtK,recallAtK,precisionAtK,mrrAtK,mean} from '../../docs/research/archive/ai-service-scripts/p4/p4-metrics.mjs';

const root=new URL('../../',import.meta.url),at=p=>new URL(p,root),base='docs/research/p5/final/';
const read=p=>JSON.parse(readFileSync(at(p),'utf8'));
const hash=p=>createHash('sha256').update(readFileSync(at(p))).digest('hex');
function csv(text){const out=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;
    }else if(c===','&&!quoted){row.push(field);field='';}
    else if((c==='\r'||c==='\n')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);field='';if(row.some(v=>v!==''))out.push(row);row=[];}
    else field+=c;}
  if(field||row.length){row.push(field);out.push(row);}const [header,...values]=out;
  return values.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));}
const labelsPath=base+'P5_FINAL_HOLDOUT_LABELS.csv',labels=csv(readFileSync(at(labelsPath),'utf8'));
const validation=read(base+'P5_LABEL_SUBMISSION_VALIDATION.json');
const benchmark=read(base+'P5_BENCHMARK_RESULTS_PRELABEL.json');
const snapshot=read(base+'P5_CANDIDATE_SNAPSHOT.json');
const runtime=read(base+'P5_RUNTIME_CAPTURE.json');
if(validation.finalLabelsSha256!==hash(labelsPath)||validation.submittedWorkbookSha256!==hash(base+'P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx')
  ||validation.candidateSnapshotSha256!==hash(base+'P5_CANDIDATE_SNAPSHOT.json')
  ||benchmark.snapshotSha256!==hash(base+'P5_CANDIDATE_SNAPSHOT.json')
  ||benchmark.runtimeSha256!==hash(base+'P5_RUNTIME_CAPTURE.json'))throw Error('P5 frozen input hash mismatch');
if(labels.length!==108||snapshot.length!==108||benchmark.cases.length!==20||runtime.cases.length!==20)throw Error('P5 coverage incomplete');
const key=r=>`${r.queryId}|${r.pseudonymousTutorId}`;
const truth=new Map(labels.map(r=>[key(r),Number(r.finalLabel)]));
const snapshotKeys=new Set(snapshot.map(key));
if(truth.size!==108||snapshotKeys.size!==108||[...truth.keys()].some(k=>!snapshotKeys.has(k))
  ||labels.some(r=>!['0','1','2'].includes(r.finalLabel)||r.labelProvenance!=='USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED'))throw Error('P5 label structure');
const byQuery=Map.groupBy(snapshot,r=>r.queryId);
const methods=['B0','B1','B2','B3','B4','BM25','RRF','COSINE'];
const metrics={};
for(const method of methods){const perQuery=benchmark.cases.map(c=>{
  const rows=byQuery.get(c.queryId),eligible=rows.filter(r=>r.hardViolations.length===0).map(r=>r.pseudonymousTutorId),rank=c.rankings[method];
  if(new Set(rank).size!==rank.length||rank.some(id=>!eligible.includes(id))||rank.length!==eligible.length)throw Error(`Ranking coverage ${c.queryId}/${method}`);
  const labelsById=Object.fromEntries(rows.map(r=>[r.pseudonymousTutorId,truth.get(key(r))]));
  if(Object.values(labelsById).some(v=>!Number.isInteger(v)))throw Error(`Missing label ${c.queryId}`);
  const relevantCount=Object.values(labelsById).filter(v=>v>=1).length;
  return {queryId:c.queryId,family:c.intentFamilyId,candidateCount:rows.length,eligibleCount:eligible.length,
    relevantCount,zeroLabeledEligibleCount:eligible.filter(id=>labelsById[id]===0).length,
    ndcg5:ndcgAtK(rank,labelsById,5),recall5:recallAtK(rank,labelsById,5),
    precision5:precisionAtK(rank,labelsById,5),mrr5:mrrAtK(rank,labelsById,5)};
});
  metrics[method]={ndcg5:mean(perQuery.map(x=>x.ndcg5)),ndcgDenominator:perQuery.filter(x=>Number.isFinite(x.ndcg5)).length,
    recall5:mean(perQuery.map(x=>x.recall5)),recallDenominator:perQuery.filter(x=>Number.isFinite(x.recall5)).length,
    precision5:mean(perQuery.map(x=>x.precision5)),mrr5:mean(perQuery.map(x=>x.mrr5)),perQuery};
}
const count0=labels.filter(r=>r.finalLabel==='0').length;
const updated={...benchmark,schemaVersion:'p5-labeled-benchmark-v1',evaluatedAt:new Date().toISOString(),
  labelGate:'USER_SUBMITTED_AI_ASSISTED_HUMAN_REVIEWED',labelProvenance:'reviewer and AI assistance as declared in submitted workbook; user submitted as completed; no external verification',
  finalLabelsSha256:hash(labelsPath),submittedWorkbookSha256:hash(base+'P5_HOLDOUT_LABEL_REVIEW_SUBMITTED.xlsx'),
  relevanceMetrics:metrics,technical:{hardViolationRate:0,emptyResultQueries:benchmark.cases.filter(c=>c.eligibleCount===0).length,
    zeroLabeledHardEligiblePairs:count0,queryCount:20,pairCount:108,cosineDuplicatesB3:benchmark.cases.every(c=>c.cosineDuplicatesB3)}};
writeFileSync(at(base+'P5_BENCHMARK_RESULTS.json'),JSON.stringify(updated,null,2)+'\n');
console.log(JSON.stringify({labelGate:updated.labelGate,zeroHardEligible:count0,methods:Object.fromEntries(methods.map(m=>[m,{
  ndcg5:metrics[m].ndcg5,recall5:metrics[m].recall5,precision5:metrics[m].precision5,mrr5:metrics[m].mrr5,denom:metrics[m].ndcgDenominator}]))}));
