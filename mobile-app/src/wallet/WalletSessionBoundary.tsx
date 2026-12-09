import { useEffect, useRef } from 'react';
import { useAccount, useAppKit } from '@reown/appkit-react-native';
import { useAuth } from '../auth/AuthProvider';

export function WalletSessionBoundary() {
  const { user, restoring } = useAuth();
  const { isConnected } = useAccount();
  const { disconnect } = useAppKit();
  const previousUserId = useRef<number | null>(null);

  useEffect(() => {
    if (restoring) return;
    const previous = previousUserId.current;
    const next = user?.id ?? null;
    if (isConnected && previous != null && previous !== next) {
      void (async () => { try { await disconnect(); } catch { /* Session cleanup retries on the next connection. */ } })();
    }
    previousUserId.current = next;
  }, [disconnect, isConnected, restoring, user?.id]);

  return null;
}
