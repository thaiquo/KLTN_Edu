import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ndcgAtK, recallAtK, precisionAtK, mrrAtK, mean } from '../../docs/research/archive/ai-service-scripts/p4/p4-metrics.mjs';

const root = new URL('../../', import.meta.url);
const at = (path) => new URL(path, root);
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const write = (name, value) => writeFileSync(at(`docs/research/p4/fix/${name}`), JSON.stringify(value, null, 2) + '\n');
const sha = (path) => createHash('sha256').update(readFileSync(at(path))).digest('hex');
const queries = read('docs/research/p2/P2_QUERIES.json');
const snapshot = read('docs/research/p2/kltn-v2/candidate-snapshot.json');
const runtime = read('docs/research/p4/fix/P4_FIX_RUNTIME_CAPTURE.json');
const beforeRuntime = read('docs/research/p4/P4_RUNTIME_CAPTURE.json');
const semantic = read('docs/research/p4/P4_SEMANTIC_CAPTURE.json');
const audit = read('docs/research/p4/P4_ANNOTATION_AUDIT.json');
if (queries.length !== 100 || snapshot.length !== 700 || runtime.cases.length !== 100 || semantic.families.length !== 20)
  throw Error('P4 input coverage incomplete');
if (runtime.cases.some((row) => row.http !== 200) || semantic.families.some((row) => row.http !== 200 || row.manualHttp !== 200))
  throw Error('P4 runtime or semantic HTTP coverage incomplete');
if (audit.validationErrors.length) throw Error('Annotation structural validation failed');
const snapshotByQuery = Map.groupBy(snapshot, (row) => row.queryId);
const runtimeByQuery = new Map(runtime.cases.map((row) => [row.queryId, row]));
const beforeByQuery = new Map(beforeRuntime.cases.map((row) => [row.queryId, row]));
const semanticByFamily = new Map(semantic.families.map((row) => [row.intentFamilyId, row]));
const segmenter = new Intl.Segmenter('vi', { granularity: 'word' });
const tokenize = (value) => [...segmenter.segment(String(value ?? '').normalize('NFC').toLocaleLowerCase('vi'))]
  .map((part) => part.segment.trim()).filter((word) => /[\p{L}\p{N}]/u.test(word));
const corpusText = (row) => [row.publicEvidence.bio,
  ...row.publicEvidence.subjectCapabilities.flatMap((item) => [item.subjectName, item.description,
    ...item.levels.map((level) => level.name)])].join(' ');
const bm25 = (query, rows) => {
  const docs = rows.map((row) => tokenize(corpusText(row)));
  const avg = mean(docs.map((doc) => doc.length)) || 1;
  const terms = [...new Set(tokenize(query.text))];
  const df = new Map(terms.map((term) => [term, docs.filter((doc) => doc.includes(term)).length]));
  return new Map(rows.map((row, index) => {
    const counts = new Map(); for (const term of docs[index]) counts.set(term, (counts.get(term) || 0) + 1);
    const score = terms.reduce((sum, term) => {
      const frequency = counts.get(term) || 0;
      if (!frequency) return sum;
      const idf = Math.log(1 + (rows.length - df.get(term) + 0.5) / (df.get(term) + 0.5));
      return sum + idf * frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * docs[index].length / avg));
    }, 0);
    return [row.pseudonymousTutorId, score];
  }));
};
const scoreWithoutSpecialty = (item) => {
  const retained = item.criteria.filter((criterion) => criterion.criterion !== 'specialty');
  const weight = retained.reduce((sum, criterion) => sum + Number(criterion.weight), 0);
  return weight ? 100 * retained.reduce((sum, criterion) => sum + Number(criterion.contribution), 0) / weight : 0;
};
const weightedScore = (item, factor) => {
  const criteria = item.criteria.map((criterion) => ({ ...criterion,
    adjustedWeight: Number(criterion.weight) * (criterion.criterion === 'specialty' ? factor : 1) }));
  const weight = criteria.reduce((sum, criterion) => sum + criterion.adjustedWeight, 0);
  return weight ? 100 * criteria.reduce((sum, criterion) => sum + Number(criterion.normalizedScore) * criterion.adjustedWeight, 0) / weight : 0;
};
const rankBy = (ids, scores, tieOrder) => [...ids].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0)
  || tieOrder.indexOf(a) - tieOrder.indexOf(b) || a.localeCompare(b));
const rankStructured = (ids, scores, results) => [...ids].sort((a, b) =>
  (scores.get(b) ?? 0) - (scores.get(a) ?? 0)
  || Number(results.get(b)?.rating ?? 0) - Number(results.get(a)?.rating ?? 0)
  || Number(results.get(b)?.reviewCount ?? 0) - Number(results.get(a)?.reviewCount ?? 0)
  || a.localeCompare(b));
const rrf = (sources, ids, k = 60) => new Map(ids.map((id) =>
  [id, sources.reduce((sum, list) => { const index = list.indexOf(id); return sum + (index < 0 ? 0 : 1/(k+index+1)); }, 0)]));
const discordance = (left, right) => {
  if (left.length !== right.length || new Set(left).size !== left.length || left.some((id) => !right.includes(id))) return null;
  let changed = 0, total = 0;
  for (let i = 0; i < left.length; i++) for (let j = i+1; j < left.length; j++) {
    total++; if (right.indexOf(left[i]) > right.indexOf(left[j])) changed++;
  }
  return total ? changed/total : 0;
};
const cases = [];
for (const query of queries) {
  const rows = snapshotByQuery.get(query.queryId), live = runtimeByQuery.get(query.queryId);
  const family = semanticByFamily.get(query.intentFamilyId);
  if (rows.length !== 7 || !live || !family) throw Error(`Missing query evidence ${query.queryId}`);
  const eligible = rows.filter((row) => row.hardViolations.length === 0).map((row) => row.pseudonymousTutorId);
  const resultById = new Map(live.results.map((row) => [row.pseudonymousTutorId, row]));
  const beforeById = new Map(beforeByQuery.get(query.queryId).results.map((row) => [row.pseudonymousTutorId, row]));
  if (live.results.length !== resultById.size || eligible.some((id) => !resultById.has(id))
      || live.results.some((row) => !eligible.includes(row.pseudonymousTutorId)))
    throw Error(`Runtime HARD eligibility differs from frozen snapshot: ${query.queryId}`);
  const manual = family.manualOrder.filter((id) => eligible.includes(id));
  if (manual.length !== eligible.length || new Set(manual).size !== eligible.length)
    throw Error(`Manual baseline candidate coverage differs: ${query.queryId}`);
  const lexicalScores = bm25(query, rows);
  const score1 = new Map(eligible.map((id) => [id, scoreWithoutSpecialty(resultById.get(id))]));
  const score2 = new Map(eligible.map((id) => [id, Number(beforeById.get(id).rawScore)]));
  const score4 = new Map(eligible.map((id) => [id, Number(resultById.get(id).rawScore)
    + Number(resultById.get(id).semantic.rankBoost)]));
  const semanticRanking = family.candidates.map((item) => item.pseudonymousTutorId).filter((id) => eligible.includes(id));
  const bm25Ranking = rankBy(eligible, lexicalScores, manual);
  const B1 = rankStructured(eligible, score1, resultById), B2 = rankStructured(eligible, score2, resultById);
  const rankings = { B0: manual, B1, B2, B3: semanticRanking, B4: rankStructured(eligible, score4, resultById),
    BM25: bm25Ranking };
  rankings.RRF = rankBy(eligible, rrf([B1, bm25Ranking, semanticRanking], eligible), manual);
  const ablations = {
    structuredOnly: B1, structuredLexical: B2,
    structuredSemanticSpecialty: rankStructured(eligible, new Map(eligible.map((id) => [id,
      Number(resultById.get(id).rawScore)])), resultById),
    structuredSemanticRankBoost: rankStructured(eligible, new Map(eligible.map((id) => [id, score2.get(id)
      + Number(resultById.get(id).semantic.rankBoost)])), resultById),
    fullHybrid: rankings.B4,
    fullWithoutSemanticSpecialty: rankStructured(eligible, new Map(eligible.map((id) => [id,
      score2.get(id) + Number(resultById.get(id).semantic.rankBoost)])), resultById),
    fullWithoutRankBoost: rankStructured(eligible, new Map(eligible.map((id) => [id,
      Number(resultById.get(id).rawScore)])), resultById)
  };
  const sensitivity = {};
  for (const factor of [0.5, 1, 1.5]) for (const lambda of [0, 1.5, 3, 4.5, 6]) {
    const scores = new Map(eligible.map((id) => [id, weightedScore(resultById.get(id), factor)
      + Number(resultById.get(id).semantic.rankBoost) * lambda / 3]));
    sensitivity[`specialty${factor}_lambda${lambda}`] = rankStructured(eligible, scores, resultById);
  }
  cases.push({ queryId: query.queryId, intentFamilyId: query.intentFamilyId, split: query.split,
    candidateCount: rows.length, eligibleCount: eligible.length, hardExcluded: rows.length-eligible.length,
    offSnapshotReturned: live.offSnapshotReturned, runtimeLatencyMs: live.durationMs,
    semanticLatencyMs: family.durationMs, rankings, ablations, sensitivity,
    semanticStatus: family.status, semanticSnapshotHits: semanticRanking.length,
    negationProbe: query.intentFamilyId === 'P2-F01' ? {
      tutor: resultById.get('P2-02')?.semantic, reasons: resultById.get('P2-02')?.matchingReasons,
      mismatches: resultById.get('P2-02')?.mismatchReasons } : undefined });
}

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
      if (row.some((value) => value !== '')) out.push(row);
      row = [];
    } else field += ch;
  }
  if (row.length || field) { row.push(field); out.push(row); }
  const [header, ...data] = out;
  return data.map((values) => Object.fromEntries(header.map((name, index) => [name, values[index]])));
}
const labels = Object.fromEntries(['a','b'].map((side) => [side, Map.groupBy(
  csvRows(`docs/research/p2/kltn-v2/annotation-${side}-reviewed.csv`), (row) => row.queryId)]));
const metrics = {};
for (const side of ['a','b']) {
  metrics[side] = {};
  for (const split of ['TUNING','TEST','ALL']) {
    const selected = cases.filter((item) => split === 'ALL' || item.split === split);
    metrics[side][split] = {};
    for (const method of ['B0','B1','B2','B3','B4','BM25','RRF']) {
      const perQuery = selected.map((item) => {
        const truth = Object.fromEntries(labels[side].get(item.queryId).map((row) => [row.pseudonymousTutorId, Number(row.label)]));
        const ranking = item.rankings[method];
        return { queryId: item.queryId, family: item.intentFamilyId,
          ndcg5: ndcgAtK(ranking, truth, 5), recall5: recallAtK(ranking, truth, 5),
          precision5: precisionAtK(ranking, truth, 5), mrr5: mrrAtK(ranking, truth, 5) };
      });
      metrics[side][split][method] = {
        ndcg5: mean(perQuery.map((item) => item.ndcg5)), ndcgDenominator: perQuery.filter((item) => Number.isFinite(item.ndcg5)).length,
        recall5: mean(perQuery.map((item) => item.recall5)), recallDenominator: perQuery.filter((item) => Number.isFinite(item.recall5)).length,
        precision5: mean(perQuery.map((item) => item.precision5)), mrr5: mean(perQuery.map((item) => item.mrr5)),
        coverage: mean(selected.map((item) => item.eligibleCount ? item.rankings[method].length/item.eligibleCount : 1)),
        perQuery
      };
    }
  }
}
const compare = (key, split = 'ALL') => {
  const selected = cases.filter((item) => split === 'ALL' || item.split === split);
  const changed = selected.filter((item) => item.ablations[key]?.[0] !== item.rankings.B4[0]).length;
  const orderChanged = selected.filter((item) => item.ablations[key]
    && JSON.stringify(item.ablations[key]) !== JSON.stringify(item.rankings.B4)).length;
  return { queryCount: selected.length, top1Changed: changed, rankOrderChanged: orderChanged,
    meanPairwiseDiscordance: mean(selected.map((item) => item.ablations[key]
      ? discordance(item.rankings.B4, item.ablations[key]) : null)) };
};
const ablation = { schemaVersion: 'p4-fix-ablation-v1', status: 'LABEL_FREE_TECHNICAL',
  semanticSpecialtyProductionStatus: 'ACTIVE_WITHIN_SHARED_SEMANTIC_BUDGET',
  variants: Object.fromEntries(['structuredOnly','structuredLexical','structuredSemanticSpecialty',
    'structuredSemanticRankBoost','fullHybrid','fullWithoutSemanticSpecialty','fullWithoutRankBoost']
    .map((key) => [key, compare(key)])),
  negationCases: cases.filter((item) => item.negationProbe).map((item) => ({ queryId: item.queryId, ...item.negationProbe })) };
const sensitivity = { schemaVersion: 'p4-fix-sensitivity-v1', status: 'LABEL_FREE_TUNING_ONLY',
  configurations: Object.fromEntries(Object.keys(cases[0].sensitivity).map((key) => {
    const selected = cases.filter((item) => item.split === 'TUNING');
    return [key, { queryCount: selected.length, top1ChangedVsRuntime: selected.filter((item) =>
      item.sensitivity[key][0] !== item.rankings.B4[0]).length,
      rankOrderChangedVsRuntime: selected.filter((item) => JSON.stringify(item.sensitivity[key]) !== JSON.stringify(item.rankings.B4)).length,
      meanPairwiseDiscordance: mean(selected.map((item) => discordance(item.rankings.B4, item.sensitivity[key]))) }];
  })) };
write('P4_FIX_BENCHMARK.json', { schemaVersion: 'p4-fix-benchmark-v1', status: 'EXPLORATORY_AI_ASSISTED_REVIEWED_LABELS',
  labelGate: audit.status, sourceRevision: runtime.sourceRevision, candidateSnapshotSha256: sha('docs/research/p2/kltn-v2/candidate-snapshot.json'),
  queryCount: cases.length, pairCount: snapshot.length, methods: {
    B0: 'Historical manual Search V2 order restricted to snapshot and HARD eligible',
    B1: 'Historical structured score without specialty', B2: 'Historical structured score with lexical specialty, no semantic rank boost',
    B3: 'Historical semantic-only retrieval restricted to snapshot and HARD eligible; unreturned candidates omitted',
    B4: 'P4-FIX full runtime hybrid ranking', BM25: 'BM25 k1=1.2 b=0.75; Intl.Segmenter vi word tokens; snapshot documents',
    RRF: 'Reciprocal rank fusion of B1, BM25 and B3 with k=60'
  }, metricPolicy: { relevanceThreshold: 1, ndcgGain: '2^label-1', precisionDenominator: 5,
    zeroRelevant: 'NDCG/Recall null and excluded from macro; Precision/MRR 0',
    fewerThan5: 'fixed K=5 denominator; no padding', labelProvenance: audit.provenance },
  summary: { hardExcludedPairs: cases.reduce((sum, item) => sum+item.hardExcluded,0),
    offSnapshotRuntimeResults: cases.reduce((sum, item) => sum+item.offSnapshotReturned,0),
    runtimeLatencyMeanMs: mean(cases.map((item) => item.runtimeLatencyMs)),
    semanticLatencyMeanMs: mean(semantic.families.map((item) => item.durationMs)) },
  exploratoryMetricsByReviewedFile: metrics, cases: cases.map(({ ablations, sensitivity, negationProbe, ...rest }) => rest) });
write('P4_FIX_ABLATION.json', ablation);
write('P4_FIX_SENSITIVITY.json', sensitivity);
console.log(JSON.stringify({ cases: cases.length, hardExcluded:  ablation.variants.fullHybrid.queryCount,
  A: metrics.a.ALL.B4.ndcg5, B: metrics.b.ALL.B4.ndcg5,
  ablation: ablation.variants, sensitivityConfigurations: Object.keys(sensitivity.configurations).length }));
