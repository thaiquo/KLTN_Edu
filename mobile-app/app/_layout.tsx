import React from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/auth/AuthProvider';
import { QueryProvider } from '../src/query/QueryProvider';

export default function RootLayout() {
  return <SafeAreaProvider><QueryProvider><AuthProvider><Stack screenOptions={{ headerShown: false }} /></AuthProvider></QueryProvider></SafeAreaProvider>;
}
