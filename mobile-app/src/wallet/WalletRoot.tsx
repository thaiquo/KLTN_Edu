import React from 'react';
import { View } from 'react-native';
import { AppKit, AppKitProvider } from '@reown/appkit-react-native';
import { eduConnectAppKit } from './appKit';

export function WalletRoot({ children }: { children: React.ReactNode }) {
  return <AppKitProvider instance={eduConnectAppKit}>
    {children}
    <View pointerEvents="box-none" style={{ position: 'absolute', width: '100%', height: '100%' }}>
      <AppKit />
    </View>
  </AppKitProvider>;
}
