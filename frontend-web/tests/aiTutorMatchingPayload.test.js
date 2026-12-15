import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTutorMatchingPayload } from '../src/components/matching/aiTutorMatchingPayload.js';

function requirement(overrides = {}) {
  return {
    subject: { id: 5 },
    level: { id: 9 },
    teachingMode: 'ONLINE',
    budget: { max: 200000 },
    preferredSchedules: [{ dayOfWeek: 2, startTime: '19:00', endTime: '21:00' }],
    weakTopics: [],
    tutorPreferences: [],
    ...overrides
  };
}

test('legacy requirement defaults both constraint modes to SOFT', () => {
  const payload = buildTutorMatchingPayload(requirement());
  assert.equal(payload.scheduleConstraintMode, 'SOFT');
  assert.equal(payload.budgetConstraintMode, 'SOFT');
});

test('reviewed HARD modes are sent without changing schedule or budget', () => {
  const payload = buildTutorMatchingPayload(requirement({
    scheduleConstraintMode: 'HARD',
    budgetConstraintMode: 'HARD'
  }));
  assert.equal(payload.scheduleConstraintMode, 'HARD');
  assert.equal(payload.budgetConstraintMode, 'HARD');
  assert.deepEqual(payload.preferredSchedules[0], {
    dayOfWeek: 2,
    startTime: '19:00',
    endTime: '21:00',
    timeOfDayHint: null
  });
  assert.equal(payload.budgetMax, 200000);
  assert.equal(payload.budgetMin, null);
});

for (const [name, budget, expectedMin, expectedMax] of [
  ['maximum only with target', { min: null, max: 260000, target: 260000 }, null, 260000],
  ['minimum only with target', { min: 200000, max: null, target: 200000 }, 200000, null],
  ['range with target', { min: 200000, max: 260000, target: 230000 }, 200000, 260000],
  ['target only', { min: null, max: null, target: 250000 }, null, null],
  ['no budget', null, null, null]
]) {
  test(`${name} preserves explicit budget bounds`, () => {
    const payload = buildTutorMatchingPayload(requirement({ budget, budgetConstraintMode: 'HARD' }));
    assert.equal(payload.budgetMin, expectedMin);
    assert.equal(payload.budgetMax, expectedMax);
    assert.equal(payload.budgetConstraintMode, expectedMin === null && expectedMax === null ? 'SOFT' : 'HARD');
    assert.equal(payload.subjectId, 5);
    assert.equal(payload.levelId, 9);
    assert.equal(payload.preferredSchedules[0].dayOfWeek, 2);
  });
}
