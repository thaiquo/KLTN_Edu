import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = (path) => new URL(path, root);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const sha = (value) => createHash('sha256').update(Buffer.isBuffer(value)||typeof value==='string' ? value : JSON.stringify(value)).digest('hex');
const csvRows = (path) => {
  const source = readFileSync(at(path), 'utf8').replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false;
  for (let i=0;i<source.length;i++) {
    const ch=source[i];
    if (ch==='"' && quoted && source[i+1]==='"') { field+='"'; i++; }
    else if (ch==='"') quoted=!quoted;
    else if (ch===',' && !quoted) { row.push(field); field=''; }
    else if ((ch==='\n'||ch==='\r') && !quoted) {
      if(ch==='\r'&&source[i+1]==='\n')i++;
      row.push(field);field='';if(row.some(Boolean))rows.push(row);row=[];
    } else field+=ch;
  }
  if(row.length||field){row.push(field);rows.push(row);}
  const [header,...data]=rows;
  return data.map(values=>Object.fromEntries(header.map((name,index)=>[name,values[index]??''])));
};
const key = (row) => `${row.queryId}|${row.pseudonymousTutorId}`;
const disagreements = csvRows('docs/research/p4/P4_DISAGREEMENTS_NEED_ADJUDICATION.csv');
const snapshot = read('docs/research/p2/kltn-v2/candidate-snapshot.json');
const queries = read('docs/research/p2/P2_QUERIES.json');
const bySnapshot = new Map(snapshot.map((row)=>[key(row),row]));
const byQuery = new Map(queries.map((row)=>[row.queryId,row]));
if(disagreements.length!==33||new Set(disagreements.map(key)).size!==33)throw Error('Expected exactly 33 disagreement pairs');
const scrub = (value) => String(value??'').replace(/[\w.+-]+@[\w.-]+/g,'[EMAIL]')
  .replace(/(?:\+?\d[\d .()-]{8,}\d)/g,'[PHONE]');
const inputs = disagreements.map((pair)=>{
  const candidate=bySnapshot.get(key(pair)),q=byQuery.get(pair.queryId);
  if(!candidate||!q)throw Error(`Missing frozen evidence for ${key(pair)}`);
  return { queryId:pair.queryId,pseudonymousTutorId:pair.pseudonymousTutorId,
    studentNeed:scrub(q.text),structuredRequirement:{subjectCode:q.subjectCode,levelCode:q.levelCode,
      teachingMode:q.teachingMode,preferredSchedule:q.preferredSchedule,budgetMax:q.budgetMax,
      scheduleConstraintMode:q.scheduleConstraintMode,budgetConstraintMode:q.budgetConstraintMode,
      weakTopics:q.weakTopics},hardViolations:candidate.hardViolations,
    tutorEvidence:{bio:scrub(candidate.publicEvidence.bio),subjectCapabilities:candidate.publicEvidence.subjectCapabilities,
      teachingModes:candidate.publicEvidence.teachingModes,availability:candidate.publicEvidence.availability} };
});
const promptVersion='p4-fix-adjudication-v2-budget-hard';
const instruction=`Bạn là công cụ GỢI Ý để người thật phân xử nhãn relevance EduConnect. Chỉ dùng bằng chứng được cung cấp. Không biết nhãn A/B hay ranking. Xét HARD trước, dùng hardViolations trong snapshot làm tín hiệu đã xác minh: nếu danh sách không rỗng thì label 0. Với ngân sách trần HARD, chỉ vi phạm nếu tuitionMin của mọi capability phù hợp lớn hơn budgetMax; tuitionMax lớn hơn budgetMax một mình KHÔNG phải vi phạm vì gia sư có thể nhận mức thấp hơn. Với lịch SOFT hoặc ngân sách SOFT không loại ứng viên. Rubric: 2 = phù hợp mạnh có bằng chứng cụ thể cho chủ đề và các ràng buộc; 1 = phù hợp một phần/khả dĩ, chuyên đề thiếu hoặc chỉ chung chung, hoặc SOFT compromise; 0 = vi phạm HARD hoặc có bằng chứng tích cực về không tương thích. Hồ sơ im lặng không chứng minh gia sư không có năng lực. Cụm trong mệnh đề phủ định/hạn chế không là bằng chứng chuyên môn tích cực. Với mỗi cặp trả một object: queryId, pseudonymousTutorId, suggestedLabel (0/1/2), suggestedRationale tiếng Việt cụ thể, supportingEvidence là trích đoạn NGUYÊN VĂN ngắn từ bio/subject description, tên hardViolations hoặc trường capability có giá trị đúng; nếu không có, ghi 'Không có bằng chứng trực tiếp trong snapshot'; uncertainty LOW/MEDIUM/HIGH. Không bịa thông tin. Không nêu tên thật hoặc liên hệ.`;
const model=process.env.P4_GEMINI_MODEL||'gemini-3.5-flash-lite';
const apiKey=process.env.GEMINI_API_KEY;
if(!apiKey)throw Error('GEMINI_API_KEY missing');
const outputPath=at('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.json');
const existing=process.env.P4_RESUME==='1' ? read('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.json') : null;
const evidence=existing??{schemaVersion:'p4-fix-adjudication-v1',promptVersion,promptSha256:sha(instruction),
  configuredModel:model,baselineSnapshotSha256:sha(readFileSync(at('docs/research/p2/kltn-v2/candidate-snapshot.json'))),
  blindedInputs:true,includesLabelsOrRanksInPrompt:false,proposals:[],failures:[]};
const save=()=>writeFileSync(outputPath,JSON.stringify(evidence,null,2)+'\n');
if(!existing)save();
const schema={type:'ARRAY',items:{type:'OBJECT',properties:{queryId:{type:'STRING'},
  pseudonymousTutorId:{type:'STRING'},suggestedLabel:{type:'INTEGER'},
  suggestedRationale:{type:'STRING'},supportingEvidence:{type:'STRING'},
  uncertainty:{type:'STRING',enum:['LOW','MEDIUM','HIGH']}},
  required:['queryId','pseudonymousTutorId','suggestedLabel','suggestedRationale','supportingEvidence','uncertainty']}};
const valid=(proposal, input)=>{
  if(proposal.queryId!==input.queryId||proposal.pseudonymousTutorId!==input.pseudonymousTutorId
    ||![0,1,2].includes(proposal.suggestedLabel)||!['LOW','MEDIUM','HIGH'].includes(proposal.uncertainty)
    ||!proposal.suggestedRationale?.trim()||!proposal.supportingEvidence?.trim())return false;
  if(input.hardViolations.length && proposal.suggestedLabel!==0)return false;
  if(!input.hardViolations.includes('BUDGET') && proposal.suggestedLabel===0
    && /vi phạm.*ngân sách|ngân sách.*vi phạm/i.test(proposal.suggestedRationale))return false;
  const evidenceText=proposal.supportingEvidence.trim().toLocaleLowerCase('vi');
  const source=[input.tutorEvidence.bio,...input.tutorEvidence.subjectCapabilities.map(x=>x.description),
    ...input.hardViolations,JSON.stringify(input.tutorEvidence),JSON.stringify(input.structuredRequirement)]
    .join(' ').toLocaleLowerCase('vi');
  const compact=(text)=>text.normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').replace(/[^\p{L}\p{N}]/gu,'');
  return evidenceText==='không có bằng chứng trực tiếp trong snapshot'
    || source.includes(evidenceText) || compact(source).includes(compact(evidenceText))
    || input.hardViolations.some(x=>evidenceText.includes(x.toLocaleLowerCase('vi')));
};
const pending=inputs.filter(x=>!evidence.proposals.some(y=>key(y)===key(x)))
  .slice(0,Number(process.env.P4_LIMIT||33));
for(let start=0;start<pending.length;start+=3){
  const batch=pending.slice(start,start+3);
  let success=false,lastError='';
  for(let attempt=1;attempt<=2&&!success;attempt++){
    try{
      const request={contents:[{role:'user',parts:[{text:instruction+'\nINPUT_JSON='+JSON.stringify(batch)}]}],
        generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:schema,maxOutputTokens:3000}};
      const started=Date.now();
      const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
        method:'POST',headers:{'content-type':'application/json','x-goog-api-key':apiKey},
        body:JSON.stringify(request),signal:AbortSignal.timeout(90000)});
      if(!response.ok)throw Error(`HTTP_${response.status}`);
      const body=await response.json();
      const text=body.candidates?.[0]?.content?.parts?.map(part=>part.text??'').join('')??'';
      const proposals=JSON.parse(text);
      if(!Array.isArray(proposals)||proposals.length!==batch.length
        ||batch.some(input=>!valid(proposals.find(x=>key(x)===key(input))??{},input))){
        writeFileSync(at('backend/ai-service/target/p4-fix-rejected-proposal.json'),
          JSON.stringify({batchKeys:batch.map(key),proposals},null,2)+'\n');
        throw Error('SCHEMA_OR_EVIDENCE_INVALID');
      }
      for(const proposal of proposals){
        const input=batch.find(x=>key(x)===key(proposal));
        evidence.proposals.push({...proposal,modelVersion:body.modelVersion??null,
          modelVerification:body.modelVersion?'PROVIDER_REPORTED':'NOT_PROVIDER_VERIFIED',
          responseId:body.responseId??null,promptVersion,promptSha256:sha(instruction),
          evaluatedAt:new Date().toISOString(),batchLatencyMs:Date.now()-started,
          inputSha256:sha(input)});
      }
      save();success=true;
      console.log(`proposed ${evidence.proposals.length}/33 via batch ${start/3+1}`);
    }catch(error){lastError=error.message; if(attempt<2)await new Promise(resolve=>setTimeout(resolve,2000));}
  }
  if(!success){evidence.failures.push({pairKeys:batch.map(key),error:lastError,attempts:2});save();
    console.log(`blocked batch ${start/3+1}: ${lastError}`);}
  await new Promise(resolve=>setTimeout(resolve,1000));
}
const rows=evidence.proposals.sort((a,b)=>key(a).localeCompare(key(b)));
const header=['queryId','pseudonymousTutorId','suggestedLabel','suggestedRationale','supportingEvidence','uncertainty',
  'modelVersion','modelVerification','promptVersion','promptSha256','evaluatedAt','inputSha256'];
const q=(v)=>`"${String(v??'').replaceAll('"','""')}"`;
writeFileSync(at('docs/research/p4/fix/P4_AI_ADJUDICATION_PROPOSALS.csv'),[header.join(','),...rows.map(row=>header.map(k=>q(row[k])).join(','))].join('\n')+'\n');
console.log(JSON.stringify({suggested:rows.length,missing:33-rows.length,failedBatches:evidence.failures.length,model}));
