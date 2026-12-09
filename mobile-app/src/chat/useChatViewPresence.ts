import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { chatApi } from '../api/chat';

export function useChatViewPresence(enabled: boolean) {
  const clientId = useRef(`mobile-chat-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  useEffect(() => {
    if (!enabled) return;
    const update = (active: boolean) => { void chatApi.setViewActive(clientId.current, active).catch(() => {}); };
    update(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', state => update(state === 'active'));
    return () => { subscription.remove(); update(false); };
  }, [enabled]);
}
