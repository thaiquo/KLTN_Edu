import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const capture = read('docs/research/p4/fix/P4_FIX_RUNTIME_CAPTURE.json');
const before = read('docs/research/p4/P4_RUNTIME_CAPTURE.json');
const snapshot = read('docs/research/p2/kltn-v2/candidate-snapshot.json');
const beforeByQuery = new Map(before.cases.map(row => [row.queryId, row]));
const snapshotByQuery = Map.groupBy(snapshot, row => row.queryId);
const failures = [];
if (capture.cases.length !== 100 || new Set(capture.cases.map(row => row.queryId)).size !== 100)
  failures.push('100 unique runtime cases required');
let checked = 0;
for (const row of capture.cases) {
  if (row.http !== 200) failures.push(`${row.queryId}: HTTP ${row.http}`);
  const eligible = new Set(snapshotByQuery.get(row.queryId).filter(item => !item.hardViolations.length)
    .map(item => item.pseudonymousTutorId));
  const actual = new Set(row.results.map(item => item.pseudonymousTutorId));
  if (actual.size !== eligible.size || [...eligible].some(id => !actual.has(id)))
    failures.push(`${row.queryId}: HARD eligibility mismatch`);
  const beforeByTutor = new Map(beforeByQuery.get(row.queryId).results.map(item => [item.pseudonymousTutorId,item]));
  for (const item of row.results) {
    const old = beforeByTutor.get(item.pseudonymousTutorId);
    if (!old) { failures.push(`${row.queryId}/${item.pseudonymousTutorId}: missing old result`); continue; }
    const specialtyDelta = Number(item.rawScore) - Number(old.rawScore);
    const boost = Number(item.semantic.rankBoost);
    if (specialtyDelta < -0.0002 || specialtyDelta > 1.0002 || boost < 0 || boost > 2.0002
        || specialtyDelta + boost > 3.0002)
      failures.push(`${row.queryId}/${item.pseudonymousTutorId}: semantic score budget exceeded`);
    checked++;
  }
}
const case1 = capture.cases.find(row => row.queryId === 'P2-Q01-1');
const positive = case1?.results.find(row => row.pseudonymousTutorId === 'P2-01');
const negative = case1?.results.find(row => row.pseudonymousTutorId === 'P2-02');
const previousPositive = beforeByQuery.get('P2-Q01-1').results.find(row => row.pseudonymousTutorId === 'P2-01');
if (!positive?.semantic.used || Number(positive.rawScore) <= Number(previousPositive.rawScore))
  failures.push('P2-Q01-1/P2-01: semantic specialty not active');
if (negative?.semantic.used || Number(negative?.semantic.rankBoost) !== 0
    || !negative?.mismatchReasons.some(reason => reason.includes('hình học không gian và khoảng cách đến mặt phẳng'))
    || negative?.matchingReasons.some(reason => reason.includes('nhấn mạnh')
      && reason.includes('hình học không gian và khoảng cách đến mặt phẳng')))
  failures.push('P2-Q01-1/P2-02: composite negation guard failed');
const result = { schemaVersion: 'p4-fix-runtime-assertions-v1', status: failures.length ? 'FAIL' : 'PASS',
  sourceRevision: capture.sourceRevision, uniqueQueries: capture.cases.length, checkedEligibleResults: checked,
  positive: positive && { tutorAlias: 'P2-01', rawScore: positive.rawScore,
    previousRawScore: previousPositive.rawScore, rankBoost: positive.semantic.rankBoost,
    specialtyContribution: positive.criteria.find(item => item.criterion === 'specialty')?.contribution,
    semanticUsed: positive.semantic.used },
  negative: negative && { tutorAlias: 'P2-02', rawScore: negative.rawScore,
    rankBoost: negative.semantic.rankBoost, semanticUsed: negative.semantic.used,
    matchingReasons: negative.matchingReasons, mismatchReasons: negative.mismatchReasons }, failures };
writeFileSync(new URL('docs/research/p4/fix/P4_FIX_RUNTIME_ASSERTIONS.json', root), JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({ status: result.status, uniqueQueries: result.uniqueQueries,
  checkedEligibleResults: checked, failures: failures.length }));
if (failures.length) process.exitCode = 1;
