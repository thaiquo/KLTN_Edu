import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ndcgAtK, recallAtK, precisionAtK, mrrAtK, mean } from '../../docs/research/archive/ai-service-scripts/p4/p4-metrics.mjs';

const root = new URL('../../', import.meta.url);
const at = path => new URL(path, root);
const read = path => JSON.parse(readFileSync(at(path), 'utf8'));
const sha = path => createHash('sha256').update(readFileSync(at(path))).digest('hex');
function csvRows(path) {
  const text = readFileSync(at(path), 'utf8').replace(/^\uFEFF/, '');
  const out = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i+1] === '"') { field += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { row.push(field); field = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i+1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) out.push(row);
      row = [];
    } else field += ch;
  }
  if (row.length || field) { row.push(field); out.push(row); }
  const [header, ...data] = out;
  return data.map(values => Object.fromEntries(header.map((name,index) => [name,values[index]])));
}
const original = read('docs/research/p4/fix/P4_FIX_BENCHMARK.json');
const snapshot = read('docs/research/p2/kltn-v2/candidate-snapshot.json');
const finalPath = 'docs/research/p4/fix/P4_FINAL_RELEVANCE_LABELS.csv';
const labels = csvRows(finalPath);
if (original.queryCount !== 100 || original.cases.length !== 100 || labels.length !== 700 || snapshot.length !== 700)
  throw Error('P4-FIX ranking or final label coverage incomplete');
if (original.candidateSnapshotSha256 !== sha('docs/research/p2/kltn-v2/candidate-snapshot.json'))
  throw Error('Candidate snapshot changed since ranking capture');
const labelByKey = new Map(labels.map(row => [`${row.queryId}|${row.pseudonymousTutorId}`,row]));
const snapshotByQuery = Map.groupBy(snapshot, row => row.queryId);
if (labelByKey.size !== 700 || labels.some(row => !['0','1','2'].includes(row.finalLabel)
    || row.candidateSnapshotSha256 !== original.candidateSnapshotSha256)) throw Error('Final label integrity failed');
const metrics = {};
for (const split of ['TUNING','TEST','ALL']) {
  const selected = original.cases.filter(item => split === 'ALL' || item.split === split);
  metrics[split] = {};
  for (const method of ['B0','B1','B2','B3','B4','BM25','RRF']) {
    const perQuery = selected.map(item => {
      const rows = snapshotByQuery.get(item.queryId);
      if (rows.length !== 7) throw Error(`Snapshot candidate count ${item.queryId}`);
      const eligible = rows.filter(row => !row.hardViolations.length).map(row => row.pseudonymousTutorId);
      const ranking = item.rankings[method];
      if (new Set(ranking).size !== ranking.length || ranking.some(id => !eligible.includes(id))
          || (method !== 'B3' && ranking.length !== eligible.length))
        throw Error(`Ranking eligibility failed ${item.queryId}/${method}`);
      const truth = Object.fromEntries(rows.map(row => {
        const label = labelByKey.get(`${item.queryId}|${row.pseudonymousTutorId}`);
        if (!label) throw Error(`Missing final label ${item.queryId}/${row.pseudonymousTutorId}`);
        return [row.pseudonymousTutorId, Number(label.finalLabel)];
      }));
      return { queryId: item.queryId, family: item.intentFamilyId, ndcg5: ndcgAtK(ranking, truth, 5),
        recall5: recallAtK(ranking, truth, 5), precision5: precisionAtK(ranking, truth, 5),
        mrr5: mrrAtK(ranking, truth, 5) };
    });
    metrics[split][method] = {
      ndcg5: mean(perQuery.map(row => row.ndcg5)),
      ndcgDenominator: perQuery.filter(row => Number.isFinite(row.ndcg5)).length,
      recall5: mean(perQuery.map(row => row.recall5)),
      recallDenominator: perQuery.filter(row => Number.isFinite(row.recall5)).length,
      precision5: mean(perQuery.map(row => row.precision5)),
      mrr5: mean(perQuery.map(row => row.mrr5)), perQuery
    };
  }
}
const output = { schemaVersion: 'p4-fix-final-evaluation-v1',
  status: 'AI_ASSISTED_HUMAN_APPROVED_FINAL_LABELS',
  labelIndependence: 'A_B_AI_ASSISTED_REVIEWED_INDEPENDENCE_UNVERIFIED',
  testHoldout: 'PREVIOUSLY_OBSERVED_NOT_BLIND',
  sourceRevision: original.sourceRevision, candidateSnapshotSha256: original.candidateSnapshotSha256,
  finalLabelsSha256: sha(finalPath), rankingSourceSha256: sha('docs/research/p4/fix/P4_FIX_BENCHMARK.json'),
  queryCount: 100, pairCount: 700, metricPolicy: original.metricPolicy,
  metricsBySplit: metrics };
writeFileSync(at('docs/research/p4/fix/P4_FIX_FINAL_EVALUATION.json'), JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({ status: output.status, all: Object.fromEntries(
  Object.entries(metrics.ALL).map(([method,value]) => [method,
    { ndcg5:value.ndcg5, recall5:value.recall5, denominator:value.ndcgDenominator }])) }));
