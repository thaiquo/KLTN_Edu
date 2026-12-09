import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateWalletOperation, SEPOLIA_CHAIN_ID } from './operationGuard.ts';

const profileWallet = '0x1111111111111111111111111111111111111111';
const otherWallet = '0x2222222222222222222222222222222222222222';

test('contract operations require the immutable agreement wallet, not another connected account', () => {
  const gate = evaluateWalletOperation({
    connectedAddress: otherWallet,
    expectedAgreementWallet: profileWallet,
    chainId: SEPOLIA_CHAIN_ID,
    expectedChainId: SEPOLIA_CHAIN_ID,
    namespace: 'eip155',
  });
  assert.equal(gate.code, 'WALLET_MISMATCH');
  assert.equal(gate.ready, false);
});
test('contract operations require the agreement chain even when the address matches', () => {
  const gate = evaluateWalletOperation({
    connectedAddress: profileWallet,
    expectedAgreementWallet: profileWallet,
    chainId: 'eip155:1',
    expectedChainId: SEPOLIA_CHAIN_ID,
    namespace: 'eip155',
  });
  assert.equal(gate.code, 'WRONG_CHAIN');
  assert.equal(gate.addressMatches, true);
});
test('contract operation is ready only for matching EVM wallet and chain', () => {
  const gate = evaluateWalletOperation({
    connectedAddress: profileWallet.toUpperCase().replace('0X', '0x'),
    expectedAgreementWallet: profileWallet,
    chainId: SEPOLIA_CHAIN_ID,
    expectedChainId: SEPOLIA_CHAIN_ID,
    namespace: 'eip155',
  });
  assert.equal(gate.code, 'READY');
  assert.equal(gate.ready, true);
});

