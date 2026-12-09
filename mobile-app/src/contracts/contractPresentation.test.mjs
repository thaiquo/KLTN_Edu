import assert from 'node:assert/strict';
import test from 'node:test';
import { contractStatusLabel, filterContracts, formatUsdc } from './contractPresentation.ts';

const items = [
  { id: 'active', status: 'ACTIVE' },
  { id: 'sign', status: 'PENDING_STUDENT_ACCEPTANCE' },
  { id: 'pay', status: 'WAITING_PAYMENT' },
  { id: 'done', status: 'COMPLETED' },
  { id: 'cancel', status: 'CANCELLED' },
];

test('student contract filters prioritize active and actionable agreements before all', () => {
  assert.deepEqual(filterContracts(items, 'ACTIVE').map(item => item.id), ['active']);
  assert.deepEqual(filterContracts(items, 'ACTION').map(item => item.id), ['sign', 'pay']);
  assert.deepEqual(filterContracts(items, 'COMPLETED').map(item => item.id), ['done']);
  assert.equal(filterContracts(items, 'ALL').length, 5);
});
test('contract status and USDC values are presented in Vietnamese', () => {
  assert.equal(contractStatusLabel('WAITING_PAYMENT'), 'Chờ nạp cọc');
  assert.match(formatUsdc(1250.5), /1[.\s]250,5 USDC/);
});
