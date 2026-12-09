import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Storage } from '@reown/appkit-react-native';
import { safeJsonParse, safeJsonStringify } from '@walletconnect/safe-json';

export const walletStorage: Storage = {
  async getKeys() {
    return [...await AsyncStorage.getAllKeys()];
  },
  async getEntries<T = unknown>() {
    const entries = await AsyncStorage.multiGet([...await AsyncStorage.getAllKeys()]);
    return entries.map(([key, value]) => [key, safeJsonParse(value || '') as T]);
  },
  async getItem<T = unknown>(key: string) {
    const value = await AsyncStorage.getItem(key);
    return value == null ? undefined : safeJsonParse(value) as T;
  },
  async setItem<T = unknown>(key: string, value: T) {
    await AsyncStorage.setItem(key, safeJsonStringify(value));
  },
  async removeItem(key: string) {
    await AsyncStorage.removeItem(key);
  },
};
