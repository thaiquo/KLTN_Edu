import { writeFileSync } from 'node:fs';
if(!process.env.P2_DEV_PASSWORD) throw Error('Set P2_DEV_PASSWORD for the local development Student fixture');
const authBase='http://localhost:8081';
const csrf=await fetch(`${authBase}/api/auth/csrf`);
const xsrf=csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if(csrf.status!==204||!xsrf) throw Error(`CSRF ${csrf.status}`);
const login=await fetch(`${authBase}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json',cookie:`XSRF-TOKEN=${xsrf}`,'x-xsrf-token':decodeURIComponent(xsrf)},body:JSON.stringify({email:'student1@gmail.com',password:process.env.P2_DEV_PASSWORD})});
const user=await login.json();
const token=login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
if(login.status!==200||user.activeRole!=='STUDENT'||!token) throw Error(`Student login ${login.status}/${user.activeRole}`);
const headers={'authorization':`Bearer ${token}`,'content-type':'application/json'};
const post=async(path,body)=>{const at=Date.now();const r=await fetch(`http://localhost:8085/api/ai/matching/${path}`,{method:'POST',headers,body:JSON.stringify(body)});return {http:r.status,durationMs:Date.now()-at,body:await r.json()}};
const evidence={at:new Date().toISOString(),auth:{http:login.status,role:user.activeRole},searchV2:null,analyze:null,ground:null,matches:[]};
const search=await fetch('http://localhost:8081/api/tutors/search-v2?subjectId=5&levelId=9&teachingMode=ONLINE&page=0&size=50');
const searchBody=await search.json();
evidence.searchV2={http:search.status,total:searchBody.totalElements,p2Ids:searchBody.content.filter(t=>t.tutorId>=920032&&t.tutorId<=920061).map(t=>t.tutorId)};
const message='Tìm gia sư Toán lớp 12 học online, cần cải thiện hình học không gian, chỉ học được thứ 2 từ 19:00 đến 21:00, ngân sách tối đa 260000 đồng mỗi buổi.';
const analysis=await post('analyze',{message});
evidence.analyze={http:analysis.http,durationMs:analysis.durationMs,status:analysis.body.status,subjectHint:analysis.body.requirement?.subjectHint,levelHint:analysis.body.requirement?.levelHint,budget:analysis.body.requirement?.budget,schedule:analysis.body.requirement?.preferredSchedules};
const ground=await post('ground',{requirement:analysis.body.requirement});
evidence.ground={http:ground.http,durationMs:ground.durationMs,status:ground.body.status,ready:ground.body.coreMatchingReady,subjectId:ground.body.requirement?.subject?.id,levelId:ground.body.requirement?.level?.id,budget:ground.body.requirement?.budget};
const cases=[
 ['HARD_BOTH', 'HARD','HARD',260000,[{dayOfWeek:2,startTime:'19:00',endTime:'21:00'}]],
 ['SOFT_BOTH', 'SOFT','SOFT',260000,[{dayOfWeek:2,startTime:'19:00',endTime:'21:00'}]],
 ['HARD_BUDGET_ONLY','SOFT','HARD',260000,[{dayOfWeek:2,startTime:'19:00',endTime:'21:00'}]],
 ['EMPTY_HARD','HARD','HARD',1,[{dayOfWeek:8,startTime:'00:01',endTime:'00:02'}]]
];
for(const [name,scheduleMode,budgetMode,budgetMax,preferredSchedules] of cases){
 const request={subjectId:5,levelId:9,teachingMode:'ONLINE',budgetMin:null,budgetMax,preferredSchedules,learningGoal:'Cải thiện hình học không gian',weakTopics:['hình học không gian'],scheduleConstraintMode:scheduleMode,budgetConstraintMode:budgetMode};
 const response=await post('tutors',request);
 evidence.matches.push({name,http:response.http,durationMs:response.durationMs,request:{subjectId:5,levelId:9,budgetMin:null,budgetMax,preferredSchedules,scheduleMode,budgetMode},total:response.body.totalCandidates,eligible:response.body.eligibleCandidates,excluded:response.body.constraintFiltering,relaxedCriteria:response.body.relaxedCriteria,ranked:response.body.results?.map(r=>({tutorId:r.tutorId,matchPercentage:r.matchPercentage,semanticUsed:r.scoreBreakdown?.semantic?.used,rankBoost:r.scoreBreakdown?.semantic?.rankBoost,reasons:r.matchingReasons}))});
}
writeFileSync('.runtime/p2-kltn-backup/runtime-match-evidence.json',JSON.stringify(evidence,null,2));
console.log(JSON.stringify({search:evidence.searchV2,analyze:evidence.analyze,ground:evidence.ground,matches:evidence.matches.map(m=>({name:m.name,http:m.http,total:m.total,eligible:m.eligible,p2Ranked:m.ranked?.filter(r=>r.tutorId>920030).map(r=>r.tutorId),semanticUsed:m.ranked?.some(r=>r.semanticUsed),relaxed:m.relaxedCriteria}))}));
if(evidence.analyze.http!==200||evidence.ground.http!==200||evidence.matches.some(m=>m.http!==200)) process.exitCode=1;

