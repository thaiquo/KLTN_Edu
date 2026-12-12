import { useEffect, useRef } from 'react';
import { useAccount, useAppKit } from '@reown/appkit-react-native';
import { useAuth } from '../auth/AuthProvider';
import { shouldDisconnectWalletSession } from './sessionBoundary';

export function WalletSessionBoundary() {
  const { user, restoring } = useAuth();
  const { isConnected } = useAccount();
  const { disconnect } = useAppKit();
  const previousUserId = useRef<number | null | undefined>(undefined);

  useEffect(() => {
    if (restoring) return;
    const previous = previousUserId.current;
    const next = user?.id ?? null;
    if (shouldDisconnectWalletSession(previous, next, isConnected)) {
      void (async () => { try { await disconnect(); } catch { /* Session cleanup retries on the next connection. */ } })();
    }
    previousUserId.current = next;
  }, [disconnect, isConnected, restoring, user?.id]);

  return null;
}
