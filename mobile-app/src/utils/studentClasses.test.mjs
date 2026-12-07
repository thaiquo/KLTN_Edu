import assert from 'node:assert/strict';
import test from 'node:test';
import { compareStudentClassPriority, getStudentClassTiming, isSubmittedStudentRequest, studentClassCategory } from './studentClasses.ts';

test('student classes are separated from requests, completion and history', () => {
  assert.equal(studentClassCategory({ requestStatus: 'ENROLLED', classStatus: 'LOCKED', isEnrollmentRequest: true }), 'ENROLLED');
  assert.equal(studentClassCategory({ requestStatus: 'ENROLLED', classStatus: 'COMPLETED', isEnrollmentRequest: true }), 'COMPLETED');
  assert.equal(studentClassCategory({ requestStatus: 'PENDING', isEnrollmentRequest: true }), 'REQUEST');
  assert.equal(studentClassCategory({ requestStatus: 'ACCEPTED', isEnrollmentRequest: true }), 'REQUEST');
  assert.equal(studentClassCategory({ requestStatus: 'REJECTED', isEnrollmentRequest: true }), 'HISTORY');
});

test('cancelled request is registration history unless it already owns an agreement', () => {
  assert.equal(isSubmittedStudentRequest({ requestStatus: 'CANCELLED', isEnrollmentRequest: true }), true);
  assert.equal(isSubmittedStudentRequest({ requestStatus: 'CANCELLED', agreementId: 'agreement-1', isEnrollmentRequest: true }), false);
  assert.equal(isSubmittedStudentRequest({ requestStatus: 'PENDING', isEnrollmentRequest: true }), true);
  assert.equal(isSubmittedStudentRequest({ requestStatus: 'ENROLLED', agreementId: 'agreement-1', isEnrollmentRequest: true }), false);
});

test('class becomes live fifteen minutes early and remains live ten minutes late', () => {
  const session = { classRoomId: 51, sessionDate: '2026-12-07', startTime: '19:00', endTime: '20:00', status: 'SCHEDULED' };
  assert.equal(getStudentClassTiming({ sessions: [session], now: new Date('2026-12-07T18:45:00') }).isLive, true);
  assert.equal(getStudentClassTiming({ sessions: [session], now: new Date('2026-12-07T20:10:00') }).isLive, true);
  assert.equal(getStudentClassTiming({ sessions: [session], now: new Date('2026-12-07T20:11:00') }).isLive, false);
});

test('live class sorts before the nearest upcoming class', () => {
  const values = [
    { id: 'later', timing: { isLive: false, nextStartsAt: 200 } },
    { id: 'live', timing: { isLive: true } },
    { id: 'near', timing: { isLive: false, nextStartsAt: 100 } },
  ];
  values.sort(compareStudentClassPriority);
  assert.deepEqual(values.map(item => item.id), ['live', 'near', 'later']);
});
