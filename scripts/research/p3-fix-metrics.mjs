import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const at = (p) => new URL(p, root);
const read = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const gold = read('docs/research/p3/P3_GOLD_REFERENCE.json');
const source = new Map(read('docs/research/p2/P2_QUERIES.json').map((q) => [q.queryId, q]));
const baseline = read('docs/research/p3/P3_FIELD_METRICS.json');
const runtime = read('docs/research/p3/fix/P3_FIX_RUNTIME_RESULTS.json');
const rawLines = readFileSync(at('backend/ai-service/target/p3-fix-raw.jsonl'), 'utf8').trim().split(/\r?\n/)
  .filter(Boolean).map((line) => JSON.parse(line));
const rawByHash = new Map(rawLines.map((row) => [row.messageSha256, row]));
const norm = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const terms = (v) => new Set(norm(v).split(' ').filter((x) => x.length > 2));
const topicEqual = (expected, actual) => {
  const a = terms(expected), b = terms(actual), overlap = [...a].filter((x) => b.has(x)).length;
  return a.size > 0 && b.size > 0 && 2 * overlap / (a.size + b.size) >= 0.7;
};
const fields = ['subject', 'level', 'teachingMode', 'scheduleDay', 'scheduleTime', 'budgetMin', 'budgetMax', 'budgetTarget', 'weakTopic', 'location', 'scheduleMode', 'budgetMode'];
const stats = () => Object.fromEntries(fields.map((f) => [f, { correct: 0, denominator: 0, omitted: 0, invented: 0, mismatched: 0 }]));
const rawStats = stats(), normalizedStats = stats();
const details = [], rawEvidence = [];
const scored = (g, r, s) => {
  const gs = g.preferredSchedules?.[0], rs = r?.preferredSchedules?.[0];
  const expected = { subject: g.subjectHint, level: g.levelHint, teachingMode: g.teachingMode,
    scheduleDay: gs?.dayOfWeek, scheduleTime: gs ? `${gs.startTime}-${gs.endTime}` : null,
    budgetMin: g.budget?.min, budgetMax: g.budget?.max, budgetTarget: g.budget?.target,
    weakTopic: g.weakTopics?.join(' '), location: g.locationHint,
    scheduleMode: g.scheduleConstraintMode, budgetMode: g.budgetConstraintMode };
  const actual = { subject: r?.subjectHint, level: r?.levelHint, teachingMode: r?.teachingMode,
    scheduleDay: rs?.dayOfWeek, scheduleTime: rs ? `${rs.startTime}-${rs.endTime}` : null,
    budgetMin: r?.budget?.min, budgetMax: r?.budget?.max, budgetTarget: r?.budget?.target,
    weakTopic: r?.weakTopics?.join(' '), location: r?.locationHint,
    scheduleMode: r?.scheduleConstraintMode, budgetMode: r?.budgetConstraintMode };
  const outcome = {};
  for (const f of fields) {
    if (f === 'budgetTarget' && g.budget.max !== null) continue;
    const e = expected[f] ?? null, a = actual[f] ?? null;
    const ok = f === 'weakTopic' ? topicEqual(e, a)
      : ['subject', 'level'].includes(f) ? e !== null && a !== null && (norm(e).includes(norm(a)) || norm(a).includes(norm(e)))
      : typeof e === 'string' ? norm(e) === norm(a) : e === a;
    s[f].denominator++;
    if (ok) s[f].correct++;
    else if (e !== null && a === null) s[f].omitted++;
    else if (e === null && a !== null) s[f].invented++;
    else s[f].mismatched++;
    outcome[f] = ok;
  }
  return outcome;
};
const goldById = new Map(gold.queries.map((q) => [q.queryId, q]));
for (const attempt of runtime.attempts) {
  const g = goldById.get(attempt.queryId);
  if (!g) throw Error(`Unknown query ${attempt.queryId}`);
  const raw = rawByHash.get(attempt.messageSha256);
  if (raw) rawEvidence.push({ queryId: attempt.queryId, split: g.split, ...raw });
  if (attempt.analyze.http !== 200 || !attempt.analyze.requirement) continue;
  const normalizedOutcome = scored(g, attempt.analyze.requirement, normalizedStats);
  const rawOutcome = raw?.extraction ? scored(g, raw.extraction, rawStats) : null;
  const strict = (outcome, requirement) => {
    if (!outcome || !Object.values(outcome).every(Boolean)) return false;
    const expectedTopics = terms(g.weakTopics?.join(' ')), actualTopics = terms(requirement?.weakTopics?.join(' '));
    return norm(g.subjectHint) === norm(requirement?.subjectHint)
      && norm(g.levelHint) === norm(requirement?.levelHint)
      && expectedTopics.size === actualTopics.size
      && [...expectedTopics].every((term) => actualTopics.has(term));
  };
  const catalog = source.get(attempt.queryId);
  details.push({ queryId: attempt.queryId, split: g.split,
    rawObserved: Boolean(rawOutcome), rawCorrect: rawOutcome,
    normalizedCorrect: normalizedOutcome,
    rawFullCorrect: rawOutcome ? Object.values(rawOutcome).every(Boolean) : null,
    normalizedFullCorrect: Object.values(normalizedOutcome).every(Boolean),
    rawStrictFull: rawOutcome ? strict(rawOutcome, raw.extraction) : null,
    normalizedStrictFull: strict(normalizedOutcome, attempt.analyze.requirement),
    ground: { http: attempt.ground?.http, subjectId: attempt.ground?.requirement?.subject?.id ?? null,
      levelId: attempt.ground?.requirement?.level?.id ?? null,
      subjectIdCorrect: attempt.ground?.requirement?.subject?.id === catalog.subjectId,
      levelIdCorrect: attempt.ground?.requirement?.level?.id === catalog.levelId,
      coreMatchingReady: attempt.ground?.coreMatchingReady ?? false,
      budgetPreserved: JSON.stringify(attempt.ground?.requirement?.budget ?? null) === JSON.stringify(attempt.analyze.requirement.budget ?? null),
      schedulePreserved: JSON.stringify(attempt.ground?.requirement?.preferredSchedules ?? []) === JSON.stringify(attempt.analyze.requirement.preferredSchedules ?? []) }
  });
}
const finish = (s) => Object.fromEntries(Object.entries(s).map(([f, v]) => [f, { ...v, accuracy: v.denominator ? v.correct / v.denominator : null }]));
const output = { schemaVersion: 'p3-fix-metrics-v1', goldStatus: gold.labelStatus, baseline: {
  normalizedFullCorrect: baseline.fullRequirementCorrect, strictExact: baseline.strictExactFullRequirement,
  fields: baseline.fields, ground: baseline.ground },
  after: { attempted: runtime.attempts.length, analyzeHttp200: details.length, rawObserved: details.filter((d) => d.rawObserved).length,
    rawSourceRevisionMatches: rawEvidence.filter((r) => r.sourceRevision === runtime.sourceRevision).length,
    providerModelVerified: rawEvidence.filter((r) => r.modelVerification === 'PROVIDER_REPORTED').length,
    promptSha256: [...new Set(rawEvidence.map((r) => r.promptSha256))],
    groundHttp200: details.filter((d) => d.ground.http === 200).length,
    rawFullCorrect: details.filter((d) => d.rawFullCorrect).length,
    normalizedFullCorrect: details.filter((d) => d.normalizedFullCorrect).length,
    rawStrictFull: details.filter((d) => d.rawStrictFull).length,
    normalizedStrictFull: details.filter((d) => d.normalizedStrictFull).length,
    subjectIdCorrect: details.filter((d) => d.ground.subjectIdCorrect).length,
    levelIdCorrect: details.filter((d) => d.ground.levelIdCorrect).length,
    coreMatchingReady: details.filter((d) => d.ground.coreMatchingReady).length,
    budgetPreserved: details.filter((d) => d.ground.budgetPreserved).length,
    schedulePreserved: details.filter((d) => d.ground.schedulePreserved).length,
    rawFields: finish(rawStats), normalizedFields: finish(normalizedStats) }, details };
writeFileSync(at('docs/research/p3/fix/P3_FIX_RAW_GEMINI.json'), JSON.stringify({ schemaVersion: 'p3-fix-raw-v1', rows: rawEvidence }, null, 2) + '\n');
writeFileSync(at('docs/research/p3/fix/P3_FIX_FIELD_METRICS.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ after: { ...output.after, rawFields: output.after.rawFields, normalizedFields: output.after.normalizedFields },
  rawMissing: runtime.attempts.length - rawEvidence.length }));
