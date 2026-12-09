import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '../api/client';

function shouldRetry(failureCount: number, error: Error) {
  if (failureCount >= 2) return false;
  if (error instanceof ApiError) {
    if ([401, 403, 404, 409, 422, 429].includes(error.status)) return false;
    return error.status <= 0 || error.status >= 500;
  }
  return true;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        retry: shouldRetry,
        refetchOnReconnect: true,
      },
      mutations: { retry: false },
    },
  }));

  useEffect(() => {
    const updateFocus = (state: string) => focusManager.setFocused(state === 'active');
    updateFocus(AppState.currentState);
    const subscription = AppState.addEventListener('change', updateFocus);
    return () => subscription.remove();
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
