import assert from 'node:assert/strict';
import test from 'node:test';
import { id } from 'ethers';
import { assertExpectedFundTransaction, formatEscrowBytes32Id, FUND_AGREEMENT_SELECTOR } from './escrow.ts';

test('keeps an on-chain bytes32 agreement id and converts UUID without losing digits', () => {
  const onchain = `0x${'ab'.repeat(32)}`;
  assert.equal(formatEscrowBytes32Id(onchain), onchain);
  assert.equal(formatEscrowBytes32Id('6da81bf2-4c18-4bbb-b452-3ff5f42b24d3'), '0x000000000000000000000000000000006da81bf24c184bbbb4523ff5f42b24d3');
});

test('blocks a fund transaction when target or selector differs from immutable escrow data', () => {
  const escrow = '0x3333333333333333333333333333333333333333';
  assert.equal(FUND_AGREEMENT_SELECTOR, id('fundAgreement(bytes32)').slice(0, 10));
  assert.doesNotThrow(() => assertExpectedFundTransaction({ to: escrow, data: `${FUND_AGREEMENT_SELECTOR}${'00'.repeat(32)}` }, escrow));
  assert.throws(() => assertExpectedFundTransaction({ to: '0x4444444444444444444444444444444444444444', data: FUND_AGREEMENT_SELECTOR }, escrow), /không khớp Escrow/);
  assert.throws(() => assertExpectedFundTransaction({ to: escrow, data: '0xa9059cbb' }, escrow), /không phải fundAgreement/);
});
