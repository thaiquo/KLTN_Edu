const ethereumAddressPattern = /^0x[a-fA-F0-9]{40}$/;

export function isEthereumAddress(value?: string | null) {
  return ethereumAddressPattern.test(value || '');
}

export function sameWalletAddress(left?: string | null, right?: string | null) {
  return Boolean(left && right && left.toLowerCase() === right.toLowerCase());
}

export function eip155ChainReference(chainId: string | number) {
  const value = String(chainId);
  return value.startsWith('eip155:') ? value : `eip155:${value}`;
}

export function walletErrorMessage(cause: unknown) {
  const message = cause instanceof Error ? cause.message : '';
  if (/reject|denied|cancel|4001/i.test(message)) return 'Bạn đã từ chối hoặc đóng yêu cầu trong MetaMask.';
  if (/expired|already used/i.test(message)) return 'Yêu cầu xác minh đã hết hạn. Vui lòng ký lại.';
  return message || 'Không thể hoàn tất xác minh ví. Vui lòng thử lại.';
}
