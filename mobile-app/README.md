# EduConnect Mobile

Expo/React Native client dùng chung API Gateway và dữ liệu backend với EduConnect Web. Mobile không có database riêng.

## Trạng thái hiện tại

- Auth/session native: đăng ký, OTP, đăng nhập, refresh token trong SecureStore, quên/đặt lại mật khẩu và chuyển vai trò.
- Hồ sơ cá nhân, hồ sơ xét duyệt Gia sư và đăng ký môn dạy.
- Tìm Gia sư, AI Tutor Matching và Community.
- Student read-only workspace triển khai local: tìm/chi tiết lớp, AI Class Matching, yêu cầu/lớp của tôi, lịch, sessions, materials và homework overview.
- `Lớp học của tôi` mặc định ưu tiên lớp đang học; tách lớp hoàn thành, yêu cầu tham gia, lịch sử và tất cả. Lớp đến giờ học được đẩy lên đầu với cảnh báo LIVE nhấp nháy theo cửa sổ 15 phút trước/10 phút sau giống Web.
- Đã bật native thu hồi yêu cầu `PENDING`, tự điểm danh/mở phòng học, nộp-thay-gỡ bài tập và đánh giá lớp bằng API thật; vẫn cần device smoke.
- Wallet Identity đã có source local: Reown AppKit/WalletConnect mở MetaMask, ký challenge `personal_sign`, backend xác minh/lưu ví, hiển thị đầy đủ hai địa chỉ và cảnh báo sai ví.
- Gửi yêu cầu học, ký EIP-712 và USDC escrow đã có source local với gate ví/chain/state và receipt recovery; cần Development Build + Sepolia test-token smoke trước khi coi là runtime complete. Dispute và OS push notification vẫn tạm hoãn.

## Kết nối VPS

Tạo `mobile-app/.env`:

```env
EXPO_PUBLIC_API_URL=https://educonnectiuh.duckdns.org
EXPO_PUBLIC_WEB_URL=https://educonnectiuh.duckdns.org
EXPO_PUBLIC_REOWN_PROJECT_ID=8cb9e1ffa64671cc0e67dec78579cc61
EXPO_PUBLIC_USDC_CONTRACT_ADDRESS=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238
```

`EXPO_PUBLIC_API_URL` phải là Gateway root, không thêm `/api`. WebSocket URL được suy ra tự động thành `wss://`. `EXPO_PUBLIC_USDC_CONTRACT_ADDRESS` là địa chỉ public của token USDC trên Sepolia dùng để đọc số dư; giao dịch thanh toán vẫn lấy token/Escrow từ snapshot bất biến của từng hợp đồng.

## Chạy và kiểm tra

```bash
npm install
npm run typecheck
npm test
npm run validate
npx expo start -c
```

Android emulator dùng phím `a` trong Expo CLI. Thiết bị thật phải truy cập được Internet và dùng tài khoản Student test khi kiểm tra các luồng ghi.

### Smoke MetaMask trên Android

Luồng quay lại `educonnect://` cần development/standalone build có package `vn.educonnect.mobile`; Expo Go chỉ dùng để kiểm tra UI/bundle, không phải bằng chứng nghiệm thu deep link MetaMask.

1. Cài MetaMask chính thức và đăng nhập một ví test.
2. Mở EduConnect build trên thiết bị, đăng nhập Student, vào **Tài khoản → Ví MetaMask**.
3. Bấm **Kết nối MetaMask**, xác nhận kết nối rồi quay lại EduConnect.
4. Kiểm tra địa chỉ public đang chọn, bấm **Xác minh và liên kết ví này**, sau đó ký challenge trong MetaMask.
5. Xác nhận `/api/users/me` trả đúng `walletAddress`; thử sai tài khoản, từ chối ký, ngắt phiên và gỡ ví.

## Nguyên tắc an toàn

- Mobile chỉ gọi Gateway; không gọi trực tiếp service port hoặc PostgreSQL.
- REST là source of truth; WebSocket chỉ kích hoạt refetch.
- Không lưu access token lâu dài, không log refresh token/private key/dữ liệu nhạy cảm.
- Không nhập seed phrase/private key vào EduConnect; ứng dụng chỉ nhận địa chỉ public và chữ ký do MetaMask tạo.
- Các màn hình tổng hợp phải giữ error/partial state, không đổi lỗi thành dữ liệu rỗng hoặc số 0.
- Mutation phải refetch và đối chiếu lại trên Web trước khi coi là thành công.

Kế hoạch chi tiết: [`Plan/PLAN_MOBILE_STUDENT_PARITY.md`](../Plan/PLAN_MOBILE_STUDENT_PARITY.md).
