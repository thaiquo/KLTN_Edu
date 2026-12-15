import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const path = (p) => new URL(p, root);
const read = (p) => readFileSync(path(p), 'utf8');
const json = (p) => JSON.parse(read(p));
const out = 'docs/research/p3/';
mkdirSync(path(out), { recursive: true });
const save = (name, value) => writeFileSync(path(out + name), JSON.stringify(value, null, 2) + '\n');
const queries = json('docs/research/p2/P2_QUERIES.json');
const sha = (value) => createHash('sha256').update(value).digest('hex');
const sourceSha256 = sha(read('docs/research/p2/P2_QUERIES.json'));
const promptSha256 = sha(read('backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiService.java'));

function goldFromText(query) {
  const text = query.text;
  const head = text.match(/(Toán|Ngữ văn|Tiếng Anh|Vật lý|Hóa học|TOEIC|Java|Python|Spring Boot|Cơ sở dữ liệu)(.+?) để học (.+?)\. Tôi /u);
  if (!head) throw Error(`Unknown query format: ${query.queryId}`);
  const subjectName = head[1];
  const levelText = head[2].trim();
  const topic = head[3];
  const schedule = text.match(/thứ (\d) (\d\d:\d\d)-(\d\d:\d\d)/u);
  const max = text.match(/ngân sách không quá (\d+) đồng/u);
  const target = text.match(/mong muốn khoảng (\d+) đồng/u);
  if (!schedule || Boolean(max) === Boolean(target)) throw Error(`Unknown constraint format: ${query.queryId}`);
  if (!subjectName || !levelText) throw Error(`Unknown subject/level: ${query.queryId}`);
  return {
    queryId: query.queryId, intentFamilyId: query.intentFamilyId, split: query.split,
    text, status: 'RULE_DRAFT_NOT_HUMAN_ADJUDICATED',
    source: 'P2 query text only; no Gemini output or P2 metadata used to derive labels',
    subjectHint: subjectName, levelHint: levelText, teachingMode: null,
    preferredSchedules: [{ dayOfWeek: Number(schedule[1]), startTime: schedule[2], endTime: schedule[3] }],
    budget: { min: null, max: max ? Number(max[1]) : null, target: target ? Number(target[1]) : null },
    weakTopics: [topic], locationHint: null,
    scheduleConstraintMode: /Tôi chỉ học được/u.test(text) ? 'HARD' : 'SOFT',
    budgetConstraintMode: max ? 'HARD' : 'SOFT',
    notes: ['Teaching mode ONLINE exists in P2 metadata but not in query text; absent is the extraction gold.']
  };
}
const gold = queries.map(goldFromText);
if (queries.length !== 100 || new Set(gold.map((g) => g.queryId)).size !== 100) throw Error('Query count/IDs changed');
save('P3_GOLD_REFERENCE.json', { schemaVersion: 'p3-gold-v1', sourceFile: 'docs/research/p2/P2_QUERIES.json', sourceSha256, labelStatus: 'RULE_DRAFT_NOT_HUMAN_ADJUDICATED', rules: ['Text between subject phrase and “để học” supplies subject/level.', 'Text after “để học” up to first period supplies topic.', '“chỉ học được” is HARD schedule; “ưu tiên học” is SOFT.', '“ngân sách không quá” is max-only HARD; “mong muốn khoảng” is target-only SOFT.', 'Unstated teaching mode and location are null.'], queries: gold });

const targetIds = new Set(['P2-Q01-2', 'P2-Q05-2', 'P2-Q10-2', 'P2-Q15-2', 'P2-Q20-2']);
const resume = process.argv.includes('--targets') || process.argv.includes('--remaining');
const selection = gold.filter((g) => process.argv.includes('--remaining') ? true : process.argv.includes('--targets') ? targetIds.has(g.queryId) : g.queryId.endsWith('-1'));
// One query per intent family, then a separate opt-in target-only budget batch.
const initialEvidence = {
  schemaVersion: 'p3-extraction-v1', at: new Date().toISOString(), sourceSha256, promptSourceSha256: promptSha256,
  modelConfigured: 'gemini-3.5-flash-lite', endpoint: 'http://localhost:8085/api/ai/matching',
  selection: selection.map((g) => g.queryId), attempts: [], unattempted: gold.map((g) => g.queryId),
  note: 'Analyze API includes Java normalization. Raw Gemini extraction is not separately observable through this API.'
};
const evidence = resume
  ? json(out + 'P3_EXTRACTION_RESULTS.json')
  : initialEvidence;
if (!resume && !process.argv.includes('--gold-only')) save('P3_EXTRACTION_RESULTS.json', evidence);

if (process.argv.includes('--gold-only')) { console.log(`Gold draft: ${gold.length} queries; no API calls`); process.exit(0); }
const secret = process.env.P2_DEV_PASSWORD;
if (!secret) throw Error('P2_DEV_PASSWORD missing; gold created, runtime blocked');
const timeout = (ms) => AbortSignal.timeout(ms);
const csrf = await fetch('http://localhost:8081/api/auth/csrf', { signal: timeout(10000) });
const xsrf = csrf.headers.get('set-cookie')?.match(/XSRF-TOKEN=([^;]+)/)?.[1];
if (csrf.status !== 204 || !xsrf) throw Error(`CSRF setup ${csrf.status}`);
const login = await fetch('http://localhost:8081/api/auth/login', { method: 'POST', signal: timeout(10000), headers: { 'content-type': 'application/json', cookie: `XSRF-TOKEN=${xsrf}`, 'x-xsrf-token': decodeURIComponent(xsrf) }, body: JSON.stringify({ email: 'student1@gmail.com', password: secret }) });
const role = (await login.json()).activeRole;
const token = login.headers.get('set-cookie')?.match(/access_token=([^;]+)/)?.[1];
if (login.status !== 200 || role !== 'STUDENT' || !token) throw Error(`Student login ${login.status}/${role}`);
evidence.auth = { http: login.status, role };
const post = async (route, body) => {
  const start = Date.now();
  try {
    const response = await fetch(`http://localhost:8085/api/ai/matching/${route}`, { method: 'POST', signal: timeout(45000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const responseText = await response.text();
    let parsed; try { parsed = JSON.parse(responseText); } catch { parsed = {}; }
    return { http: response.status, durationMs: Date.now() - start, body: parsed };
  } catch (error) { return { http: null, durationMs: Date.now() - start, error: error.name }; }
};
for (const g of selection) {
  if (evidence.attempts.some((row) => row.queryId === g.queryId)) continue;
  if (!evidence.selection.includes(g.queryId)) evidence.selection.push(g.queryId);
  const analyze = await post('analyze', { message: g.text });
  const row = { queryId: g.queryId, analyze: { http: analyze.http, durationMs: analyze.durationMs, status: analyze.body?.status, requirement: analyze.http === 200 ? analyze.body?.requirement : undefined, error: analyze.http === 200 ? undefined : `HTTP_${analyze.http ?? 'NETWORK'}_${analyze.error ?? ''}` } };
  if (analyze.http === 200 && analyze.body?.requirement) {
    const ground = await post('ground', { requirement: analyze.body.requirement });
    row.ground = { http: ground.http, durationMs: ground.durationMs, status: ground.body?.status, coreMatchingReady: ground.body?.coreMatchingReady, requirement: ground.http === 200 ? ground.body?.requirement : undefined, clarifications: ground.http === 200 ? ground.body?.clarifications : undefined, error: ground.http === 200 ? undefined : `HTTP_${ground.http ?? 'NETWORK'}_${ground.error ?? ''}` };
  }
  evidence.attempts.push(row);
  evidence.unattempted = evidence.unattempted.filter((id) => id !== g.queryId);
  save('P3_EXTRACTION_RESULTS.json', evidence);
  console.log(`${g.queryId}: Analyze ${analyze.http} ${analyze.durationMs}ms, Ground ${row.ground?.http ?? '-'}`);
  if (analyze.http === 429 || analyze.http === 503 || analyze.http === null) { evidence.stoppedReason = `Analyze ${analyze.http ?? analyze.error}; stopped without retry`; break; }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
save('P3_EXTRACTION_RESULTS.json', evidence);
