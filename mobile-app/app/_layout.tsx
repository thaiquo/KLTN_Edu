import React from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/auth/AuthProvider';
import { QueryProvider } from '../src/query/QueryProvider';
import { WalletRoot } from '../src/wallet/WalletRoot';
import { WalletSessionBoundary } from '../src/wallet/WalletSessionBoundary';

export default function RootLayout() {
  return <SafeAreaProvider><WalletRoot><QueryProvider><AuthProvider><WalletSessionBoundary /><Stack screenOptions={{ headerShown: false }} /></AuthProvider></QueryProvider></WalletRoot></SafeAreaProvider>;
}
