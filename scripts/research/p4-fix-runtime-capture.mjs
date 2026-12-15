import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = (path) => new URL(path, root);
const queries = JSON.parse(readFileSync(at('docs/research/p2/P2_QUERIES.json'), 'utf8'));
const snapshot = JSON.parse(readFileSync(at('docs/research/p2/kltn-v2/candidate-snapshot.json'), 'utf8'));
const byQuery = Map.groupBy(snapshot, (row) => row.queryId);
const sha = (path) => createHash('sha256').update(readFileSync(at(path))).digest('hex');
const path = at('docs/research/p4/fix/P4_FIX_RUNTIME_CAPTURE.json');
mkdirSync(at('docs/research/p4/fix/'), { recursive: true });
const revision = process.env.P4_SOURCE_REVISION;
if (!revision) throw Error('P4_SOURCE_REVISION required');
const existing = process.env.P4_FIX_RESUME === '1' ? JSON.parse(readFileSync(path, 'utf8')) : null;
if (existing && existing.sourceRevision !== revision) throw Error('Source revision changed during capture');
const data = existing ?? { schemaVersion: 'p4-fix-runtime-capture-v1', startedAt: new Date().toISOString(),
  sourceRevision: revision, querySha256: sha('docs/research/p2/P2_QUERIES.json'),
  candidateSnapshotSha256: sha('docs/research/p2/kltn-v2/candidate-snapshot.json'),
  mockedApis: false, cases: [] };
const save = () => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
if (!existing) save();
const secret = process.env.P4_DEV_PASSWORD;
if (!secret) throw Error('P4_DEV_PASSWORD required');
const csrf = await fetch('http://localhost:8081/api/auth/csrf', { signal: AbortSignal.timeout(10000) });
const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if (csrf.status !== 204 || !xsrf) throw Error(`CSRF ${csrf.status}`);
const login = await fetch('http://localhost:8081/api/auth/login', { method: 'POST',
  headers: { 'content-type': 'application/json', cookie: `XSRF-TOKEN=${xsrf}`, 'x-xsrf-token': decodeURIComponent(xsrf) },
  body: JSON.stringify({ email: 'student1@gmail.com', password: secret }), signal: AbortSignal.timeout(10000) });
const token = login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
const role = (await login.json()).activeRole;
if (login.status !== 200 || role !== 'STUDENT' || !token) throw Error(`Student login ${login.status}/${role}`);
data.auth = { http: login.status, role };

const limit = Number(process.env.P4_LIMIT || queries.length);
for (const query of queries.slice(0, limit)) {
  if (data.cases.some((row) => row.queryId === query.queryId && row.http === 200)) continue;
  const request = { subjectId: query.subjectId, levelId: query.levelId, teachingMode: query.teachingMode,
    budgetMin: null, budgetMax: query.budgetMax,
    preferredSchedules: query.preferredSchedule ? [query.preferredSchedule] : [],
    learningGoal: null, weakTopics: query.weakTopics,
    scheduleConstraintMode: query.scheduleConstraintMode, budgetConstraintMode: query.budgetConstraintMode };
  const started = Date.now();
  let http = null, body = {}, error = null;
  try {
    const response = await fetch('http://localhost:8085/api/ai/matching/tutors', { method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(request), signal: AbortSignal.timeout(60000) });
    http = response.status;
    body = await response.json();
  } catch (exception) { error = exception.name; }
  const allowed = new Map((byQuery.get(query.queryId) ?? []).map((row) => [row.tutorId, row.pseudonymousTutorId]));
  const all = body.results ?? [];
  const row = { queryId: query.queryId, intentFamilyId: query.intentFamilyId, split: query.split,
    http, durationMs: Date.now() - started, error, request,
    totalCandidates: body.totalCandidates ?? null, eligibleCandidates: body.eligibleCandidates ?? null,
    offSnapshotReturned: all.filter((item) => !allowed.has(item.tutorId)).length,
    results: all.filter((item) => allowed.has(item.tutorId)).map((item) => ({
      pseudonymousTutorId: allowed.get(item.tutorId), tutorId: item.tutorId,
      matchPercentage: item.matchPercentage, rating: item.averageRating, reviewCount: item.reviewCount,
      rawScore: item.scoreBreakdown?.rawScore, semantic: item.scoreBreakdown?.semantic,
      criteria: item.scoreBreakdown?.criteria,
      matchingReasons: item.matchingReasons, mismatchReasons: item.mismatchReasons
    })) };
  const old = data.cases.findIndex((item) => item.queryId === query.queryId);
  if (old >= 0) data.cases[old] = row; else data.cases.push(row);
  save();
  console.log(`${query.queryId}: HTTP ${http}, snapshot ${row.results.length}/7, off-snapshot ${row.offSnapshotReturned}`);
  if (http !== 200) { data.stoppedReason = `HTTP ${http ?? 'NETWORK'} at ${query.queryId}`; save(); break; }
  await new Promise((resolve) => setTimeout(resolve, 3000));
}
data.completedAt = new Date().toISOString();
save();
