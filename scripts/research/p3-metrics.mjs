import { readFileSync, writeFileSync } from 'node:fs';
const file = (name) => new URL(`../../docs/research/p3/${name}`, import.meta.url);
const gold = JSON.parse(readFileSync(file('P3_GOLD_REFERENCE.json'), 'utf8'));
const results = JSON.parse(readFileSync(file('P3_EXTRACTION_RESULTS.json'), 'utf8'));
const byId = new Map(gold.queries.map((q) => [q.queryId, q]));
const sourceQueries = new Map(JSON.parse(readFileSync(new URL('../../docs/research/p2/P2_QUERIES.json', import.meta.url), 'utf8')).map((q) => [q.queryId, q]));
const norm = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const topicTerms = (v) => new Set(norm(v).split(' ').filter((x) => x.length > 2));
const topicMatch = (expected, actual) => {
  const e = topicTerms(expected), a = topicTerms(actual);
  const overlap = [...e].filter((term) => a.has(term)).length;
  return e.size > 0 && a.size > 0 && 2 * overlap / (e.size + a.size) >= 0.7;
};
const scalar = (v) => v === undefined ? null : v;
const fields = ['subject', 'level', 'teachingMode', 'scheduleDay', 'scheduleTime', 'budgetMin', 'budgetMax', 'budgetTarget', 'weakTopic', 'location', 'scheduleMode', 'budgetMode'];
const stats = Object.fromEntries(fields.map((field) => [field, { correct: 0, denominator: 0, presentDenominator: 0, absentDenominator: 0, omitted: 0, invented: 0, mismatched: 0 }]));
const rows = [];
for (const attempt of results.attempts) {
  if (attempt.analyze?.http !== 200 || !attempt.analyze.requirement) continue;
  const g = byId.get(attempt.queryId), r = attempt.analyze.requirement;
  if (!g) throw Error(`Unknown ID ${attempt.queryId}`);
  const gs = g.preferredSchedules[0], rs = r.preferredSchedules?.[0];
  const expected = {
    subject: g.subjectHint, level: g.levelHint, teachingMode: g.teachingMode,
    scheduleDay: gs.dayOfWeek, scheduleTime: `${gs.startTime}-${gs.endTime}`,
    budgetMin: g.budget.min, budgetMax: g.budget.max, budgetTarget: g.budget.target,
    weakTopic: g.weakTopics[0], location: g.locationHint,
    scheduleMode: g.scheduleConstraintMode, budgetMode: g.budgetConstraintMode
  };
  const observed = {
    subject: r.subjectHint, level: r.levelHint, teachingMode: r.teachingMode,
    scheduleDay: rs?.dayOfWeek, scheduleTime: rs ? `${rs.startTime}-${rs.endTime}` : null,
    budgetMin: r.budget?.min, budgetMax: r.budget?.max, budgetTarget: r.budget?.target,
    weakTopic: r.weakTopics?.join(' '), location: r.locationHint,
    scheduleMode: r.scheduleConstraintMode, budgetMode: r.budgetConstraintMode
  };
  const outcome = {};
  for (const field of fields) {
    // On max-only requests, target=max is an allowed Java/Gemini convenience value,
    // not a second user-stated budget target. Exclude it from target accuracy.
    if (field === 'budgetTarget' && g.budget.max !== null) { outcome[field] = 'NOT_SCORED_DERIVED_TARGET'; continue; }
    const e = scalar(expected[field]), o = scalar(observed[field]);
    let ok = field === 'weakTopic' ? topicMatch(e, o) :
      ['subject', 'level'].includes(field) ? (e !== null && o !== null && (norm(o).includes(norm(e)) || norm(e).includes(norm(o)))) :
      typeof e === 'string' ? norm(e) === norm(o) : e === o;
    stats[field].denominator++;
    if (e === null) stats[field].absentDenominator++;
    else stats[field].presentDenominator++;
    if (ok) stats[field].correct++;
    else if (e !== null && o === null) stats[field].omitted++;
    else if (e === null && o !== null) stats[field].invented++;
    else stats[field].mismatched++;
    outcome[field] = ok ? 'PASS' : 'FAIL';
  }
  const ground = attempt.ground, source = sourceQueries.get(g.queryId);
  const strictSubject = norm(expected.subject) === norm(observed.subject);
  const strictLevel = norm(expected.level) === norm(observed.level);
  const expectedTopicTerms = topicTerms(expected.weakTopic), observedTopicTerms = topicTerms(observed.weakTopic);
  const strictTopic = expectedTopicTerms.size === observedTopicTerms.size && [...expectedTopicTerms].every((term) => observedTopicTerms.has(term));
  rows.push({ queryId: g.queryId, split: g.split, fieldOutcomes: outcome,
    fullRequirementCorrect: Object.values(outcome).every((v) => v !== 'FAIL'),
    strictExactFullRequirement: Object.values(outcome).every((v) => v !== 'FAIL') && strictSubject && strictLevel && strictTopic,
    ground: ground ? { http: ground.http, subjectId: ground.requirement?.subject?.id ?? null, levelId: ground.requirement?.level?.id ?? null,
      subjectIdCorrect: ground.requirement?.subject?.id === source.subjectId,
      levelIdCorrect: ground.requirement?.level?.id === source.levelId,
      budgetPreserved: ground.http === 200 && JSON.stringify(ground.requirement?.budget ?? null) === JSON.stringify(r.budget ?? null),
      schedulePreserved: ground.http === 200 && JSON.stringify(ground.requirement?.preferredSchedules ?? []) === JSON.stringify(r.preferredSchedules ?? []),
      teachingModePreserved: ground.http === 200 && (ground.requirement?.teachingMode ?? null) === (r.teachingMode ?? null),
      weakTopicsPreserved: ground.http === 200 && JSON.stringify(ground.requirement?.weakTopics ?? []) === JSON.stringify(r.weakTopics ?? []),
      constraintModesPreserved: ground.http === 200 && ground.requirement?.scheduleConstraintMode === r.scheduleConstraintMode && ground.requirement?.budgetConstraintMode === r.budgetConstraintMode,
      teachingModeClarification: ground.clarifications?.some((c) => c.field === 'TEACHING_MODE') ?? false,
      ready: ground.coreMatchingReady ?? false } : null });
}
const output = { schemaVersion: 'p3-metrics-v1', sourceSha256: results.sourceSha256, denominatorQueries: rows.length,
  selected: results.selection.length, attempted: results.attempts.length, unattempted: results.unattempted.length,
  method: 'Analyze API post-Java normalization; draft text gold. Subject/level accent-insensitive containment; weak-topic token F1 >= 0.7; other fields exact normalized. Max-only derived target excluded.',
  fields: Object.fromEntries(Object.entries(stats).map(([name, s]) => [name, { ...s, accuracy: s.denominator ? s.correct / s.denominator : null, omissionRate: s.presentDenominator ? s.omitted / s.presentDenominator : null, inventionRate: s.absentDenominator ? s.invented / s.absentDenominator : null }])),
  fullRequirementCorrect: { count: rows.filter((r) => r.fullRequirementCorrect).length, denominator: rows.length },
  strictExactFullRequirement: { count: rows.filter((r) => r.strictExactFullRequirement).length, denominator: rows.length, method: 'All scored fields correct, subject/level normalized exact, weak-topic token sets equal.' },
  ground: { http200: rows.filter((r) => r.ground?.http === 200).length, subjectIdCorrect: rows.filter((r) => r.ground?.subjectIdCorrect).length, levelIdCorrect: rows.filter((r) => r.ground?.levelIdCorrect).length, budgetPreserved: rows.filter((r) => r.ground?.budgetPreserved).length, schedulePreserved: rows.filter((r) => r.ground?.schedulePreserved).length, teachingModePreserved: rows.filter((r) => r.ground?.teachingModePreserved).length, weakTopicsPreserved: rows.filter((r) => r.ground?.weakTopicsPreserved).length, constraintModesPreserved: rows.filter((r) => r.ground?.constraintModesPreserved).length },
  rows, rawGeminiAccuracy: null, rawGeminiReason: 'API exposes only normalized Analyze response; no raw extraction instrumented.' };
writeFileSync(file('P3_FIELD_METRICS.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ denominator: rows.length, fields: output.fields, full: output.fullRequirementCorrect, ground: output.ground }));
