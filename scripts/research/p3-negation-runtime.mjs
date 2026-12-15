import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../../docs/research/p3/P3_EXTRACTION_RESULTS.json', import.meta.url);
const evidence = JSON.parse(readFileSync(file, 'utf8'));
const secret = process.env.P2_DEV_PASSWORD;
if (!secret) throw Error('P2_DEV_PASSWORD required');
const csrf = await fetch('http://localhost:8081/api/auth/csrf', { signal: AbortSignal.timeout(10000) });
const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if (csrf.status !== 204 || !xsrf) throw Error(`CSRF ${csrf.status}`);
const login = await fetch('http://localhost:8081/api/auth/login', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/json', cookie: `XSRF-TOKEN=${xsrf}`, 'x-xsrf-token': decodeURIComponent(xsrf) }, body: JSON.stringify({ email: 'student1@gmail.com', password: secret }) });
const role = (await login.json()).activeRole;
const token = login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
if (login.status !== 200 || role !== 'STUDENT' || !token) throw Error(`Login ${login.status}/${role}`);
const request = {
  subjectId: 5, levelId: 9, teachingMode: 'ONLINE', budgetMin: null, budgetMax: 260000,
  preferredSchedules: [{ dayOfWeek: 2, startTime: '19:00', endTime: '21:00' }],
  learningGoal: 'Cải thiện hình học không gian', weakTopics: ['hình học không gian'],
  scheduleConstraintMode: 'HARD', budgetConstraintMode: 'HARD'
};
const start = Date.now();
const response = await fetch('http://localhost:8085/api/ai/matching/tutors', { method: 'POST', signal: AbortSignal.timeout(45000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(request) });
const body = await response.json();
const tutor = body.results?.find((r) => r.tutorId === 920033);
evidence.negationMatch = { at: new Date().toISOString(), http: response.status, durationMs: Date.now() - start,
  request: { ...request }, totalCandidates: body.totalCandidates, eligibleCandidates: body.eligibleCandidates,
  tutor920033: tutor ? { tutorId: tutor.tutorId, matchPercentage: tutor.matchPercentage,
    semanticUsed: tutor.scoreBreakdown?.semantic?.used, rankBoost: tutor.scoreBreakdown?.semantic?.rankBoost,
    matchingReasons: tutor.matchingReasons, mismatchReasons: tutor.mismatchReasons } : null };
writeFileSync(file, JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify({ http: response.status, durationMs: evidence.negationMatch.durationMs, tutor: evidence.negationMatch.tutor920033 }));
