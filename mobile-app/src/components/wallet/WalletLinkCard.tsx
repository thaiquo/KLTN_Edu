import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useAccount, useAppKit, useProvider, useWalletInfo } from '@reown/appkit-react-native';
import { AlertTriangle, Copy, Link2, RefreshCw, ShieldCheck, Unlink, WalletCards } from 'lucide-react-native';
import { hexlify, toUtf8Bytes } from 'ethers';
import { walletApi } from '../../api/wallet';
import { useAuth } from '../../auth/AuthProvider';
import { base, themeForRole } from '../../theme/tokens';
import { eip155ChainReference, isEthereumAddress, sameWalletAddress, walletErrorMessage } from '../../wallet/identity';
import { EVM_NAMESPACE, SEPOLIA_CHAIN_ID } from '../../wallet/operationGuard';

export function WalletLinkCard() {
  const { user, refreshUser } = useAuth();
  const { open, disconnect } = useAppKit();
  const { address, chainId, isConnected, namespace } = useAccount();
  const { provider, providerType } = useProvider();
  const { walletInfo } = useWalletInfo();
  const [busy, setBusy] = useState<'connect' | 'save' | 'unlink' | 'disconnect' | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const linkedAddress = user?.walletAddress || null;
  const connectedAddress = isConnected && address ? address : null;
  const addressesMatch = sameWalletAddress(linkedAddress, connectedAddress);
  const numericChainId = chainId == null ? null : Number(String(chainId).split(':').at(-1));
  const isExpectedChain = numericChainId === SEPOLIA_CHAIN_ID;
  const theme = themeForRole(user?.activeRole);
  const chainLabel = String(chainId) === '11155111' ? 'Sepolia' : chainId ? `Chain ${chainId}` : 'Chưa xác định mạng';
  const walletLabel = walletInfo?.name || 'MetaMask';

  const status = useMemo(() => {
    if (!linkedAddress) return { color: '#8b5a15', background: '#fff6e6', text: 'Chưa liên kết ví với EduConnect' };
    if (!connectedAddress) return { color: '#2463ae', background: '#e8f1fb', text: 'Đã xác minh ví — MetaMask hiện chưa mở kết nối' };
    if (addressesMatch) return { color: base.success, background: '#e7f8f1', text: 'Ví MetaMask đang chọn khớp ví hồ sơ' };
    return { color: base.danger, background: '#fff0f2', text: 'Ví MetaMask đang chọn không khớp ví hồ sơ' };
  }, [addressesMatch, connectedAddress, linkedAddress]);

  async function signChallenge(targetAddress: string) {
    if (!provider || providerType !== EVM_NAMESPACE || namespace !== EVM_NAMESPACE) {
      throw new Error('Kết nối MetaMask EVM chưa sẵn sàng. Hãy ngắt và kết nối lại ví.');
    }
    if (!chainId) throw new Error('Không xác định được mạng đang kết nối.');
    const challenge = await walletApi.challenge(targetAddress);
    const signature = await provider.request<string>({
      method: 'personal_sign',
      params: [hexlify(toUtf8Bytes(challenge.message)), targetAddress],
    }, eip155ChainReference(chainId));
    if (!signature || typeof signature !== 'string') throw new Error('MetaMask không trả về chữ ký hợp lệ.');
    return { challenge, signature };
  }

  async function saveConnectedWallet() {
    setMessage(null);
    if (!connectedAddress || !isEthereumAddress(connectedAddress)) {
      setMessage({ type: 'error', text: 'Chưa nhận được địa chỉ Ethereum hợp lệ từ MetaMask.' });
      return;
    }
    if (linkedAddress && !addressesMatch) {
      setMessage({
        type: 'error',
        text: 'Không thể thay ví hồ sơ từ một phiên kết nối không khớp. Hãy ngắt phiên và chọn đúng tài khoản MetaMask đã liên kết.',
      });
      return;
    }
    setBusy('save');
    try {
      const { challenge, signature } = await signChallenge(connectedAddress);
      await walletApi.update(connectedAddress, challenge.challengeId, signature);
      await refreshUser();
      setMessage({ type: 'success', text: 'Đã xác minh và liên kết ví với tài khoản EduConnect.' });
    } catch (cause) {
      setMessage({ type: 'error', text: walletErrorMessage(cause) });
    } finally {
      setBusy(null);
    }
  }

  async function openWalletConnection() {
    setBusy('connect');
    setMessage(null);
    try {
      await open({ view: 'Connect' });
    } catch (cause) {
      setMessage({ type: 'error', text: walletErrorMessage(cause) });
    } finally {
      setBusy(null);
    }
  }

  async function reconnectCorrectWallet() {
    setBusy('connect');
    setMessage(null);
    try {
      await disconnect();
      await open({ view: 'Connect' });
      setMessage({
        type: 'success',
        text: `Trong MetaMask, hãy cấp quyền đúng tài khoản ${linkedAddress}. EduConnect sẽ tự kiểm tra lại địa chỉ public.`,
      });
    } catch (cause) {
      setMessage({ type: 'error', text: walletErrorMessage(cause) });
    } finally {
      setBusy(null);
    }
  }

  async function unlinkWallet() {
    setMessage(null);
    if (!linkedAddress || !connectedAddress || !addressesMatch) {
      setMessage({ type: 'error', text: 'Hãy kết nối đúng ví đang lưu trong hồ sơ trước khi gỡ liên kết.' });
      return;
    }
    setBusy('unlink');
    try {
      const { challenge, signature } = await signChallenge(linkedAddress);
      await walletApi.update(null, challenge.challengeId, signature);
      await refreshUser();
      setMessage({ type: 'success', text: 'Đã gỡ ví khỏi hồ sơ. Phiên MetaMask vẫn đang kết nối trên thiết bị.' });
    } catch (cause) {
      setMessage({ type: 'error', text: walletErrorMessage(cause) });
    } finally {
      setBusy(null);
    }
  }

  async function disconnectSession() {
    setBusy('disconnect');
    setMessage(null);
    try {
      await disconnect();
      setMessage({ type: 'success', text: 'Đã ngắt phiên MetaMask trên thiết bị. Ví đã xác minh trong hồ sơ không bị gỡ.' });
    } catch (cause) {
      setMessage({ type: 'error', text: walletErrorMessage(cause) });
    } finally {
      setBusy(null);
    }
  }

  async function copyAddress(value: string) {
    await Clipboard.setStringAsync(value);
    setMessage({ type: 'success', text: 'Đã sao chép địa chỉ ví public.' });
  }

  return <View style={styles.card}>
    <View style={styles.headingRow}><View style={[styles.icon, { backgroundColor: theme.primarySoft }]}><WalletCards size={21} color={theme.primary} /></View><View style={{ flex: 1 }}><Text style={styles.title}>Ví MetaMask</Text><Text style={styles.caption}>Xác minh quyền sở hữu ví để đăng ký lớp và dùng hợp đồng sau này.</Text></View></View>
    <View style={[styles.status, { backgroundColor: status.background }]}><ShieldCheck size={16} color={status.color} /><Text style={[styles.statusText, { color: status.color }]}>{status.text}</Text></View>
    <AddressBlock label="Ví public đã xác minh trong hồ sơ" value={linkedAddress} onCopy={copyAddress} />
    <AddressBlock label={`Ví đang chọn trong ${walletLabel}`} value={connectedAddress} detail={connectedAddress ? `${chainLabel} · ${walletLabel}` : undefined} onCopy={copyAddress} />
    {connectedAddress && linkedAddress && !addressesMatch ? <View style={styles.dangerNotice}><View style={styles.noticeTitle}><AlertTriangle size={17} color={base.danger} /><Text style={styles.dangerTitle}>Đang chọn sai tài khoản MetaMask</Text></View><Text style={styles.dangerText}>Không ký hợp đồng, không Approve USDC và không thanh toán bằng ví này. Đổi account trong MetaMask không tự thay ví hồ sơ và cũng không thay ví đã được chốt trong hợp đồng.</Text></View> : null}
    {connectedAddress && !isExpectedChain ? <View style={styles.chainNotice}><View style={styles.noticeTitle}><AlertTriangle size={17} color="#8b5a15" /><Text style={styles.chainTitle}>Sai mạng blockchain</Text></View><Text style={styles.chainText}>Ví đang ở {chainLabel}. Ký quỹ và thanh toán chỉ được mở khi đúng Sepolia (chain ID {SEPOLIA_CHAIN_ID}).</Text></View> : null}
    {message ? <View style={[styles.feedback, message.type === 'error' ? styles.feedbackError : styles.feedbackSuccess]}><Text style={message.type === 'error' ? styles.feedbackErrorText : styles.feedbackSuccessText}>{message.text}</Text></View> : null}
    {!connectedAddress ? <Pressable disabled={Boolean(busy)} onPress={() => void openWalletConnection()} style={[styles.primary, { backgroundColor: theme.primary }, busy && styles.disabled]}>{busy === 'connect' ? <ActivityIndicator color="#fff" /> : <Link2 size={17} color="#fff" />}<Text style={styles.primaryText}>Kết nối MetaMask</Text></Pressable> : <>
      {linkedAddress && !addressesMatch ? <Pressable disabled={Boolean(busy)} onPress={() => void reconnectCorrectWallet()} style={[styles.primary, { backgroundColor: base.danger }, busy && styles.disabled]}>{busy === 'connect' ? <ActivityIndicator color="#fff" /> : <RefreshCw size={17} color="#fff" />}<Text style={styles.primaryText}>Kết nối lại đúng ví hồ sơ</Text></Pressable> : <Pressable disabled={Boolean(busy) || addressesMatch} onPress={() => void saveConnectedWallet()} style={[styles.primary, { backgroundColor: theme.primary }, (busy || addressesMatch) && styles.disabled]}>{busy === 'save' ? <ActivityIndicator color="#fff" /> : <ShieldCheck size={17} color="#fff" />}<Text style={styles.primaryText}>{addressesMatch ? 'Ví đã được xác minh' : 'Xác minh và liên kết ví này'}</Text></Pressable>}
      <Pressable disabled={Boolean(busy)} onPress={() => void disconnectSession()} style={styles.secondary}>{busy === 'disconnect' ? <ActivityIndicator color={theme.primary} /> : <Unlink size={16} color={theme.primary} />}<Text style={[styles.secondaryText, { color: theme.primary }]}>Ngắt phiên MetaMask</Text></Pressable>
    </>}
    {linkedAddress ? <Pressable disabled={Boolean(busy)} onPress={() => Alert.alert('Gỡ ví khỏi hồ sơ?', 'Bạn phải kết nối đúng ví đã xác minh và ký xác nhận. Gỡ ví hồ sơ không thay đổi ví bất biến trong các hợp đồng đã tạo, không hủy hợp đồng và không hoàn tiền. Bạn vẫn cần giữ quyền truy cập ví cũ để xử lý hợp đồng đó.', [{ text: 'Hủy', style: 'cancel' }, { text: 'Ký xác nhận và gỡ', style: 'destructive', onPress: () => void unlinkWallet() }])} style={styles.unlinkProfile}>{busy === 'unlink' ? <ActivityIndicator color={base.danger} /> : <Text style={styles.unlinkText}>Gỡ ví khỏi hồ sơ EduConnect</Text>}</Pressable> : null}
    <Text style={styles.security}>Quyền “Connect” chỉ cho EduConnect đọc địa chỉ public và gửi yêu cầu ký. Mỗi chữ ký hoặc giao dịch vẫn phải được bạn xác nhận trong MetaMask. EduConnect không được tự chuyển tiền và không bao giờ yêu cầu seed phrase/private key.</Text>
  </View>;
}

function AddressBlock({ label, value, detail, onCopy }: { label: string; value: string | null; detail?: string; onCopy(value: string): Promise<void> }) {
  return <View style={styles.addressBlock}><Text style={styles.addressLabel}>{label}</Text>{value ? <><View style={styles.addressRow}><Text selectable style={styles.address}>{value}</Text><Pressable accessibilityLabel={`Sao chép ${label}`} onPress={() => void onCopy(value)} style={styles.copy}><Copy size={16} color="#2463ae" /></Pressable></View>{detail ? <Text style={styles.detail}>{detail}</Text> : null}</> : <Text style={styles.empty}>Chưa có địa chỉ</Text>}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 10, padding: 17, gap: 12 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 11 }, icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  title: { color: base.ink, fontSize: 17, fontWeight: '900' }, caption: { color: base.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 8 }, statusText: { flex: 1, fontSize: 12, fontWeight: '800', lineHeight: 17 },
  addressBlock: { borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 11 }, addressLabel: { color: base.muted, fontSize: 11, fontWeight: '700', marginBottom: 7 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, address: { color: base.ink, flex: 1, fontFamily: 'monospace', fontSize: 12, lineHeight: 18 }, copy: { padding: 7, borderRadius: 7, backgroundColor: '#e8f1fb' }, detail: { color: base.muted, fontSize: 11, marginTop: 7 }, empty: { color: base.muted, fontStyle: 'italic' },
  noticeTitle: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 5 },
  dangerNotice: { backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#efb7c0', borderRadius: 8, padding: 11 }, dangerTitle: { color: base.danger, fontSize: 12, fontWeight: '900' }, dangerText: { color: base.danger, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  chainNotice: { backgroundColor: '#fff6e6', borderWidth: 1, borderColor: '#edcf98', borderRadius: 8, padding: 11 }, chainTitle: { color: '#8b5a15', fontSize: 12, fontWeight: '900' }, chainText: { color: '#8b5a15', fontSize: 12, lineHeight: 18, fontWeight: '700' },
  feedback: { borderRadius: 8, padding: 10 }, feedbackError: { backgroundColor: '#fff0f2' }, feedbackSuccess: { backgroundColor: '#e7f8f1' }, feedbackErrorText: { color: base.danger, fontSize: 12, lineHeight: 18 }, feedbackSuccessText: { color: base.success, fontSize: 12, lineHeight: 18 },
  primary: { minHeight: 49, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13 }, primaryText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  secondary: { minHeight: 46, borderRadius: 8, borderWidth: 1, borderColor: base.line, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, secondaryText: { fontWeight: '800', fontSize: 12 }, disabled: { opacity: 0.55 },
  unlinkProfile: { minHeight: 42, alignItems: 'center', justifyContent: 'center' }, unlinkText: { color: base.danger, fontWeight: '800', fontSize: 12 },
  security: { color: base.muted, fontSize: 11, lineHeight: 17, borderTopWidth: 1, borderTopColor: base.line, paddingTop: 11 },
});
