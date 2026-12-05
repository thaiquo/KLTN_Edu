import test from 'node:test';
import assert from 'node:assert/strict';
import { getSettlementPermissions } from './settlementPermissions.js';

const permissions = (overrides = {}) => getSettlementPermissions({
  activeRole: 'staff',
  userEmail: 'reviewer@edu.vn',
  reviewerEmail: 'reviewer@edu.vn',
  agreementStatus: 'ACTIVE',
  settlementEligible: true,
  ...overrides,
});

test('admin can manage and manually propose an eligible active settlement', () => {
  assert.deepEqual(permissions({ activeRole: 'admin', userEmail: '' }), {
    canManage: true,
    canManuallyPropose: true,
  });
});

test('assigned staff can manage and manually propose', () => {
  assert.deepEqual(permissions(), {
    canManage: true,
    canManuallyPropose: true,
  });
});

test('unassigned staff cannot manage or manually propose', () => {
  assert.deepEqual(permissions({ userEmail: 'other@edu.vn' }), {
    canManage: false,
    canManuallyPropose: false,
  });
});

test('tutor may finalize but cannot manually override an attendance outcome', () => {
  assert.deepEqual(permissions({ activeRole: 'tutor', userEmail: 'tutor@edu.vn' }), {
    canManage: true,
    canManuallyPropose: false,
  });
});

test('terminal or ineligible agreement exposes no settlement actions', () => {
  assert.equal(permissions({ agreementStatus: 'COMPLETED' }).canManage, false);
  assert.equal(permissions({ settlementEligible: false }).canManage, false);
});
