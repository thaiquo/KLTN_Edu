import { isEthereumAddress, sameWalletAddress } from './identity';

export const EVM_NAMESPACE = 'eip155';
export const SEPOLIA_CHAIN_ID = 11155111;

export type WalletOperationGateCode =
  | 'READY'
  | 'EXPECTED_WALLET_MISSING'
  | 'DISCONNECTED'
  | 'WRONG_NAMESPACE'
  | 'WALLET_MISMATCH'
  | 'WRONG_CHAIN';

export interface WalletOperationGate {
  code: WalletOperationGateCode;
  ready: boolean;
  addressMatches: boolean;
  chainMatches: boolean;
  message: string;
}
function numericChainId(chainId?: string | number | null) {
  if (chainId == null) return null;
  const value = String(chainId);
  const reference = value.includes(':') ? value.split(':').at(-1) : value;
  const parsed = Number(reference);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
/**
 * Fail-closed gate shared by contract signing and on-chain payment screens.
 * The immutable agreement wallet is authoritative; the mutable profile wallet
 * is deliberately not accepted as a substitute for an existing agreement.
 */
export function evaluateWalletOperation(input: {
  connectedAddress?: string | null;
  expectedAgreementWallet?: string | null;
  chainId?: string | number | null;
  expectedChainId?: string | number | null;
  namespace?: string | null;
}): WalletOperationGate {
  const expected = input.expectedAgreementWallet;
  const connected = input.connectedAddress;
  const expectedChainId = numericChainId(input.expectedChainId);
  const currentChainId = numericChainId(input.chainId);
  const addressMatches = sameWalletAddress(connected, expected);
  const chainMatches = expectedChainId != null && currentChainId === expectedChainId;

  if (!isEthereumAddress(expected)) {
    return {
      code: 'EXPECTED_WALLET_MISSING', ready: false, addressMatches: false, chainMatches,
      message: 'Hợp đồng chưa có ví học viên hợp lệ. Không thể ký hoặc giao dịch.',
    };
  }
  if (!isEthereumAddress(connected)) {
    return {
      code: 'DISCONNECTED', ready: false, addressMatches: false, chainMatches,
      message: 'Chưa kết nối MetaMask trên thiết bị này.',
    };
  }
  if (input.namespace && input.namespace !== EVM_NAMESPACE) {
    return {
      code: 'WRONG_NAMESPACE', ready: false, addressMatches, chainMatches: false,
      message: 'Ví đang kết nối không phải ví Ethereum/EVM.',
    };
  }
  if (!addressMatches) {
    return {
      code: 'WALLET_MISMATCH', ready: false, addressMatches: false, chainMatches,
      message: 'Tài khoản MetaMask đang chọn không phải ví học viên đã được chốt trong hợp đồng.',
    };
  }
  if (!chainMatches) {
    return {
      code: 'WRONG_CHAIN', ready: false, addressMatches: true, chainMatches: false,
      message: `Ví đúng nhưng đang ở sai mạng. Hợp đồng yêu cầu chain ID ${expectedChainId ?? 'không xác định'}.`,
    };
  }
  return {
    code: 'READY', ready: true, addressMatches: true, chainMatches: true,
    message: 'Đúng ví học viên và đúng mạng của hợp đồng.',
  };
}

