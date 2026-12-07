# EduConnect Mobile

Expo/React Native client dùng chung API Gateway và dữ liệu backend với EduConnect Web. Mobile không có database riêng.

## Trạng thái hiện tại

- Auth/session native: đăng ký, OTP, đăng nhập, refresh token trong SecureStore, quên/đặt lại mật khẩu và chuyển vai trò.
- Hồ sơ cá nhân, hồ sơ xét duyệt Gia sư và đăng ký môn dạy.
- Tìm Gia sư, AI Tutor Matching và Community.
- Student read-only workspace triển khai local: tìm/chi tiết lớp, AI Class Matching, yêu cầu/lớp của tôi, lịch, sessions, materials và homework overview.
- `Lớp học của tôi` mặc định ưu tiên lớp đang học; tách lớp hoàn thành, yêu cầu tham gia, lịch sử và tất cả. Lớp đến giờ học được đẩy lên đầu với cảnh báo LIVE nhấp nháy theo cửa sổ 15 phút trước/10 phút sau giống Web.
- Đã bật native thu hồi yêu cầu `PENDING` với hộp xác nhận và refetch lịch; chưa bật enroll/check-in/homework/review.
- Web3/escrow/dispute và OS push notification chưa thuộc phạm vi hiện tại.

## Kết nối VPS

Tạo `mobile-app/.env`:

```env
EXPO_PUBLIC_API_URL=https://educonnectiuh.duckdns.org
EXPO_PUBLIC_WEB_URL=https://educonnectiuh.duckdns.org
```

`EXPO_PUBLIC_API_URL` phải là Gateway root, không thêm `/api`. WebSocket URL được suy ra tự động thành `wss://`.

## Chạy và kiểm tra

```bash
npm install
npm run typecheck
npm test
npm run validate
npx expo start -c
```

Android emulator dùng phím `a` trong Expo CLI. Thiết bị thật phải truy cập được Internet và dùng tài khoản Student test khi kiểm tra các luồng ghi.

## Nguyên tắc an toàn

- Mobile chỉ gọi Gateway; không gọi trực tiếp service port hoặc PostgreSQL.
- REST là source of truth; WebSocket chỉ kích hoạt refetch.
- Không lưu access token lâu dài, không log refresh token/private key/dữ liệu nhạy cảm.
- Các màn hình tổng hợp phải giữ error/partial state, không đổi lỗi thành dữ liệu rỗng hoặc số 0.
- Mutation phải refetch và đối chiếu lại trên Web trước khi coi là thành công.

Kế hoạch chi tiết: [`Plan/PLAN_MOBILE_STUDENT_PARITY.md`](../Plan/PLAN_MOBILE_STUDENT_PARITY.md).
