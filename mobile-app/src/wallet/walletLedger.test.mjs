import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStudentWalletLedger, studentWalletTotals } from './walletLedger.ts';

test('wallet ledger combines funding, settlement and termination refund without treating pending as final', () => {
  const agreement = { id: 'a1', classroomId: 9, className: 'Toán', totalAmountUsdc: 10, onchainFunded: true, remainingDeposit: 4, releasedAmountUsdc: 6 };
  const data = [{ agreement, transactions: [{ id: 't1', action: 'DEPOSIT_ESCROW', transactionHash: '0xfund', status: 'CONFIRMED', createdAt: '2026-01-01', updatedAt: '2026-01-01' }], settlements: [
    { id: 's1', sessionId: 1, status: 'SETTLED', amountUsdc: 2, tutorAmountUsdc: 1.7, platformAmountUsdc: .3, studentRefundUsdc: 0, finalizeTxHash: '0xsettle', proposeTxHash: '0xpropose', createdAt: '2026-01-02', updatedAt: '2026-01-03' },
    { id: 's2', sessionId: 2, status: 'PROPOSED', amountUsdc: 2, tutorAmountUsdc: 0, platformAmountUsdc: 0, studentRefundUsdc: 2, finalizeTxHash: null, proposeTxHash: '0xpending', createdAt: '2026-01-04', updatedAt: null },
  ] }];
  const terminations = [{ request: { id: 'r1', wholeClass: false, createdAt: '2026-01-05' }, items: [{ agreementId: 'a1', status: 'COMPLETED', transactionHash: '0xrefund', refundedUnits: '1500000', tokenDecimals: 6 }] }];
  const ledger = buildStudentWalletLedger(data, terminations);
  assert.equal(ledger.length, 4);
  assert.equal(ledger[0].amountUsdc, 1.5);
  assert.equal(ledger.find(item => item.id === 'settlement-s1')?.transactionHash, '0xsettle');
  assert.equal(ledger.find(item => item.id === 'settlement-s2')?.amountUsdc, 2);
  assert.deepEqual(studentWalletTotals(data, ledger), { deposited: 10, locked: 4, released: 6, refunded: 1.5 });
});
