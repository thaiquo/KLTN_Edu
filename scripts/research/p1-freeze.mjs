import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataset, rankingQueries, analysisQueries } from '../../docs/research/archive/ai-service-scripts/p4/dataset-v1.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const output = join(root, 'docs/research/p1');
const p4 = 'docs/research/archive/ai-service-scripts/p4';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const canonicalHash = value => sha(JSON.stringify(value));
const readJson = async path => JSON.parse(await readFile(join(root, path), 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const toPosix = path => path.replaceAll('\\', '/');

const sourcePaths = [
  'backend/ai-service/src/main/resources/application.properties',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/NaturalLanguageRequirementAnalyzer.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/CatalogGroundingService.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/service/ChatTutorMatchingAdapter.java',
  'backend/ai-service/src/main/java/iuh/fit/ai_service/dto/TutorMatchingDtos.java',
  'frontend-web/src/components/matching/AiTutorMatchingModal.jsx',
  'frontend-web/src/components/matching/aiTutorMatchingPayload.js',
  'frontend-web/e2e/p0-ai-matching.spec.js',
  'frontend-web/playwright.p0.config.js',
  'docs/research/archive/ai-service-scripts/p4/dataset-v1.mjs',
  'docs/research/archive/ai-service-scripts/p4/p4-evaluation.mjs',
  'docs/research/archive/ai-service-scripts/p4/p4-evaluator.mjs',
  'docs/research/archive/ai-service-scripts/p4/p4-metrics.mjs',
  'scripts/research/p1-freeze.mjs'
];

async function fileRecord(path) {
  const bytes = await readFile(join(root, path));
  return { path, bytes: bytes.length, sha256: sha(bytes) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function parseCsv(content) {
  const records = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    if (char === '"' && quoted && content[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && content[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) records.push(row);
      row = [];
    } else field += char;
  }
  if (field || row.length) { row.push(field); records.push(row); }
  const [header, ...data] = records;
  return data.map(values => Object.fromEntries(header.map((name, index) => [name.replace(/^\uFEFF/, ''), values[index] ?? ''])));
}

async function inventoryQdrant() {
  const base = 'http://localhost:6333';
  const collection = 'tutor_capabilities_v1';
  const serverResponse = await fetch(base);
  assert(serverResponse.ok, `Qdrant root HTTP ${serverResponse.status}`);
  const server = await serverResponse.json();
  const infoResponse = await fetch(`${base}/collections/${collection}`);
  assert(infoResponse.ok, `Qdrant collection HTTP ${infoResponse.status}`);
  const info = (await infoResponse.json()).result;
  const points = [];
  let offset;
  do {
    const body = { limit: 100, with_payload: true, with_vector: false };
    if (offset !== undefined) body.offset = offset;
    const response = await fetch(`${base}/collections/${collection}/points/scroll`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    });
    assert(response.ok, `Qdrant scroll HTTP ${response.status}`);
    const page = (await response.json()).result;
    points.push(...page.points);
    offset = page.next_page_offset;
  } while (offset !== undefined && offset !== null);
  const rows = points.map(point => ({
    id: String(point.id),
    documentHash: point.payload?.documentHash ?? null,
    indexedAt: point.payload?.indexedAt ?? null,
    tutorId: point.payload?.tutorId ?? null,
    capabilityId: point.payload?.capabilityId ?? null,
    subjectId: point.payload?.subjectId ?? null,
    levelId: point.payload?.levelId ?? null,
    embeddingModel: point.payload?.embeddingModel ?? null,
    embeddingDimensions: point.payload?.embeddingDimensions ?? null,
    semanticDocumentVersion: point.payload?.semanticDocumentVersion ?? null
  })).sort((a, b) => a.id.localeCompare(b.id));
  const snapshotHash = sha(rows.map(point => `${point.id}|${point.documentHash ?? ''}`).sort().join('\n'));
  assert(rows.length === info.points_count, 'Qdrant scroll/count mismatch');
  return {
    schemaVersion: 'p1-qdrant-inventory-v1',
    capturedAt: new Date().toISOString(),
    serverVersion: server.version,
    serverCommit: server.commit,
    collection,
    status: info.status,
    pointCount: rows.length,
    vector: { size: info.config.params.vectors.size, distance: info.config.params.vectors.distance },
    embeddingModels: [...new Set(rows.map(row => row.embeddingModel))].sort(),
    indexedAtRange: {
      first: rows.map(row => row.indexedAt).filter(Boolean).sort()[0] ?? null,
      last: rows.map(row => row.indexedAt).filter(Boolean).sort().at(-1) ?? null
    },
    canonicalPointDocumentHashSha256: snapshotHash,
    historicalPerPointComparison: 'UNAVAILABLE_HISTORICAL_POINT_LIST',
    points: rows
  };
}

async function capture() {
  const manifestP5 = await readJson(`${p4}/reproducibility-manifest-p5-v2.json`);
  const packageP5 = await readJson(`${p4}/annotation-package-v2.json`);
  const run1 = await readJson('p5-run-1.json');
  const run2 = await readJson('p5-run-2.json');
  const labelRows = parseCsv(await readFile(join(root, p4, 'annotation-labels-llm-judge-v2.csv'), 'utf8'));
  const labelDistribution = Object.fromEntries(['0', '1', '2'].map(value => [value,
    labelRows.filter(row => row.label === value).length]));
  const p4Files = (await readdir(join(root, p4))).filter(name => /\.(mjs|json|csv)$/.test(name))
    .map(name => `${p4}/${name}`);
  const artifactPaths = ['p5-run-1.json', 'p5-run-2.json', ...p4Files].sort();
  const artifacts = await Promise.all(artifactPaths.map(fileRecord));
  const sources = await Promise.all(sourcePaths.map(fileRecord));
  const qdrant = await inventoryQdrant();
  const qdrantFile = join(output, 'qdrant-current-inventory.json');
  const qdrantBytes = Buffer.from(JSON.stringify(qdrant, null, 2) + '\n');
  const artifactByPath = Object.fromEntries(artifacts.map(item => [item.path, item]));
  const declaredHashes = {
    annotationPackage: { declared: manifestP5.annotation.packageSha256, actualFileSha256: artifactByPath[`${p4}/annotation-package-v2.json`].sha256 },
    annotatorA: { declared: manifestP5.annotation.annotatorASha256, actualFileSha256: artifactByPath[`${p4}/annotation-labels-a-v2.csv`].sha256 },
    annotatorB: { declared: manifestP5.annotation.annotatorBSha256, actualFileSha256: artifactByPath[`${p4}/annotation-labels-b-v2.csv`].sha256 },
    adjudication: { declared: manifestP5.annotation.adjudicationSha256, actualFileSha256: artifactByPath[`${p4}/annotation-labels-adjudicated-v2.csv`].sha256 }
  };
  for (const value of Object.values(declaredHashes)) value.matchesFile = value.declared === value.actualFileSha256;
  const status = git('status', '--short', '--untracked-files=all').split(/\r?\n/).filter(Boolean)
    .filter(line => !line.includes('docs/research/p1/'));
  const baseline = {
    schemaVersion: 'p1-baseline-manifest-v1',
    frozenAt: new Date().toISOString(),
    git: {
      branch: git('branch', '--show-current'),
      head: git('rev-parse', 'HEAD'),
      featureQuocthaiLocal: git('rev-parse', 'feature/quocthai'),
      featureQuocthaiOrigin: git('rev-parse', 'origin/feature/quocthai'),
      worktreeStatusExcludingP1Outputs: status,
      note: 'HEAD is not the complete worktree version; source SHA-256 values below identify local content.'
    },
    historical: {
      datasetVersion: run1.manifest.datasetVersion,
      snapshotVersion: packageP5.snapshotVersion,
      datasetHash: canonicalHash(dataset),
      candidateSnapshotHash: canonicalHash(run1.annotationPool),
      rankingDigestRun1: run1.rankingDigest,
      rankingDigestRun2: run2.rankingDigest,
      qdrantHashP5: manifestP5.qdrant.hash,
      qdrantPointCountP5: manifestP5.qdrant.pointCount,
      counts: {
        allQueries: dataset.length, rankingQueries: rankingQueries.length, analysisOnly: analysisQueries.length,
        packageQueries: packageP5.queries.length, pseudonymousTutors: packageP5.tutors.length,
        queryTutorPairs: packageP5.pairs.length,
        hardViolationPairs: packageP5.pairs.filter(pair => pair.hardViolations?.length).length,
        automatedLabelRows: labelRows.length,
        automatedLabelDistribution: labelDistribution,
        rankingCasesRun1: run1.cases.length, rankingCasesRun2: run2.cases.length
      },
      declaredFileSha256Comparison: declaredHashes,
      artifacts
    },
    current: {
      qdrantInventoryPath: toPosix(relative(root, qdrantFile)),
      qdrantInventorySha256: sha(qdrantBytes),
      qdrantCanonicalPointDocumentHashSha256: qdrant.canonicalPointDocumentHashSha256
    },
    sourceContent: sources
  };
  assert(baseline.historical.datasetHash === manifestP5.datasetHash, 'P5 dataset hash mismatch');
  assert(baseline.historical.candidateSnapshotHash === manifestP5.candidateSnapshotHash, 'P5 candidate hash mismatch');
  assert(run1.rankingDigest === run2.rankingDigest, 'P5 ranking digests differ');
  assert(labelRows.length === packageP5.pairs.length, 'P5 label/pair count mismatch');
  assert(new Set(labelRows.map(row => `${row.queryId}|${row.pseudonymousTutorId}`)).size === labelRows.length,
    'Duplicate P5 automated label pair');
  assert(labelRows.every(row => row.annotatorId === 'LLM_JUDGE_CHATGPT'), 'P5 label provenance mismatch');
  assert(packageP5.pairs.every(pair => labelRows.some(row => row.queryId === pair.queryId
    && row.pseudonymousTutorId === pair.pseudonymousTutorId)), 'P5 label pair coverage mismatch');
  await mkdir(output, { recursive: true });
  await writeFile(qdrantFile, qdrantBytes, { flag: 'wx' });
  await writeFile(join(output, 'baseline-manifest.json'), JSON.stringify(baseline, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ status: 'CAPTURED', artifactCount: artifacts.length, sourceCount: sources.length,
    qdrantHash: qdrant.canonicalPointDocumentHashSha256, declaredHashMatches: Object.fromEntries(
      Object.entries(declaredHashes).map(([key, value]) => [key, value.matchesFile])) }));
}

async function verify() {
  const baseline = await readJson('docs/research/p1/baseline-manifest.json');
  const inventory = await readJson('docs/research/p1/qdrant-current-inventory.json');
  assert(baseline.schemaVersion === 'p1-baseline-manifest-v1', 'Invalid baseline schema version');
  assert(inventory.schemaVersion === 'p1-qdrant-inventory-v1', 'Invalid Qdrant inventory schema version');
  assert(git('branch', '--show-current') === baseline.git.branch, 'Frozen branch differs');
  assert(git('rev-parse', 'HEAD') === baseline.git.head, 'Frozen HEAD differs');
  for (const record of [...baseline.historical.artifacts, ...baseline.sourceContent,
    { path: baseline.current.qdrantInventoryPath, sha256: baseline.current.qdrantInventorySha256 }]) {
    assert(sha(await readFile(join(root, record.path))) === record.sha256, `SHA-256 mismatch: ${record.path}`);
  }
  assert(inventory.points.length === inventory.pointCount, 'Inventory point count mismatch');
  assert(sha(inventory.points.map(point => `${point.id}|${point.documentHash ?? ''}`).sort().join('\n'))
    === inventory.canonicalPointDocumentHashSha256, 'Inventory canonical hash mismatch');
  assert(inventory.canonicalPointDocumentHashSha256 === baseline.current.qdrantCanonicalPointDocumentHashSha256,
    'Baseline/current Qdrant hash mismatch');
  assert(canonicalHash(dataset) === baseline.historical.datasetHash, 'Dataset hash mismatch');
  const run = await readJson('p5-run-1.json');
  assert(canonicalHash(run.annotationPool) === baseline.historical.candidateSnapshotHash, 'Candidate hash mismatch');
  const packageP5 = await readJson(`${p4}/annotation-package-v2.json`);
  const queryIds = new Set(packageP5.queries.map(query => query.queryId));
  const tutorIds = new Set(packageP5.tutors.map(tutor => tutor.pseudonymousTutorId));
  const pairIds = packageP5.pairs.map(pair => `${pair.queryId}|${pair.pseudonymousTutorId}`);
  assert(queryIds.size === baseline.historical.counts.packageQueries, 'P5 query IDs/count mismatch');
  assert(tutorIds.size === baseline.historical.counts.pseudonymousTutors, 'P5 tutor IDs/count mismatch');
  assert(pairIds.length === baseline.historical.counts.queryTutorPairs && new Set(pairIds).size === pairIds.length,
    'P5 pair IDs/count mismatch');
  assert(packageP5.pairs.every(pair => queryIds.has(pair.queryId) && tutorIds.has(pair.pseudonymousTutorId)),
    'P5 pair references unknown query/tutor');
  assert(packageP5.candidateSnapshotHash === baseline.historical.candidateSnapshotHash,
    'P5 package candidate hash mismatch');
  const labels = parseCsv(await readFile(join(root, p4, 'annotation-labels-llm-judge-v2.csv'), 'utf8'));
  const labelCounts = Object.fromEntries(['0', '1', '2'].map(value => [value,
    labels.filter(row => row.label === value).length]));
  assert(labels.length === baseline.historical.counts.automatedLabelRows, 'Automated label count mismatch');
  assert(JSON.stringify(labelCounts) === JSON.stringify(baseline.historical.counts.automatedLabelDistribution),
    'Automated label distribution mismatch');
  assert(labels.every(row => pairIds.includes(`${row.queryId}|${row.pseudonymousTutorId}`)),
    'Automated labels refer to unknown P5 pair');
  console.log(JSON.stringify({ status: 'VERIFIED', artifacts: baseline.historical.artifacts.length,
    sourceFiles: baseline.sourceContent.length, points: inventory.points.length }));
}

if (process.argv[2] === '--capture') await capture();
else if (process.argv[2] === '--verify') await verify();
else if (process.argv[2] === '--inspect-labels') {
  const labels = parseCsv(await readFile(join(root, p4, 'annotation-labels-llm-judge-v2.csv'), 'utf8'));
  console.log(JSON.stringify({ rows: labels.length, counts: Object.fromEntries(['0', '1', '2'].map(value =>
    [value, labels.filter(row => row.label === value).length])) }));
}
else throw new Error('Usage: node scripts/research/p1-freeze.mjs --capture|--verify');
