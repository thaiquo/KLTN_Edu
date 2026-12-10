import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';
const root=new URL('../../',import.meta.url),at=p=>new URL(p,root);
const queries=JSON.parse(readFileSync(at('docs/research/p5/final/P5_HOLDOUT_QUERIES.json'),'utf8'));
const snapshot=JSON.parse(readFileSync(at('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT.json'),'utf8'));
const meta=JSON.parse(readFileSync(at('docs/research/p5/final/P5_CANDIDATE_SNAPSHOT_META.json'),'utf8'));
const path=at('docs/research/p5/final/P5_HOLDOUT_LABEL_REVIEW.xlsx');
if(existsSync(path))throw Error('P5 review workbook already exists');
const queryById=new Map(queries.map(q=>[q.queryId,q]));
const wb=Workbook.create(),sh=wb.worksheets.add('Label review');
sh.showGridLines=false;
sh.getRange('A:A').format.columnWidth=2.83203125;
sh.getRange('B2').values=[['P5 Holdout Relevance Review']];
sh.getRange('B3').values=[['Label review']];
sh.getRange('B5').values=[['Assign 0/1/2 after checking HARD eligibility and tutor evidence. Do not view ranking or scores. Record reviewer, rationale and review time.']];
sh.getRange('B6').values=[['Synthetic research queries; human labels pending.']];
sh.getRange('B2:Q2').format.borders={bottom:{style:'thin',color:'#B9C9D4'}};
sh.getRange('B2').format.font={name:'Helvetica Neue',size:14,bold:true,color:'#233B50'};
sh.getRange('B3:Q6').format.font={name:'Helvetica Neue',size:10,color:'#233B50'};
const headers=['queryId','intentFamilyId','tutorAlias','queryText','subject','level','hardViolations',
  'bio','subjectEvidence','availability','tuitionVND','label','evidenceNote','reviewerName','reviewedAt','aiToolUse'];
sh.getRange('B8:Q8').values=[headers];
const rows=snapshot.map(s=>{
  const q=queryById.get(s.queryId);
  if(!q)throw Error(`No query ${s.queryId}`);
  const cap=s.publicEvidence.subjectCapabilities.find(c=>c.subjectId===q.subjectId
    &&c.levels.some(l=>l.id===q.levelId));
  if(!cap)throw Error(`No subject capability ${s.queryId}/${s.pseudonymousTutorId}`);
  return [s.queryId,q.intentFamilyId,s.pseudonymousTutorId,q.text,q.subjectCode,q.levelCode,
    s.hardViolations.join('|'),s.publicEvidence.bio,cap.description,
    s.publicEvidence.availability.map(a=>`${a.dayOfWeek}@${a.startTime}-${a.endTime}`).join('; '),
    `${cap.tuitionMin}-${cap.tuitionMax}`,null,null,null,null,null];
});
if(rows.length!==meta.pairCount)throw Error('Snapshot coverage mismatch');
sh.getRange(`B9:Q${8+rows.length}`).values=rows;
sh.getRange(`B8:Q${8+rows.length}`).format.font={name:'Helvetica Neue',size:10,color:'#263238'};
sh.getRange('B8:Q8').format={fill:'#233B50',font:{name:'Helvetica Neue',size:10,bold:true,color:'#FFFFFF'}};
sh.getRange('B8:Q8').format.rowHeight=30;
sh.getRange('B8:Q8').format.horizontalAlignment='center';
sh.getRange(`B9:Q${8+rows.length}`).format.wrapText=true;
sh.getRange(`B9:Q${8+rows.length}`).format.rowHeight=66;
for(const [col,width] of Object.entries({B:16,C:18,D:18,E:60,F:18,G:20,H:25,I:52,J:52,K:30,L:20,M:10,N:48,O:22,P:24,Q:18}))
  sh.getRange(`${col}:${col}`).format.columnWidth=width;
sh.getRange(`M9:Q${8+rows.length}`).format.fill='#FFF3D2';
sh.getRange(`M9:M${8+rows.length}`).dataValidation={rule:{type:'list',values:['0','1','2']}};
sh.tables.add(`B8:Q${8+rows.length}`,true,'P5HoldoutLabelReview');
sh.freezePanes.freezeRows(8);
wb.recalculate();
const output=await SpreadsheetFile.exportXlsx(wb);
await output.save(fileURLToPath(path));
console.log(JSON.stringify({status:'PENDING_HUMAN_REVIEW',rows:rows.length,blankLabels:rows.length}));

