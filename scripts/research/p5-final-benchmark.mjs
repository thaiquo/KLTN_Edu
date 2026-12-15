import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url),at=p=>new URL(p,root);
const load=p=>JSON.parse(readFileSync(at(p),'utf8'));
const sha=p=>createHash('sha256').update(readFileSync(at(p))).digest('hex');
const base='docs/research/p5/final/';
const queries=load(base+'P5_HOLDOUT_QUERIES.json'),snapshot=load(base+'P5_CANDIDATE_SNAPSHOT.json'),runtime=load(base+'P5_RUNTIME_CAPTURE.json');
const byQuery=Map.groupBy(snapshot,r=>r.queryId),byRuntime=new Map(runtime.cases.map(c=>[c.queryId,c]));
if(queries.length!==20||snapshot.length!==108||runtime.cases.length!==20)throw Error('P5 coverage incomplete');
const segmenter=new Intl.Segmenter('vi',{granularity:'word'});
const tokenize=v=>[...segmenter.segment(String(v??'').normalize('NFC').toLocaleLowerCase('vi'))].map(x=>x.segment.trim()).filter(x=>/[\p{L}\p{N}]/u.test(x));
const corpus=r=>[r.publicEvidence.bio,...r.publicEvidence.subjectCapabilities.flatMap(c=>[c.subjectName,c.description,...c.levels.map(l=>l.name)])].join(' ');
function bm25(q,rows){const docs=rows.map(r=>tokenize(corpus(r))),avg=docs.reduce((a,b)=>a+b.length,0)/docs.length||1,terms=[...new Set(tokenize(q.text))];
  const df=new Map(terms.map(t=>[t,docs.filter(d=>d.includes(t)).length]));
  return new Map(rows.map((r,i)=>{const counts=new Map();for(const t of docs[i])counts.set(t,(counts.get(t)||0)+1);
    const score=terms.reduce((sum,t)=>{const f=counts.get(t)||0;if(!f)return sum;const idf=Math.log(1+(rows.length-df.get(t)+.5)/(df.get(t)+.5));
      return sum+idf*f*2.2/(f+1.2*(.25+.75*docs[i].length/avg));},0);return[r.pseudonymousTutorId,score];}));}
const rank=(ids,scores,ties)=>[...ids].sort((a,b)=>(scores.get(b)??0)-(scores.get(a)??0)||ties.indexOf(a)-ties.indexOf(b)||a.localeCompare(b));
const structured=(ids,scores,results)=>[...ids].sort((a,b)=>(scores.get(b)??0)-(scores.get(a)??0)||
  Number(results.get(b)?.rating??0)-Number(results.get(a)?.rating??0)||Number(results.get(b)?.reviewCount??0)-Number(results.get(a)?.reviewCount??0)||a.localeCompare(b));
const rrf=(sources,ids)=>new Map(ids.map(id=>[id,sources.reduce((n,list)=>{const i=list.indexOf(id);return n+(i<0?0:1/(61+i));},0)]));
const cases=[];
for(const q of queries){const rows=byQuery.get(q.queryId),live=byRuntime.get(q.queryId);if(!rows||!live||live.match.http!==200||live.semantic.http!==200)throw Error(`Runtime missing ${q.queryId}`);
  const ids=rows.filter(r=>r.hardViolations.length===0).map(r=>r.pseudonymousTutorId),result=new Map(live.match.results.map(x=>[x.tutorAlias,x]));
  if(live.match.offSnapshotReturned||live.match.results.length!==ids.length||ids.some(id=>!result.has(id))||live.match.eligibleCandidates!==ids.length)throw Error(`Match HARD/snapshot mismatch ${q.queryId}`);
  const manual=runtime.manualScopes.find(s=>s.scope===live.scope)?.order.filter(id=>ids.includes(id));if(manual?.length!==ids.length)throw Error(`B0 mismatch ${q.queryId}`);
  const s1=new Map(ids.map(id=>{const cs=result.get(id).criteria.filter(c=>c.criterion!=='specialty'),w=cs.reduce((n,c)=>n+Number(c.weight),0);return[id,w?100*cs.reduce((n,c)=>n+Number(c.contribution),0)/w:0];}));
  const s2=new Map(ids.map(id=>[id,Number(result.get(id).rawScore)-Number(result.get(id).semantic.normalizedSignal)]));
  const s4=new Map(ids.map(id=>[id,Number(result.get(id).rawScore)+Number(result.get(id).semantic.rankBoost)]));
  if([...s2.values(),...s4.values()].some(x=>!Number.isFinite(x)))throw Error(`Score missing ${q.queryId}`);
  const sem=live.semantic.candidates.filter(x=>ids.includes(x.tutorAlias));
  const semIds=sem.map(x=>x.tutorAlias),semScores=new Map(sem.map(x=>[x.tutorAlias,Number(x.semanticSimilarity)]));
  if(new Set(semIds).size!==semIds.length)throw Error(`Duplicate semantic hit ${q.queryId}`);
  const lex=bm25(q,rows),B1=structured(ids,s1,result),B2=structured(ids,s2,result),BM25=rank(ids,lex,manual);
  const rankings={B0:manual,B1,B2,B3:semIds,B4:structured(ids,s4,result),BM25,
    RRF:rank(ids,rrf([B1,BM25,semIds],ids),manual),COSINE:rank(semIds,semScores,semIds)};
  const liveOrder=live.match.results.map(x=>x.tutorAlias);
  const b4Disagreement=rankings.B4.some((id,i)=>id!==liveOrder[i]);
  cases.push({queryId:q.queryId,intentFamilyId:q.intentFamilyId,candidateCount:rows.length,eligibleCount:ids.length,
    hardExcluded:rows.length-ids.length,semanticHitCount:semIds.length,matchLatencyMs:live.match.durationMs,
    semanticLatencyMs:live.semantic.durationMs,top1B4DiffersFromB2:rankings.B4[0]!==B2[0],
    cosineDuplicatesB3:rankings.COSINE.every((id,i)=>id===semIds[i]),b4DisagreementWithProductionOrder:b4Disagreement,rankings});
}
const doc={schemaVersion:'p5-technical-benchmark-v1',createdAt:new Date().toISOString(),labelGate:'PENDING_HUMAN_REVIEW',
  relevanceMetrics:null,querySha256:sha(base+'P5_HOLDOUT_QUERIES.json'),snapshotSha256:sha(base+'P5_CANDIDATE_SNAPSHOT.json'),
  runtimeSha256:sha(base+'P5_RUNTIME_CAPTURE.json'),methods:['B0','B1','B2','B3','B4','BM25','RRF','COSINE'],
  primaryComparison:'B4 versus B2, NDCG@5 when human labels approved',
  rankAgreementWithB4:Object.fromEntries(['B0','B1','B2','B3','BM25','RRF','COSINE'].map(method=>[method,{
    top1Agreement:cases.filter(c=>c.rankings[method][0]===c.rankings.B4[0]).length,
    meanTop5Overlap:cases.reduce((n,c)=>n+c.rankings[method].slice(0,5).filter(id=>c.rankings.B4.slice(0,5).includes(id)).length/5,0)/cases.length
  }])),cases};
writeFileSync(at(base+'P5_BENCHMARK_RESULTS.json'),JSON.stringify(doc,null,2)+'\n');
console.log(JSON.stringify({queries:cases.length,top1Changes:cases.filter(c=>c.top1B4DiffersFromB2).length,
  b4Disagreements:cases.filter(c=>c.b4DisagreementWithProductionOrder).length,
  cosineDuplicates:cases.filter(c=>c.cosineDuplicatesB3).length,semanticCoverage:cases.reduce((n,c)=>n+c.semanticHitCount,0)}));
