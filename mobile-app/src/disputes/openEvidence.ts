import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { api } from '../api/client';
import { gatewayUrl } from '../config/runtime';

export async function openDisputeEvidence(disputeId: string, evidenceId: string, filename: string) {
  const token = api.getToken();
  if (!token) throw new Error('Phiên đăng nhập không còn hợp lệ.');
  const safeName = filename.replace(/[^A-Za-z0-9._-]/g, '_') || `evidence-${evidenceId}`;
  const localUri = `${FileSystem.cacheDirectory}educonnect-${evidenceId}-${safeName}`;
  const result = await FileSystem.downloadAsync(
    `${gatewayUrl}/api/contracts/disputes/${encodeURIComponent(disputeId)}/evidence/${encodeURIComponent(evidenceId)}/content`,
    localUri,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (result.status < 200 || result.status >= 300) throw new Error(`Không thể tải minh chứng (HTTP ${result.status}).`);
  const uri = Platform.OS === 'android' ? await FileSystem.getContentUriAsync(result.uri) : result.uri;
  if (!(await Linking.canOpenURL(uri))) throw new Error('Điện thoại chưa có ứng dụng phù hợp để mở file này.');
  await Linking.openURL(uri);
}
