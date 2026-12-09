import { api } from './client';
import type { UserProfile } from '../types/session';

export interface WalletChallenge {
  challengeId: string;
  message: string;
  expiresAt: string;
}

export const walletApi = {
  challenge: (walletAddress: string) => api.request<WalletChallenge>('/api/users/me/wallet/challenge', {
    method: 'POST', body: JSON.stringify({ walletAddress }),
  }),
  update: (walletAddress: string | null, challengeId: string, signature: string) => api.request<UserProfile>('/api/users/me/wallet', {
    method: 'PUT', body: JSON.stringify({ walletAddress, challengeId, signature }),
  }),
};
