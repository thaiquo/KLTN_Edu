import '@walletconnect/react-native-compat';

import * as Clipboard from 'expo-clipboard';
import { createAppKit } from '@reown/appkit-react-native';
import { EthersAdapter } from '@reown/appkit-ethers-react-native';
import { sepolia } from 'viem/chains';
import { walletStorage } from './storage';

const projectId = process.env.EXPO_PUBLIC_REOWN_PROJECT_ID || '8cb9e1ffa64671cc0e67dec78579cc61';
// WalletGuide registry ID returned for MetaMask. Keeping the allowlist scoped to
// this ID makes the connect sheet offer MetaMask instead of unrelated wallets.
const metamaskWalletId = 'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96';

export const eduConnectAppKit = createAppKit({
  projectId,
  networks: [sepolia],
  defaultNetwork: sepolia,
  adapters: [new EthersAdapter()],
  storage: walletStorage,
  metadata: {
    name: 'EduConnect',
    description: 'Kết nối ví MetaMask với tài khoản EduConnect',
    url: 'https://educonnectiuh.duckdns.org',
    icons: ['https://educonnectiuh.duckdns.org/favicon.ico'],
    redirect: {
      native: 'educonnect://',
      universal: 'https://educonnectiuh.duckdns.org',
    },
  },
  includeWalletIds: [metamaskWalletId],
  features: { socials: false, swaps: false, onramp: false, showWallets: true },
  clipboardClient: { setString: async value => { await Clipboard.setStringAsync(value); } },
  themeMode: 'light',
  themeVariables: { accent: '#2463ae' },
  enableAnalytics: false,
  // Reown's warning logger is rendered as developer snackbars on a physical
  // device. Application-level errors are handled in WalletLinkCard instead.
  logger: 'error',
});
