import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canWithdrawEnrollmentRequest,
  isLockedPendingEnrollment,
  studentEnrollmentGroup
} from './studentEnrollmentView.js';

test('student requests and learning participation are separated', () => {
  assert.equal(studentEnrollmentGroup({ status: 'PENDING', classRoomStatus: 'PUBLISHED' }), 'REQUEST');
  assert.equal(studentEnrollmentGroup({ status: 'ACCEPTED', agreementId: 'agreement-1' }), 'REQUEST');
  assert.equal(studentEnrollmentGroup({ status: 'ENROLLED', classRoomStatus: 'LOCKED' }), 'ENROLLED');
  assert.equal(studentEnrollmentGroup({ status: 'ENROLLED', classRoomStatus: 'COMPLETED' }), 'COMPLETED');
  assert.equal(studentEnrollmentGroup({ status: 'CANCELLED' }), 'REQUEST');
  assert.equal(studentEnrollmentGroup({ status: 'CANCELLED', agreementId: 'agreement-1' }), 'HISTORY');
});

test('only pending requests can be withdrawn', () => {
  assert.equal(canWithdrawEnrollmentRequest({ status: 'PENDING' }), true);
  for (const status of ['ACCEPTED', 'ENROLLED', 'REJECTED', 'CANCELLED', 'EXPIRED']) {
    assert.equal(canWithdrawEnrollmentRequest({ status }), false);
  }
});

test('locked pending legacy request stays withdrawable and is explicitly detectable', () => {
  const request = { status: 'PENDING', classRoomStatus: 'LOCKED' };
  assert.equal(isLockedPendingEnrollment(request), true);
  assert.equal(canWithdrawEnrollmentRequest(request), true);
});
