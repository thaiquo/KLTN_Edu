import { Alert, Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { api } from '../api/client';
import { gatewayUrl } from '../config/runtime';

async function fetchPdf(agreementId: string) {
  const token = api.getToken();
  if (!token) throw new Error('Phiên đăng nhập không còn hợp lệ.');
  const name = `educonnect-contract-${agreementId}.pdf`;
  const localUri = `${FileSystem.cacheDirectory}${name}`;
  const result = await FileSystem.downloadAsync(
    `${gatewayUrl}/api/contracts/agreements/${encodeURIComponent(agreementId)}/document-artifact/download?format=pdf`,
    localUri,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (result.status < 200 || result.status >= 300) throw new Error(`Không thể tải PDF (HTTP ${result.status}).`);
  return { name, uri: result.uri };
}
export async function previewContractPdf(agreementId: string) {
  const file = await fetchPdf(agreementId);
  const uri = Platform.OS === 'android' ? await FileSystem.getContentUriAsync(file.uri) : file.uri;
  const supported = await Linking.canOpenURL(uri);
  if (!supported) throw new Error('Điện thoại chưa có ứng dụng mở PDF.');
  await Linking.openURL(uri);
}
export async function saveContractPdf(agreementId: string) {
  const file = await fetchPdf(agreementId);
  if (Platform.OS !== 'android') {
    const target = `${FileSystem.documentDirectory}${file.name}`;
    await FileSystem.copyAsync({ from: file.uri, to: target });
    Alert.alert('Đã tải hợp đồng', 'PDF đã được lưu trong vùng tài liệu của ứng dụng EduConnect.');
    return target;
  }
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) throw new Error('Bạn chưa chọn thư mục để lưu hợp đồng.');
  const target = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, file.name.replace(/\.pdf$/i, ''), 'application/pdf');
  const base64 = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
  await FileSystem.StorageAccessFramework.writeAsStringAsync(target, base64, { encoding: FileSystem.EncodingType.Base64 });
  Alert.alert('Đã tải hợp đồng', `Đã lưu ${file.name} vào thư mục bạn chọn.`);
  return target;
}

