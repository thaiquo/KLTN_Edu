import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const at = (path) => new URL(path, root);
const queries = JSON.parse(readFileSync(at('docs/research/p2/P2_QUERIES.json'), 'utf8'));
const snapshot = JSON.parse(readFileSync(at('docs/research/p2/kltn-v2/candidate-snapshot.json'), 'utf8'));
const byFamily = Map.groupBy(queries, (query) => query.intentFamilyId);
const path = at('docs/research/p4/P4_SEMANTIC_CAPTURE.json');
const existing = process.env.P4_RESUME === '1' ? JSON.parse(readFileSync(path, 'utf8')) : null;
const sourceRevision = process.env.P4_SOURCE_REVISION;
if (!sourceRevision) throw Error('P4_SOURCE_REVISION required');
if (existing && existing.sourceRevision !== sourceRevision) throw Error('Source revision changed');
const data = existing ?? { schemaVersion: 'p4-semantic-capture-v1', sourceRevision,
  startedAt: new Date().toISOString(), mockedApis: false, families: [] };
const save = () => writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
if (!existing) save();
const email = process.env.P4_STAFF_EMAIL, password = process.env.P4_DEV_PASSWORD;
if (!email || !password) throw Error('Development Staff credentials required');
const csrf = await fetch('http://localhost:8081/api/auth/csrf', { signal: AbortSignal.timeout(10000) });
const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if (csrf.status !== 204 || !xsrf) throw Error(`CSRF ${csrf.status}`);
const login = await fetch('http://localhost:8081/api/auth/login', { method: 'POST',
  headers: { 'content-type': 'application/json', cookie: `XSRF-TOKEN=${xsrf}`, 'x-xsrf-token': decodeURIComponent(xsrf) },
  body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(10000) });
const token = login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
const role = (await login.json()).activeRole;
if (login.status !== 200 || role !== 'STAFF' || !token) throw Error(`Staff login ${login.status}/${role}`);
data.auth = { http: login.status, role };
const limit = Number(process.env.P4_LIMIT || byFamily.size);
for (const [family, members] of [...byFamily.entries()].slice(0, limit)) {
  if (data.families.some((row) => row.intentFamilyId === family && row.http === 200)) continue;
  const query = members[0];
  const candidates = snapshot.filter((row) => row.queryId === query.queryId);
  const capability = candidates.flatMap((row) => row.publicEvidence.subjectCapabilities)
    .find((item) => item.subjectId === query.subjectId && item.levels.some((level) => level.id === query.levelId));
  if (!capability) throw Error(`No snapshot catalog evidence for ${family}`);
  const request = { subjectId: query.subjectId, subjectName: capability.subjectName,
    levelId: query.levelId, levelName: capability.levels.find((level) => level.id === query.levelId).name,
    teachingMode: query.teachingMode, learningGoal: null, weakTopics: query.weakTopics,
    tutorPreferences: [], topK: 20 };
  const started = Date.now();
  let http = null, body = {}, error = null;
  try {
    const response = await fetch('http://localhost:8085/api/ai/semantic/search', { method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(request), signal: AbortSignal.timeout(60000) });
    http = response.status; body = await response.json();
  } catch (exception) { error = exception.name; }
  const allowed = new Map(candidates.map((row) => [row.tutorId, row.pseudonymousTutorId]));
  const manualUrl = new URL('http://localhost:8081/api/tutors/search-v2');
  for (const [name, value] of Object.entries({ subjectId: query.subjectId, levelId: query.levelId,
    teachingMode: query.teachingMode, page: 0, size: 50, sort: 'fullName,asc' })) manualUrl.searchParams.set(name, value);
  const manualResponse = await fetch(manualUrl, { signal: AbortSignal.timeout(10000) });
  const manual = manualResponse.status === 200 ? await manualResponse.json() : {};
  const row = { intentFamilyId: family, representativeQueryId: query.queryId, memberQueryIds: members.map((item) => item.queryId),
    http, durationMs: Date.now() - started, error, request, status: body.status,
    queryHash: body.queryHash, qdrantHitCount: body.qdrantHitCount,
    manualHttp: manualResponse.status, manualOrder: (manual.content ?? [])
      .filter((item) => allowed.has(item.tutorId ?? item.tutorProfileId))
      .map((item) => allowed.get(item.tutorId ?? item.tutorProfileId)),
    candidates: (body.candidates ?? []).filter((item) => allowed.has(item.tutorId)).map((item) => ({
      pseudonymousTutorId: allowed.get(item.tutorId), tutorId: item.tutorId,
      semanticSimilarity: item.semanticSimilarity
    })) };
  const old = data.families.findIndex((item) => item.intentFamilyId === family);
  if (old >= 0) data.families[old] = row; else data.families.push(row);
  save();
  console.log(`${family}: HTTP ${http}, status ${row.status}, snapshot hits ${row.candidates.length}`);
  if (http !== 200 || manualResponse.status !== 200) {
    data.stoppedReason = `HTTP semantic/manual ${http ?? 'NETWORK'}/${manualResponse.status} at ${family}`;
    save(); break;
  }
  await new Promise((resolve) => setTimeout(resolve, 3000));
}
data.completedAt = new Date().toISOString();
save();
