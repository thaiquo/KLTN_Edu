export function shouldDisconnectWalletSession(
  previousUserId: number | null | undefined,
  nextUserId: number | null,
  isConnected: boolean,
) {
  return isConnected && previousUserId !== undefined && previousUserId !== nextUserId;
}
