import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStudentAgreementTypedData } from './eip712.ts';

const input = {
  id: '6da81bf2-4c18-4bbb-b452-3ff5f42b24d3',
  tutorWallet: '0x1111111111111111111111111111111111111111',
  studentWallet: '0x2222222222222222222222222222222222222222',
  totalAmountUsdc: '125.500001',
  tokenDecimals: 6,
  termsHash: '0x' + 'ab'.repeat(32),
  createdAt: '2026-12-08T10:00:00Z',
  chainId: 11155111,
  escrowContractAddress: '0x3333333333333333333333333333333333333333',
};

test('builds the exact EduConnect ClassContract EIP-712 payload with exact USDC units', () => {
  const typed = buildStudentAgreementTypedData(input);
  assert.equal(typed.domain.name, 'EduConnect Platform');
  assert.equal(typed.domain.version, '1');
  assert.equal(typed.domain.chainId, '11155111');
  assert.equal(typed.primaryType, 'ClassContract');
  assert.equal(typed.message.contractId, input.id);
  assert.equal(typed.message.totalAmountUsdc, '125500001');
  assert.equal(typed.message.createdAt, String(Date.parse(input.createdAt) / 1000));
  assert.deepEqual(typed.types.ClassContract.map(field => `${field.name}:${field.type}`), [
    'contractId:string', 'tutorAddress:address', 'studentAddress:address',
    'totalAmountUsdc:uint256', 'termsHash:bytes32', 'createdAt:uint256',
  ]);
});

test('rejects invalid immutable snapshot fields instead of signing fallback data', () => {
  assert.throws(() => buildStudentAgreementTypedData({ ...input, termsHash: '0x1234' }), /Terms hash/);
  assert.throws(() => buildStudentAgreementTypedData({ ...input, escrowContractAddress: '0x1234' }), /Escrow contract/);
  assert.throws(() => buildStudentAgreementTypedData({ ...input, totalAmountUsdc: '0' }), /lớn hơn 0/);
});
