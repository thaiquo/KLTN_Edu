import React from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/auth/AuthProvider';
import { QueryProvider } from '../src/query/QueryProvider';
import { WalletRoot } from '../src/wallet/WalletRoot';
import { WalletSessionBoundary } from '../src/wallet/WalletSessionBoundary';
import { NotificationProvider } from '../src/notifications/NotificationProvider';
import { AiChatWidget } from '../src/components/ai-chat/AiChatWidget';

export default function RootLayout() {
  return <SafeAreaProvider><WalletRoot><QueryProvider><AuthProvider><NotificationProvider><WalletSessionBoundary /><Stack screenOptions={{ headerShown: false }} /><AiChatWidget /></NotificationProvider></AuthProvider></QueryProvider></WalletRoot></SafeAreaProvider>;
}
