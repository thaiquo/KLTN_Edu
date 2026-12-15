import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = (p) => new URL(p, root);
const gold = JSON.parse(readFileSync(at('docs/research/p3/P3_GOLD_REFERENCE.json'), 'utf8'));
const baseline = JSON.parse(readFileSync(at('docs/research/p3/P3_EXTRACTION_RESULTS.json'), 'utf8'));
const outputPath = at('docs/research/p3/fix/P3_FIX_RUNTIME_RESULTS.json');
mkdirSync(at('docs/research/p3/fix/'), { recursive: true });
const save = (value) => writeFileSync(outputPath, JSON.stringify(value, null, 2) + '\n');
const sha = (value) => createHash('sha256').update(value, 'utf8').digest('hex');
const queries = [...gold.queries].sort((a, b) => a.split === b.split ? a.queryId.localeCompare(b.queryId) : a.split === 'TUNING' ? -1 : 1);
const freshEvidence = {
  schemaVersion: 'p3-fix-runtime-v1', startedAt: new Date().toISOString(),
  baselineFile: 'docs/research/p3/P3_EXTRACTION_RESULTS.json', baselineSourceSha256: baseline.sourceSha256,
  sourceRevision: process.env.P3_FIX_SOURCE_REVISION ?? 'UNVERIFIED',
  configuredModel: 'gemini-3.5-flash-lite',
  queryCount: gold.queries.length, selectionOrder: 'TUNING then TEST, one pass each', attempts: [],
  unattempted: queries.map((q) => q.queryId), rawCaptureFile: 'backend/ai-service/target/p3-fix-raw.jsonl',
  mockedApis: false
};
const resume = process.env.P3_FIX_RESUME === '1';
const evidence = resume ? JSON.parse(readFileSync(outputPath, 'utf8')) : freshEvidence;
if (resume && evidence.sourceRevision !== process.env.P3_FIX_SOURCE_REVISION) {
  throw Error('Resume source revision differs from the recorded binary');
}
if (!resume) save(evidence);
const password = process.env.P2_DEV_PASSWORD;
if (!password) throw Error('P2_DEV_PASSWORD missing');
const csrf = await fetch('http://localhost:8081/api/auth/csrf', { signal: AbortSignal.timeout(10000) });
const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if (csrf.status !== 204 || !xsrf) throw Error(`CSRF ${csrf.status}`);
const login = await fetch('http://localhost:8081/api/auth/login', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/json', cookie: `XSRF-TOKEN=${xsrf}`, 'x-xsrf-token': decodeURIComponent(xsrf) }, body: JSON.stringify({ email: 'student1@gmail.com', password }) });
const role = (await login.json()).activeRole;
const token = login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
if (login.status !== 200 || role !== 'STUDENT' || !token) throw Error(`Student login ${login.status}/${role}`);
evidence.auth = { status: login.status, role };
const post = async (route, body) => {
  const start = Date.now();
  try {
    const response = await fetch(`http://localhost:8085/api/ai/matching/${route}`, { method: 'POST', signal: AbortSignal.timeout(45000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const text = await response.text();
    let parsed = {}; try { parsed = JSON.parse(text); } catch { /* HTTP evidence remains valid */ }
    return { http: response.status, durationMs: Date.now() - start, body: parsed };
  } catch (error) { return { http: null, durationMs: Date.now() - start, error: error.name }; }
};
for (const query of queries) {
  const previous = evidence.attempts.find((row) => row.queryId === query.queryId);
  if (previous?.analyze.http === 200 && previous.ground?.http === 200) continue;
  let row = previous;
  if (!row || row.analyze.http !== 200) {
    const analyze = await post('analyze', { message: query.text });
    row = { queryId: query.queryId, split: query.split, messageSha256: sha(query.text), analyze: {
      http: analyze.http, durationMs: analyze.durationMs, status: analyze.body.status,
      requirement: analyze.http === 200 ? analyze.body.requirement : undefined,
      error: analyze.http === 200 ? undefined : `HTTP_${analyze.http ?? 'NETWORK'}_${analyze.error ?? ''}`
    } };
  }
  if (row.analyze.http === 200 && row.analyze.requirement) {
    const ground = await post('ground', { requirement: row.analyze.requirement });
    row.ground = { http: ground.http, durationMs: ground.durationMs, status: ground.body.status,
      coreMatchingReady: ground.body.coreMatchingReady, requirement: ground.http === 200 ? ground.body.requirement : undefined,
      clarifications: ground.http === 200 ? ground.body.clarifications : undefined };
  }
  if (previous) evidence.attempts[evidence.attempts.indexOf(previous)] = row;
  else evidence.attempts.push(row);
  evidence.unattempted = evidence.unattempted.filter((id) => id !== query.queryId);
  delete evidence.stoppedReason;
  save(evidence);
  console.log(`${query.queryId}: ${row.analyze.http}/${row.ground?.http ?? '-'} ${row.analyze.durationMs}ms`);
  if (row.analyze.http !== 200 || row.ground?.http !== 200) {
    evidence.stoppedReason = `Stopped after ${query.queryId} HTTP ${row.analyze.http}/${row.ground?.http ?? '-'}; no retry`;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
const normalRequest = { subjectId: 5, levelId: 9, teachingMode: 'ONLINE', budgetMin: null, budgetMax: 260000,
  preferredSchedules: [{ dayOfWeek: 2, startTime: '19:00', endTime: '21:00' }],
  learningGoal: 'Cải thiện hình học không gian', weakTopics: ['hình học không gian'],
  scheduleConstraintMode: 'HARD', budgetConstraintMode: 'HARD' };
if (evidence.attempts.length === queries.length && !evidence.stoppedReason) {
const match = await post('tutors', normalRequest);
const tutor = match.body.results?.find((r) => r.tutorId === 920033);
evidence.negationMatch = { http: match.http, durationMs: match.durationMs, request: normalRequest,
  eligibleCandidates: match.body.eligibleCandidates,
  tutor920033: tutor ? { tutorId: tutor.tutorId, matchPercentage: tutor.matchPercentage,
    semanticUsed: tutor.scoreBreakdown?.semantic?.used, rankBoost: tutor.scoreBreakdown?.semantic?.rankBoost,
    specialty: tutor.scoreBreakdown?.criteria?.find((c) => c.criterion === 'specialty'),
    matchingReasons: tutor.matchingReasons, mismatchReasons: tutor.mismatchReasons } : null };
const empty = await post('tutors', { ...normalRequest, budgetMax: 1,
  preferredSchedules: [{ dayOfWeek: 8, startTime: '00:01', endTime: '00:02' }] });
evidence.emptyMatch = { http: empty.http, durationMs: empty.durationMs, totalCandidates: empty.body.totalCandidates,
  eligibleCandidates: empty.body.eligibleCandidates, resultCount: empty.body.results?.length,
  relaxationSuggestions: empty.body.constraintFiltering?.relaxationSuggestions };
}
evidence.completedAt = new Date().toISOString();
save(evidence);
console.log(JSON.stringify({ analyzeAttempts: evidence.attempts.length, stoppedReason: evidence.stoppedReason,
  negation: evidence.negationMatch?.tutor920033, empty: evidence.emptyMatch }));
