import { id, toBeHex, zeroPadValue } from 'ethers';

export const FUND_AGREEMENT_SELECTOR = '0x7aaf23f6';
export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
] as const;
export const ESCROW_ABI = ['function fundAgreement(bytes32 agreementId) external'] as const;

export function formatEscrowBytes32Id(value: string | number | bigint) {
  if (typeof value === 'string') {
    const cleaned = value.trim();
    if (/^0x[0-9a-fA-F]{64}$/.test(cleaned)) return cleaned;
    const hexOnly = cleaned.replace(/^0x/, '').replace(/-/g, '');
    if (/^[0-9a-fA-F]+$/.test(hexOnly) && hexOnly.length <= 64) return `0x${hexOnly.padStart(64, '0')}`;
  }
  try { return zeroPadValue(toBeHex(BigInt(value)), 32); }
  catch { return id(String(value)); }
}

export function assertExpectedFundTransaction(transaction: { to?: unknown; data?: unknown }, expectedEscrowAddress: string) {
  const actualTarget = typeof transaction.to === 'string' ? transaction.to.toLowerCase() : '';
  if (actualTarget !== expectedEscrowAddress.toLowerCase()) throw new Error('Địa chỉ nhận giao dịch không khớp Escrow trong hợp đồng. Giao dịch đã bị chặn.');
  const data = typeof transaction.data === 'string' ? transaction.data.toLowerCase() : '';
  if (!data.startsWith(FUND_AGREEMENT_SELECTOR)) throw new Error('Dữ liệu giao dịch không phải fundAgreement(bytes32). Giao dịch đã bị chặn.');
}
