import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StoredAiChatMessage } from '../utils/aiChat';

const MAX_STORED_MESSAGES = 30;

export const aiChatHistory = {
  async load(key: string): Promise<StoredAiChatMessage[]> {
    try {
      const raw = await AsyncStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.messages) ? parsed.messages.slice(-MAX_STORED_MESSAGES) : [];
    } catch { return []; }
  },
  async save(key: string, messages: StoredAiChatMessage[]) {
    try { await AsyncStorage.setItem(key, JSON.stringify({ messages: messages.slice(-MAX_STORED_MESSAGES) })); }
    catch { /* Chat remains available in memory when device storage is unavailable. */ }
  },
};
