import assert from 'node:assert/strict';
import test from 'node:test';
import { canMutateHomework, getCheckInAvailability, hasHomeworkSubmission, validateHomeworkDraft } from './studentActions.ts';

test('student check-in follows the strict session date and time window', () => {
  const session = { sessionDate: '2026-12-08', startTime: '19:00', endTime: '20:00', status: 'SCHEDULED' };
  assert.equal(getCheckInAvailability(session, new Date('2026-12-08T18:59:00')).allowed, false);
  assert.equal(getCheckInAvailability(session, new Date('2026-12-08T19:00:00')).allowed, true);
  assert.equal(getCheckInAvailability(session, new Date('2026-12-08T19:59:00')).allowed, true);
  assert.equal(getCheckInAvailability(session, new Date('2026-12-08T20:00:00')).allowed, false);
});

test('homework mutation respects attendance, deadline and grading gates', () => {
  assert.equal(canMutateHomework({ studentCheckedIn: false }).allowed, false);
  assert.equal(canMutateHomework({ studentCheckedIn: true, submissionRequired: false }).allowed, false);
  assert.equal(canMutateHomework({ studentCheckedIn: true, submissionBlockedByDeadline: true }).allowed, false);
  assert.equal(canMutateHomework({ studentCheckedIn: true, gradeScore: '9' }).allowed, false);
  assert.equal(canMutateHomework({ studentCheckedIn: true, submissionRequired: true }).allowed, true);
});

test('homework draft accepts file, text or valid http link', () => {
  assert.ok(validateHomeworkDraft({ hasFile: false, text: '', url: '' }));
  assert.ok(validateHomeworkDraft({ hasFile: false, text: '', url: 'drive.google.com/file' }));
  assert.equal(validateHomeworkDraft({ hasFile: false, text: 'Bài làm', url: '' }), null);
  assert.equal(validateHomeworkDraft({ hasFile: true, text: '', url: '' }), null);
  assert.equal(validateHomeworkDraft({ hasFile: false, text: '', url: 'https://drive.google.com/file' }), null);
  assert.equal(hasHomeworkSubmission({ submissionFileName: 'answer.pdf' }), true);
});
