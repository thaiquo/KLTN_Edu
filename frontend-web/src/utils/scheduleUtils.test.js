import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isClassLiveNow,
  isStoppedScheduleSession,
  isUpcomingScheduleSession,
  isWeeklyScheduleSession
} from './scheduleUtils.js';
import { BLOCKING_CLASS_STATUSES, blocksTutorSchedule } from './classScheduleOccupancy.js';

const currentDate = new Date(2026, 9, 2, 15, 30);
const schedules = [{ dayOfWeek: 6, startTime: '15:00', endTime: '16:30' }];
const session = { sequenceNumber: 2, sessionDate: '2026-10-02', startTime: '15:00', endTime: '16:30', status: 'SCHEDULED' };
const check = (options = {}) => isClassLiveNow({ currentDate, schedules, ...options }).isLive;

test('terminal class never becomes live from its weekly schedule', () => {
  for (const classStatus of ['COMPLETED', 'CANCELLED', 'CLOSED']) assert.equal(check({ classStatus }), false);
});
test('concrete sessions override recurring schedule even when empty or finished', () => {
  assert.equal(check({ sessions: [] }), false);
  for (const status of ['COMPLETED', 'CANCELLED']) assert.equal(check({ sessions: [{ ...session, status }] }), false);
});
test('old IN_PROGRESS session is not live today', () => {
  assert.equal(check({ sessions: [{ ...session, status: 'IN_PROGRESS', sessionDate: '2026-09-25' }] }), false);
});
test('hold applies per session and per participant without stopping other participants', () => {
  assert.equal(check({ sessions: [session] }), true);
  assert.equal(check({ sessions: [{ ...session, attendanceStopped: true }] }), false);
  assert.equal(check({ sessions: [session], terminationCutoffSession: 1 }), false);
  assert.equal(check({ sessions: [session], terminationCutoffSession: 2 }), true);
  assert.equal(check({ terminationCutoffSession: 0 }), false);
});

test('stopped sessions remain history without occupying the student schedule', () => {
  assert.equal(isStoppedScheduleSession({ status: 'CANCELLED' }), true);
  assert.equal(isStoppedScheduleSession({ status: 'SCHEDULED', attendanceStopped: true }), true);
  assert.equal(isStoppedScheduleSession({ status: 'SCHEDULED' }), false);
  assert.equal(isUpcomingScheduleSession({ status: 'CANCELLED' }), false);
  assert.equal(isUpcomingScheduleSession({ status: 'SCHEDULED', attendanceStopped: true }), false);
  assert.equal(isUpcomingScheduleSession({ status: 'COMPLETED' }), false);
  assert.equal(isUpcomingScheduleSession({ status: 'SCHEDULED' }), true);
});

test('finished classes leave the weekly calendar but retain their session history', () => {
  for (const classStatus of ['COMPLETED', 'CANCELLED', 'CLOSED']) {
    assert.equal(isWeeklyScheduleSession({ status: 'COMPLETED', classStatus }), false);
    assert.equal(isUpcomingScheduleSession({ status: 'SCHEDULED', classStatus }), false);
  }
  assert.equal(isWeeklyScheduleSession({ status: 'COMPLETED', classStatus: 'LOCKED' }), true);
  assert.equal(isWeeklyScheduleSession({ status: 'SCHEDULED', classStatus: 'LOCKED' }), true);
  assert.equal(isWeeklyScheduleSession({ status: 'CANCELLED', classStatus: 'LOCKED' }), false);
  assert.equal(isWeeklyScheduleSession({ status: 'COMPLETED', classStatus: 'LOCKED', enrollmentStatus: 'CANCELLED' }), false);
  assert.equal(isUpcomingScheduleSession({ status: 'SCHEDULED', classStatus: 'LOCKED', enrollmentStatus: 'CANCELLED' }), false);
});

test('class schedule occupancy uses one explicit status policy', () => {
  assert.deepEqual(BLOCKING_CLASS_STATUSES, [
    'PENDING_APPROVAL',
    'ACTIVE',
    'PRIVATE',
    'PUBLISHED',
    'LOCKED'
  ]);
  for (const status of BLOCKING_CLASS_STATUSES) assert.equal(blocksTutorSchedule(status), true);
  for (const status of ['DRAFT', 'REJECTED', 'COMPLETED', 'CLOSED', 'CANCELLED']) {
    assert.equal(blocksTutorSchedule(status), false);
  }
});
