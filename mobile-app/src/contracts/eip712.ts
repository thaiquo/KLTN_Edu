import { getAddress, isAddress, parseUnits } from 'ethers';

export const EIP712_DOMAIN_NAME = 'EduConnect Platform';
export const EIP712_DOMAIN_VERSION = '1';

export interface StudentAgreementTypedDataInput {
  id: string;
  tutorWallet: string;
  studentWallet: string;
  totalAmountUsdc: string;
  tokenDecimals: number;
  termsHash: string;
  createdAt: string;
  chainId: number;
  escrowContractAddress: string;
}

function requireAddress(value: string, label: string) {
  if (!isAddress(value)) throw new Error(`${label} không phải địa chỉ Ethereum hợp lệ.`);
  return getAddress(value);
}

export function buildStudentAgreementTypedData(input: StudentAgreementTypedDataInput) {
  if (!input.id.trim()) throw new Error('Hợp đồng chưa có mã định danh.');
  if (!Number.isSafeInteger(input.chainId) || input.chainId <= 0) throw new Error('Chain ID của hợp đồng không hợp lệ.');
  if (!Number.isInteger(input.tokenDecimals) || input.tokenDecimals < 0 || input.tokenDecimals > 18) throw new Error('Số chữ số thập phân của token không hợp lệ.');
  const termsHash = input.termsHash.startsWith('0x') ? input.termsHash : `0x${input.termsHash}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(termsHash)) throw new Error('Terms hash của hợp đồng không hợp lệ.');
  const createdAt = new Date(input.createdAt);
  if (Number.isNaN(createdAt.getTime())) throw new Error('Thời điểm tạo hợp đồng không hợp lệ.');
  const totalAmountUnits = parseUnits(input.totalAmountUsdc, input.tokenDecimals);
  if (totalAmountUnits <= 0n) throw new Error('Tổng số tiền hợp đồng phải lớn hơn 0.');

  return {
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      ClassContract: [
        { name: 'contractId', type: 'string' }, { name: 'tutorAddress', type: 'address' },
        { name: 'studentAddress', type: 'address' }, { name: 'totalAmountUsdc', type: 'uint256' },
        { name: 'termsHash', type: 'bytes32' }, { name: 'createdAt', type: 'uint256' },
      ],
    },
    primaryType: 'ClassContract' as const,
    domain: {
      name: EIP712_DOMAIN_NAME, version: EIP712_DOMAIN_VERSION,
      chainId: String(input.chainId), verifyingContract: requireAddress(input.escrowContractAddress, 'Escrow contract'),
    },
    message: {
      contractId: input.id,
      tutorAddress: requireAddress(input.tutorWallet, 'Ví gia sư'),
      studentAddress: requireAddress(input.studentWallet, 'Ví học viên'),
      totalAmountUsdc: totalAmountUnits.toString(),
      termsHash,
      createdAt: String(Math.floor(createdAt.getTime() / 1000)),
    },
  };
}
