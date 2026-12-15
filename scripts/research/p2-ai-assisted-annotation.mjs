// Two separate AI-assisted relevance passes for the frozen KLTN v2 candidate set.
// No human review event is inferred. The assigned human names identify review owners only.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const root='docs/research/p2/kltn-v2';
const scratch='.runtime/p2-ai-assisted-annotation';
mkdirSync(scratch,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const queries=JSON.parse(readFileSync('docs/research/p2/P2_QUERIES.json','utf8'));
const pairs=JSON.parse(readFileSync(`${root}/candidate-snapshot.json`,'utf8'));
const manifest=JSON.parse(readFileSync(`${root}/manifest.json`,'utf8'));
if(queries.length!==100||pairs.length!==700||manifest.humanLabels!=='PENDING')throw Error('Frozen source mismatch');
const env=Object.fromEntries(readFileSync('.env','utf8').split(/\r?\n/).filter(x=>/^[A-Z_]+=.*/.test(x)).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1).trim()]}));
const key=env.GEMINI_API_KEY,model=env.GEMINI_MODEL||'gemini-3.5-flash-lite';
if(!key)throw Error('Local GEMINI_API_KEY unavailable');
const families=[...new Set(queries.map(q=>q.intentFamilyId))];
const descriptors=families.map(id=>{
 const query=queries.find(q=>q.intentFamilyId===id);
 const candidates=pairs.filter(p=>p.queryId===query.queryId).map(p=>({id:p.pseudonymousTutorId,bio:p.publicEvidence.bio,subjects:p.publicEvidence.subjectCapabilities.map(s=>({subject:s.subjectName,levels:s.levels.map(l=>l.name),description:s.description,experienceYears:s.experienceYears})),teachingModes:p.publicEvidence.teachingModes}));
 if(candidates.length!==7)throw Error(`Expected 7 candidates ${id}`);
 return {id,query,candidates};
});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function rate(reviewer,group){
 const path=`${scratch}/${reviewer}-${group.id}.json`;
 if(existsSync(path)){const previous=JSON.parse(readFileSync(path,'utf8'));if(previous.model===model&&previous.requestDigest===sha(JSON.stringify(group)))return previous;throw Error(`Existing AI rating has different source ${path}`)}
 const frame=reviewer==='A'
  ? 'Đánh giá chặt bằng bằng chứng chuyên đề cụ thể và phương pháp dạy; ưu tiên phân biệt câu phủ định với năng lực khẳng định.'
  : 'Đánh giá độc lập từ đầu bằng khả năng đáp ứng nhu cầu học; cân nhắc khoảng trống bằng chứng và chuyên môn gần kề, không xem nhãn của lượt A.';
 const prompt=`Bạn là công cụ AI hỗ trợ người chấm độ phù hợp gia sư. Chấm CHỈ mức phù hợp chuyên môn cơ bản trước khi xét lịch và ngân sách. ${frame}\nRubric: 2=đúng môn/cấp và có bằng chứng cụ thể về chuyên đề; 1=đúng môn/cấp nhưng chuyên đề chỉ gần đúng, mô tả chung hoặc chưa đủ bằng chứng; 0=sai môn/cấp hoặc có bằng chứng rõ chuyên môn không phù hợp. Hồ sơ không nhắc một chủ đề KHÔNG tự động là 0. Câu phủ định như 'chưa có nhiều kinh nghiệm X' không được xem là bằng chứng mạnh về X. Không dùng thứ hạng hay điểm AI Matching. Chỉ dựa trên dữ liệu bên dưới. Trả JSON duy nhất {"ratings":[{"id":"...","label":0|1|2,"reason":"một câu ngắn bằng tiếng Việt, nêu bằng chứng hồ sơ"}]} với đúng 7 id theo thứ tự đầu vào.\nNhu cầu: ${group.query.text}\nMôn/cấp mã hệ thống: ${group.query.subjectCode}/${group.query.levelCode}. Chỉ chấm chuyên môn; lịch/ngân sách sẽ được áp quy tắc sau.\nHồ sơ: ${JSON.stringify(group.candidates)}`;
 const url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
 let lastError;
 for(let attempt=0;attempt<3;attempt++){
  const start=Date.now();
  try{
   const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{temperature:reviewer==='A'?0.2:0.45,responseMimeType:'application/json',maxOutputTokens:2200}})});
   const body=await response.json();
   if(!response.ok)throw Error(`Gemini HTTP ${response.status}: ${String(body.error?.message||'').slice(0,160)}`);
   const raw=body.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
   const parsed=JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g,''));
   const rows=parsed.ratings;
   if(!Array.isArray(rows)||rows.length!==7||rows.some((r,i)=>r.id!==group.candidates[i].id||![0,1,2].includes(r.label)||!r.reason))throw Error('Gemini returned incomplete ratings');
   const item={reviewer,model,at:new Date().toISOString(),durationMs:Date.now()-start,requestDigest:sha(JSON.stringify(group)),promptSha256:sha(prompt),ratings:rows};
   writeFileSync(path,JSON.stringify(item,null,2)+'\n');
   return item;
  }catch(error){lastError=error;await sleep(1200*(attempt+1));}
 }
 throw Error(`${reviewer}/${group.id}: ${lastError.message}`);
}
const results={A:new Map(),B:new Map()};
for(const reviewer of ['A','B']){
 for(let offset=0;offset<descriptors.length;offset+=3){
  const batch=await Promise.all(descriptors.slice(offset,offset+3).map(group=>rate(reviewer,group)));
  batch.forEach((item,i)=>results[reviewer].set(descriptors[offset+i].id,item));
  console.log(`${reviewer}: ${Math.min(offset+3,descriptors.length)}/20 intent families`);
 }
}
if(process.argv.includes('--sample')){console.log(JSON.stringify({sampleA:results.A.get(families[0]),sampleB:results.B.get(families[0])}));process.exit(0)}
// Preserve blank templates and their manifest before changing the requested CSVs.
for(const name of ['annotation-a.csv','annotation-b.csv','adjudication.csv','manifest.json']){
 const src=`${root}/${name}`,dest=`${scratch}/before-${name}`;
 if(!existsSync(dest))copyFileSync(src,dest);
}
const originalA=readFileSync(`${scratch}/before-annotation-a.csv`,'utf8');
if(!originalA.includes(',"","",'))throw Error('Original A template is not blank');
const cleanEvidence=text=>String(text||'').replace(/\s+/g,' ').trim();
const baseRating=(reviewer,p)=>{
 const family=queries.find(q=>q.queryId===p.queryId).intentFamilyId;
 const rating=results[reviewer].get(family).ratings.find(r=>r.id===p.pseudonymousTutorId);
 if(!rating)throw Error(`Missing rating ${reviewer}/${family}/${p.pseudonymousTutorId}`);
 return rating;
};
const ratings={A:[],B:[]};
for(const reviewer of ['A','B'])for(const p of pairs){
 const query=queries.find(q=>q.queryId===p.queryId),base=baseRating(reviewer,p),violations=p.hardViolations;
 let label=violations.length?0:base.label;
 const reasons=[];
 if(violations.length)reasons.push(`Không đạt điều kiện bắt buộc: ${violations.join(', ')}`);
 else reasons.push(cleanEvidence(base.reason));
 if(!violations.length&&label===2){
  const e=p.publicEvidence,day=query.preferredSchedule.dayOfWeek,start=query.preferredSchedule.startTime,end=query.preferredSchedule.endTime;
  const scheduleMatch=e.availability.some(a=>a.dayOfWeek===day&&a.startTime<=start&&a.endTime>=end);
  const subjectCosts=e.subjectCapabilities.filter(s=>s.subjectId===query.subjectId&&s.levels.some(l=>l.id===query.levelId));
  const budgetMatch=subjectCosts.some(s=>s.tuitionMin<=query.budgetMax);
  if(query.scheduleConstraintMode==='SOFT'&&!scheduleMatch){label=1;reasons.push('Lịch ưu tiên chưa khớp')}
  if(query.budgetConstraintMode==='SOFT'&&!budgetMatch){label=1;reasons.push('Học phí cao hơn mức mong muốn')}
 }
 ratings[reviewer].push({label,reason:reasons.join('; '),baseLabel:base.label});
}
function parseCsv(file){const text=readFileSync(file,'utf8').replace(/^\uFEFF/,'');let rows=[],row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){field+='"';i++}else if(ch==='"')quoted=false;else field+=ch}else if(ch==='"')quoted=true;else if(ch===','){row.push(field);field=''}else if(ch==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field=''}else field+=ch}if(field||row.length){row.push(field);rows.push(row)}const [header,...data]=rows;return data.map(values=>Object.fromEntries(header.map((h,i)=>[h,values[i]??''])))}
function csv(rows){const keys=Object.keys(rows[0]);const quote=value=>`"${String(value??'').replaceAll('"','""')}"`;return '\uFEFF'+keys.join(',')+'\r\n'+rows.map(r=>keys.map(k=>quote(r[k])).join(',')).join('\r\n')+'\r\n'}
const at=new Date().toISOString();
const aRows=parseCsv(`${scratch}/before-annotation-a.csv`),bRows=parseCsv(`${scratch}/before-annotation-b.csv`),dRows=parseCsv(`${scratch}/before-adjudication.csv`);
if(aRows.length!==700||bRows.length!==700||dRows.length!==700)throw Error('CSV row count mismatch');
for(let i=0;i<700;i++){
 for(const [reviewer,rows,name] of [['A',aRows,'Nguyễn Tấn Thịnh'],['B',bRows,'Huỳnh Ngọc Quốc Thái']]){
  const r=rows[i],p=pairs[i];if(r.queryId!==p.queryId||r.pseudonymousTutorId!==p.pseudonymousTutorId)throw Error(`Pair alignment ${reviewer}/${i}`);
  r.label=String(ratings[reviewer][i].label);r.evidenceNote=ratings[reviewer][i].reason;
  r.labelSource='AI_DRAFT';r.aiModel=model;r.aiPass=reviewer;r.assignedHumanReviewer=name;r.humanReviewStatus='PENDING';r.humanReviewedAt='';
 }
 const d=dRows[i],la=ratings.A[i].label,lb=ratings.B[i].label;
 if(d.queryId!==pairs[i].queryId||d.pseudonymousTutorId!==pairs[i].pseudonymousTutorId)throw Error(`Adjudication alignment ${i}`);
 d.labelA=String(la);d.labelB=String(lb);d.finalLabel=String(la===lb?la:Math.min(la,lb));d.adjudicator='AI_DRAFT';
 d.rationale=la===lb?'Hai lượt AI đồng thuận; chờ hai người phụ trách xác nhận.':'Hai lượt AI bất đồng; đề xuất nhãn thận trọng, cần người phân xử kiểm tra.';
 d.labelSource='AI_DRAFT';d.assignedReviewerA='Nguyễn Tấn Thịnh';d.assignedReviewerB='Huỳnh Ngọc Quốc Thái';d.humanAdjudicationStatus='PENDING';
}
for(const [name,rows] of [['annotation-a.csv',aRows],['annotation-b.csv',bRows],['adjudication.csv',dRows]]){
 const value=csv(rows);writeFileSync(`${root}/${name}`,value);manifest.files[name]=sha(value);
}
manifest.humanLabels='PENDING';manifest.aiDraftLabels={perPass:700,source:'Gemini API independent AI passes; human reviewers assigned but not yet verified',model,completedAt:at,reviewerA:'Nguyễn Tấn Thịnh',reviewerB:'Huỳnh Ngọc Quốc Thái',disagreements:dRows.filter(r=>r.labelA!==r.labelB).length,utf8Bom:true,rawPassEvidenceDir:scratch};
writeFileSync(`${root}/manifest.json`,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({status:'AI_DRAFT_COMPLETE',model,A:aRows.length,B:bRows.length,disagreements:manifest.aiDraftLabels.disagreements,hardZeroA:aRows.filter((r,i)=>pairs[i].hardViolations.length&&r.label==='0').length,hardZeroB:bRows.filter((r,i)=>pairs[i].hardViolations.length&&r.label==='0').length}));
