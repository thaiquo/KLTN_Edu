import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const at = (path) => new URL(`../../${path}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const snapshot = read('docs/research/p2/kltn-v2/candidate-snapshot.json');
const queries = read('docs/research/p2/P2_QUERIES.json');
const capture = read('docs/research/p4/P4_RUNTIME_CAPTURE.json');
const benchmark = read('docs/research/p4/P4_BENCHMARK_RESULTS.json');
const snapshotByQuery = Map.groupBy(snapshot, (row) => row.queryId);
const captureByQuery = new Map(capture.cases.map((row) => [row.queryId, row]));

test('all methods use the frozen seven-pair pool and preserve HARD eligibility', () => {
  assert.equal(benchmark.cases.length, 100);
  assert.equal(snapshot.length, 700);
  for (const item of benchmark.cases) {
    const pool = snapshotByQuery.get(item.queryId);
    const eligible = pool.filter((row) => !row.hardViolations.length).map((row) => row.pseudonymousTutorId);
    assert.equal(pool.length, 7, item.queryId);
    assert.equal(item.eligibleCount, eligible.length, item.queryId);
    for (const [method, ranking] of Object.entries(item.rankings)) {
      assert.equal(new Set(ranking).size, ranking.length, `${item.queryId}/${method}: duplicate`);
      assert.ok(ranking.every((id) => eligible.includes(id)), `${item.queryId}/${method}: HARD violation`);
      if (method !== 'B3') assert.equal(ranking.length, eligible.length, `${item.queryId}/${method}: coverage`);
    }
  }
});

test('B4 order equals the actual Match API response on every query', () => {
  for (const item of benchmark.cases) {
    const runtime = captureByQuery.get(item.queryId);
    assert.equal(runtime.http, 200, item.queryId);
    assert.deepEqual(item.rankings.B4, runtime.results.map((row) => row.pseudonymousTutorId), item.queryId);
  }
});

test('each five-query family shares its semantic retrieval request fields', () => {
  for (const members of Map.groupBy(queries, (row) => row.intentFamilyId).values()) {
    assert.equal(members.length, 5);
    const fields = (row) => JSON.stringify([row.subjectId, row.levelId, row.teachingMode, row.weakTopics]);
    assert.ok(members.every((row) => fields(row) === fields(members[0])), members[0].intentFamilyId);
  }
});

test('semantic specialty is inactive and rank boost changes some orders', () => {
  const source = readFileSync(at('backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java'), 'utf8');
  assert.match(source, /specialtyScore\(context, capability, candidate, null\)/);
  const ablation = read('docs/research/p4/P4_ABLATION_RESULTS.json');
  assert.equal(ablation.variants.structuredSemanticSpecialty.status, 'NOT_IMPLEMENTED_IN_RUNTIME');
  assert.equal(ablation.variants.fullWithoutSemanticSpecialty.rankOrderChanged, 0);
  assert.ok(ablation.variants.fullWithoutRankBoost.rankOrderChanged > 0);
});
