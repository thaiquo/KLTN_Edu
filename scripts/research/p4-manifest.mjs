import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const at = (path) => new URL(path, root);
const shaBytes = (value) => createHash('sha256').update(value).digest('hex');
const shaFile = (path) => shaBytes(readFileSync(at(path)));
const json = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const manifest = json('docs/research/p2/kltn-v2/manifest.json');
const historical = json('docs/research/p2/kltn-v2/qdrant-inventory.json');
const expected = shaBytes(historical.points.map((point) => `${point.id}|${point.documentHash ?? ''}`).sort().join('\n'));
const live = [];
let offset;
do {
  const body = { limit: 256, with_payload: true, with_vector: false };
  if (offset !== undefined) body.offset = offset;
  const response = await fetch('http://localhost:6333/collections/tutor_capabilities_v1/points/scroll', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000) });
  if (response.status !== 200) throw Error(`Qdrant scroll HTTP ${response.status}`);
  const page = (await response.json()).result;
  live.push(...page.points);
  offset = page.next_page_offset;
} while (offset !== undefined && offset !== null);
const current = shaBytes(live.map((point) => `${point.id}|${point.payload?.documentHash ?? ''}`).sort().join('\n'));
const qdrant = await fetch('http://localhost:6333/collections/tutor_capabilities_v1', { signal: AbortSignal.timeout(10000) });
const collection = (await qdrant.json()).result;
const account = await fetch('http://localhost:8081/api/tutors/search-v2?page=0&size=1', { signal: AbortSignal.timeout(10000) });
const tutorCount = (await account.json()).totalElements;
const sourceFiles = [
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/NaturalLanguageRequirementAnalyzer.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/CatalogGroundingService.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiService.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/HybridMatchingProperties.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/StudentSemanticSearchService.java'
];
const files = [
  'docs/research/p2/P2_QUERIES.json',
  'docs/research/p2/kltn-v2/manifest.json',
  'docs/research/p2/kltn-v2/candidate-snapshot.json',
  'docs/research/p2/kltn-v2/qdrant-inventory.json',
  'docs/research/p2/kltn-v2/annotation-a-reviewed.csv',
  'docs/research/p2/kltn-v2/annotation-b-reviewed.csv',
  'docs/research/p2/kltn-v2/adjudication.csv',
  'docs/research/p4/P4_RUNTIME_CAPTURE.json',
  'docs/research/p4/P4_SEMANTIC_CAPTURE.json'
];
const git = (...args) => execFileSync('git', args, { cwd: new URL('../../', import.meta.url), encoding: 'utf8' }).trim();
const output = {
  schemaVersion: 'p4-reproducibility-v1', createdAt: new Date().toISOString(),
  status: expected === current && live.length === manifest.qdrantPoints
    && shaFile('docs/research/p2/P2_QUERIES.json') === manifest.queryFileSha256
    && shaFile('docs/research/p2/kltn-v2/candidate-snapshot.json') === manifest.files['candidate-snapshot.json']
    ? 'DATA_SNAPSHOT_VERIFIED' : 'DATA_SNAPSHOT_MISMATCH',
  branch: git('branch','--show-current'), head: git('rev-parse','HEAD'),
  dirtyWorktree: Boolean(git('status','--porcelain')),
  aiJarSha256: shaFile('backend/ai-service/target/ai-service-0.0.1-SNAPSHOT.jar'),
  sourceFilesSha256: Object.fromEntries(sourceFiles.map((path) => [path, shaFile(path)])),
  dataFilesSha256: Object.fromEntries(files.map((path) => [path, shaFile(path)])),
  qdrant: { collection: 'tutor_capabilities_v1', livePointCount: live.length,
    expectedPointCount: manifest.qdrantPoints, historicalPointDocumentHashDigest: expected,
    livePointDocumentHashDigest: current, unchanged: expected === current,
    vectorConfig: collection.config?.params?.vectors ?? null },
  accountSearchV2TutorCount: tutorCount,
  model: { generation: 'gemini-3.5-flash-lite', embedding: 'gemini-embedding-2',
    promptSha256: '2a63b11ec7dd6b831e2f1cc95234589a2ef0f20ab9ee82ca0c57ca80a4257737' },
  scoring: { subject: 22, schedule: 20, budget: 18, location: 14, experience: 16,
    rating: 12, specialty: 34, maxSemanticRankBoost: 3.0,
    semanticSpecialtyApplied: false },
  labelGate: 'LABEL_GATE_BLOCKED: 33 disagreements without human adjudication; AI-assisted reviewed provenance',
  historicalP4P5ArtifactsOverwritten: false
};
writeFileSync(at('docs/research/p4/P4_REPRODUCIBILITY_MANIFEST.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ status: output.status, qdrant: output.qdrant.unchanged,
  points: live.length, tutors: tutorCount, jar: output.aiJarSha256 }));
