import assert from 'node:assert/strict';
import test from 'node:test';
import { eip155ChainReference, isEthereumAddress, sameWalletAddress, walletErrorMessage } from './identity.ts';

test('wallet identity validates and compares Ethereum addresses case-insensitively', () => {
  const lower = '0x1234567890abcdef1234567890abcdef12345678';
  const upper = '0x1234567890ABCDEF1234567890ABCDEF12345678';
  assert.equal(isEthereumAddress(lower), true);
  assert.equal(isEthereumAddress('0x1234'), false);
  assert.equal(sameWalletAddress(lower, upper), true);
  assert.equal(sameWalletAddress(lower, null), false);
});

test('wallet identity normalizes CAIP chain references and common signing errors', () => {
  assert.equal(eip155ChainReference('11155111'), 'eip155:11155111');
  assert.equal(eip155ChainReference('eip155:11155111'), 'eip155:11155111');
  assert.match(walletErrorMessage(new Error('User rejected request 4001')), /từ chối/);
  assert.match(walletErrorMessage(new Error('challenge expired')), /hết hạn/);
});
