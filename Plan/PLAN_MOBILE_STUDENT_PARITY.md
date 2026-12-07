# Kế hoạch phát triển EduConnect Mobile — Trọng tâm Học viên (Student Parity)

> Ngày lập kế hoạch: **2026-12-07**
> Phạm vi: `mobile-app` (Expo `^57.0.30`, React Native `0.86.3`, `expo-router ~57.0.28`, React `19.2.3`, TypeScript `~6.0.3`).
> Đối chiếu nguồn chuẩn: `frontend-web` và các backend services qua `api-gateway` (`8080`).

> Quyết định ưu tiên ngày **2026-12-07**: làm **Student Mobile trước**, lấy dữ liệu thật từ
> `https://educonnectiuh.duckdns.org`, hoàn thành các màn hình **đọc/hiển thị dữ liệu trước** rồi mới bật
> từng thao tác ghi. Giai đoạn đầu không sửa Web, không sửa backend, không tạo migration và không truy cập
> database trực tiếp.

## 0. Kết luận audit và thứ tự thực hiện bắt buộc

### 0.1. Trạng thái môi trường đã kiểm tra

- `mobile-app/.env` và `.env.example` đã trỏ `https://educonnectiuh.duckdns.org`.
- Runtime mobile đã tự suy ra WebSocket URL từ `EXPO_PUBLIC_API_URL`; API dùng HTTPS thì WebSocket tự thành `wss://`.
- Kiểm tra GET trực tiếp ngày 2026-12-07:
  - `https://educonnectiuh.duckdns.org/healthz` trả `ok`.
  - `GET /api/learning/public/classes?page=0&size=2` trả dữ liệu production, tại thời điểm audit có lớp công khai ID `51`.
  - `GET /api/learning/public/classes/51` và route share UUID của lớp này đều trả HTTP `200`.
- Mobile hiện có Auth/Profile/Tutor onboarding/Tutor search/AI Tutor Matching/Community, nền WebSocket và Student Learning workspace read-only native.
- Baseline local sau triển khai: `npm run typecheck` PASS; 20 unit tests PASS; Expo Doctor 17/17 PASS;
  Android Expo export/Hermes bundle PASS.

### 0.4. Tiến độ triển khai source

| Milestone | Trạng thái | Bằng chứng hiện tại |
| --- | --- | --- |
| M0 | IMPLEMENTED LOCALLY | VPS env, TanStack Query, Node 20-compatible test runner, typecheck/test/doctor/export PASS. |
| M4 | IMPLEMENTED LOCALLY | Native class list/filter/detail/share, AI Class Matching; live public list/detail/share APIs verified. |
| M5 | IMPLEMENTED LOCALLY, RUNTIME PENDING | Learning Hub, requests/classes, schedule, sessions/materials and homework read-only. Cần Student credential/device để đối chiếu authenticated production data. |
| M6 | PARTIAL LOCALLY, RUNTIME PENDING | Đã bật thu hồi đúng yêu cầu `PENDING`, confirm và refetch request/schedule; enroll/check-in/homework/review chưa bật. |
| M7–M8 | NOT STARTED | Chưa bật Bell/Chat UI hoặc tiện ích còn lại. |

### 0.2. Thứ tự ưu tiên đã chốt

1. **P0 — Kết nối VPS và khóa baseline kỹ thuật.**
2. **P1 — Student Read-only:** tìm lớp, chi tiết lớp, yêu cầu/lớp/lịch/bài tập/tài liệu chỉ đọc.
3. **P2 — Safe mutations:** gửi/hủy yêu cầu, điểm danh, nộp bài, đánh giá; chỉ dùng tài khoản test.
4. **P3 — Realtime:** Bell Notification và Chat.
5. **P4 — Tiện ích:** AI Chatbot, đổi mật khẩu và hoàn thiện deep link. AI Class Matching được làm sau class list cơ bản trong P1/M4 vì đây là read-like flow.
6. **Deferred:** hợp đồng ký số, ví, USDC escrow, dispute/termination on-chain và OS push notification.

Không được bắt đầu P2 chỉ vì UI P1 đã xuất hiện. P1 chỉ hoàn thành khi dữ liệu mobile đối chiếu khớp Web trên cùng tài khoản và có đủ loading/empty/error/partial/offline state.

### 0.3. Nguyên tắc không ảnh hưởng Web và backend

- Chỉ thêm/sửa dưới `mobile-app` trong P0–P4; `frontend-web` là nguồn tham chiếu, không phải nơi port code trực tiếp.
- Dùng đúng API Gateway hiện có; mobile không gọi service port `8081..8085` và không kết nối PostgreSQL.
- Không đổi response DTO, security rule, business rule hoặc migration để “chiều” UI mobile.
- Nếu phát hiện API production thiếu dữ liệu, ghi thành **API gap riêng**. Chỉ đề xuất backend additive sau khi có bằng chứng;
  không tự sửa backend trong milestone mobile.
- Mọi màn hình tổng hợp nhiều nguồn phải partial-source safe: Learning lỗi không được giả thành danh sách rỗng;
  Contract lỗi không được làm mất dữ liệu lớp Learning đã tải được.
- `EXPO_PUBLIC_*` là cấu hình public, không đặt JWT, refresh token, private key, RPC secret hoặc credential vào đó.

---

## 1. Bối cảnh, Mục tiêu & Ranh giới phạm vi

### 1.1. Hiện trạng xác thực từ source

**EduConnect Mobile là ứng dụng Expo/React Native dành chủ yếu cho Học viên và Gia sư, dùng chung API Gateway và dữ liệu backend với Web. Mobile đang ở trạng thái PARTIAL: Milestone M3 đã được triển khai ở mức source, nhưng chưa đạt feature parity với Web.**

Các phần đã có trong `mobile-app`:
- **Auth & Session**: Đăng ký Student/Tutor, xác minh email OTP, đăng nhập, quên/đặt lại mật khẩu; refresh token lưu bằng `expo-secure-store`, access token giữ trong bộ nhớ; chuyển vai trò `STUDENT`/`TUTOR` (`app/(auth)/*`, `src/auth/AuthProvider.tsx`, `src/api/client.ts`).
- **Profile**: Xem/chỉnh sửa hồ sơ cá nhân, chọn tỉnh/xã, tải ảnh đại diện (`app/(app)/profile.tsx`, `app/(app)/profile-edit.tsx`).
- **Tutor M1–M3**: Nộp hồ sơ xét duyệt gia sư, tải giấy tờ, đăng ký môn dạy (`tutor-onboarding.tsx`, `management.tsx`, `teaching-registrations.tsx`).
- **Tìm gia sư & AI Matching**: Tìm kiếm/lọc/chi tiết/đánh giá gia sư (`app/tutors/*`, `src/api/m2.ts`); luồng AI Matching 3 bước `Analyze -> Ground -> Match` cho gia sư (`app/matching.tsx`).
- **Community**: Bảng tin (`ALL`, `FOLLOWING`, `TUTOR_POLL`, `STUDENT_FIND_TUTOR`, `TUTOR_CLASS_SHARE`, `TUTOR_ANNOUNCEMENT`, `SAVED`, `MINE`), tạo/sửa/đóng/xóa bài viết, bình chọn poll, bình luận, thích, lưu, theo dõi tác giả, AI rewrite (`app/community/*`, `src/api/community.ts`).
- **Realtime nền**: Đã có `RealtimeClient` kết nối WebSocket 3 kênh `learning`, `notifications`, `chat` với tự động reconnect khi app quay lại foreground (`src/realtime/RealtimeClient.ts`).

### 1.2. Mục tiêu của kế hoạch này

1. Tập trung **100% vào trải nghiệm Học viên (Student)**. Mục tiêu gần nhất là **read parity** với Web;
   write parity chỉ mở theo từng capability sau khi read parity được nghiệm thu.
2. Tái sử dụng hoàn toàn API Gateway & backend đã deploy/đang chạy (`api-gateway` + `account-service`, `learning-service`, `notification-service`, `ai-service`, `contract-service` read-only). Không tạo database riêng cho mobile.
3. Giữ luồng code gọn, theo từng chặng (`M0` → `M8`), mỗi chặng có typecheck, unit test, device smoke
   và đối chiếu dữ liệu VPS/Web rõ ràng.

### 1.3. Phần TẠM HOÃN (Deferred Scope — chưa làm ở đợt này)

Theo xác nhận phạm vi hiện tại, **tạm hoãn các luồng Web3 / MetaMask Mobile / ký & thanh toán on-chain**:
- Liên kết ví MetaMask trên Mobile (`wallet/challenge`, `PUT /api/users/me/wallet`) và màn hình Ví (`/student/wallet`).
- Ký hợp đồng EIP-712 trên Mobile và nạp USDC ký quỹ on-chain (`fundAgreement`, Reown AppKit / WalletConnect).
- Tạo & xử lý khiếu nại on-chain (`/student/complaints`, `DisputeManagementPanel`) và gửi đề xuất chấm dứt hợp đồng có gắn giao dịch/đối soát phức tạp.
- Chức năng cho Staff/Admin trên Mobile.

> [!IMPORTANT]
> **Ràng buộc backend cần lưu ý khi gửi yêu cầu tham gia lớp (`POST /api/learning/v1/classes/{classId}/enroll`)**:
> Theo `EnrollmentRequestService.java` (dòng 85–90), backend **bắt buộc** `studentDateOfBirth`, `studentAddress` và `studentWallet` (khớp `^0x[a-fA-F0-9]{40}$`) khi học viên gửi yêu cầu tham gia lớp.
> Vì chưa làm liên kết ví MetaMask trên Mobile ở đợt này:
> - Nếu tài khoản Học viên **đã có `user.walletAddress`** (từng liên kết trên Web), Mobile tự động lấy `user.walletAddress` để gửi yêu cầu tham gia lớp bình thường.
> - Nếu tài khoản **chưa có `walletAddress`**, Mobile kiểm tra hồ sơ trước khi gửi (`checkProfileCompletion`), cho phép điền ngay Họ tên / SĐT / Ngày sinh / Địa chỉ trong `profile-edit`, và hiển thị hướng dẫn rõ ràng cần liên kết ví MetaMask 1 lần trên Web (có nút mở trang `/profile` hoặc `/student/wallet` trên Web) trước khi đăng ký lớp.

---

## 2. Bảng đối chiếu Web vs Mobile cho Học viên (Gap Analysis)

| Nhóm chức năng | Đường dẫn Web | API Backend chuẩn | Trạng thái Mobile hiện tại | Mục tiêu trong kế hoạch |
| --- | --- | --- | --- | --- |
| **Tìm lớp & Chi tiết lớp** | `/classes`, `/classes/:classId`, `/share/classes/:publicShareId` | `/api/learning/public/classes`, `/api/learning/public/classes/{id}`, `/shared/{publicShareId}` | Đang mở link Web (`PublicExplore.tsx`) | **Read-only native trước** (M4) |
| **AI Matching Lớp học** | `AiClassSearchModal` trong `/classes` | `/api/ai/classes/analyze`, `/ground`, `/match` | Chưa có | **Read-like POST sau class list cơ bản** (M4) |
| **Gửi / Hủy yêu cầu học** | `PublicClassDetailModal`, `/my-classes` | `POST /api/learning/v1/classes/{id}/enroll`, `POST /api/learning/v1/enrollment-requests/{id}/cancel`, `GET .../my-requests` | Chưa có | **M5 chỉ đọc trạng thái; M6 mới mutation** |
| **Lớp học của tôi** | `/my-classes` (`StudentMyClassesPage`) | `GET /api/learning/student/classes`, `GET /api/learning/classes/{id}/sessions`, `GET /api/contracts/agreements` (optional) | Chưa có | **Read-only native** (M5) |
| **Lịch học tuần & Buổi học** | `/my-schedule` (`StudentSchedulePage`) | `GET /api/learning/v1/student/schedule` | Chưa có | **Làm native đầy đủ** (M5) |
| **Tài liệu lớp & Giáo trình** | `ClassroomMaterialsSection` | `GET /api/learning/classes/{id}/materials`, `.../materials/{matId}/download-url`, `.../syllabus/download-url` | Chưa có | **Làm native đầy đủ** (M5) |
| **Tự điểm danh & Link phòng học** | `ClassSessionsTimeline` | `POST /api/learning/sessions/{id}/student-checkin`, `GET /api/learning/sessions/{id}/student-meeting-link` | Chưa có | **M5 đọc trạng thái; M6 mới check-in** |
| **Bài tập & Nộp bài** | `/my-homework` (`StudentHomeworkPage`) | `GET /api/learning/student/homework-overview`, `POST .../homework-submission-file`, `POST .../homework-submission`, `DELETE .../homework-submission`, download URLs | Chưa có | **M5 read-only; M6 submit/delete** |
| **Đánh giá lớp / gia sư** | `StudentMyClassesPage` (review card) | `GET/POST/PUT /api/learning/reviews/classes/{id}/my` | Chỉ mới xem review công khai của Tutor | **Làm native đầy đủ** (M6) |
| **Thông báo Bell** | `NotificationBell` trong `HomeHeader` | `GET /api/notifications`, `.../unread-count`, `PATCH .../read`, `PATCH .../read-all` + WS `notifications` | Mới có `RealtimeClient` nền | **Làm native đầy đủ** (M7) |
| **OS Push notification** | Chưa tương đương Web Bell | Chưa có device-token/push delivery flow được xác nhận | Chưa có | **Deferred; không gộp với Bell M7** |
| **Tin nhắn trực tiếp** | `/messages` (`MessagesView`) | `/api/chat/conversations*`, `/api/chat/messages`, `/attachments`, `/read` + WS `chat` + `PUT /api/notifications/chat-view-context` | Mới có `RealtimeClient` nền; nút ở `TutorDetail` hiện chữ "giai đoạn tiếp theo" | **Làm native đầy đủ** (M7) |
| **Follow Gia sư từ hồ sơ** | `PublicTutorProfilePage`, `PublicClassDetailModal` | `PUT/DELETE /api/community/tutors/{id}/follow`, follow status | Có API ở `community.ts`, nhưng nút ở `tutors/[id].tsx` đang là placeholder | **M4 resolve/hiển thị; M6 mới mutation** |
| **Trợ lý AI Chatbot** | `AiChatWidget` | `POST /api/ai/chat` | Chưa có | **Làm native ở M8** |
| **Đổi mật khẩu & Hoàn thiện Auth** | `/profile/password`, Turnstile | `PUT /api/users/me/password` | Chưa có màn hình đổi mật khẩu trong app; chưa có Turnstile native UI | **Đổi mật khẩu ở M8** (Turnstile khi deploy challenge) |
| **Hợp đồng / Ví / Khiếu nại on-chain** | `/contracts`, `/student/wallet`, `/student/complaints` | `/api/contracts/*`, `/api/users/me/wallet*` | Mới có `pendingOperation.ts` | **TẠM HOÃN sang Phase Web3 sau** (M9+) |

---

## 3. Kiến trúc điều hướng & Giao diện Học viên đề xuất trên Mobile

Hiện tại [AppShell.tsx](../mobile-app/src/components/AppShell.tsx) cho Học viên mới có 3 tab dưới (`Trang chủ`, `Khám phá`, `Tài khoản`). Để Học viên thao tác mượt như một app học tập thực thụ (không phải bấm lắt nhắt nhiều tầng), đề xuất nâng thanh bottom tab của role `STUDENT` lên **5 tab**:

1. **Trang chủ** (`/(app)`): Tóm tắt nhanh buổi học sắp tới hôm nay, bài tập cần làm, nút nhanh Tìm gia sư / Tìm lớp / AI Matching / Tin nhắn + icon **Chuông thông báo (badge chưa đọc)** và **Trợ lý AI** trên thanh top bar.
2. **Khám phá** (`/(app)/explore`): Tìm Gia sư, Tìm Lớp học, AI Matching (Gia sư & Lớp học), Bảng tin Cộng đồng (`Community`).
3. **Học tập** (`/(app)/learning`): hub gồm Yêu cầu học, Lớp của tôi, Lịch và Bài tập. Không nhồi toàn bộ chức năng vào một screen; mỗi card đi tới route con.
4. **Tin nhắn** (`/(app)/messages`): Danh sách hội thoại Student–Tutor kèm badge chưa đọc realtime.
5. **Tài khoản** (`/(app)/profile`): Hồ sơ cá nhân, Đổi mật khẩu, Chuyển sang Gia sư (nếu đủ điều kiện), Trạng thái hợp đồng (read-only), Đăng xuất.

### 3.1. Kiến trúc dữ liệu mobile

```text
Screen/Route
   -> query hook (loading/error/cache/refetch)
      -> typed API module
         -> ApiClient (Bearer + refresh + timeout)
            -> https://educonnectiuh.duckdns.org (Gateway)
```

- DTO bám response production; domain adapter chuẩn hóa page wrapper, status, ngày/giờ và tiền. Không rải mapping tùy ý trong JSX.
- Nên thêm TanStack Query cho React Native ở M0/M4 để quản lý query key, pagination, retry có kiểm soát và invalidation sau mutation. Không retry tự động `401/403/409/429`.
- Query key tối thiểu: `publicClasses`, `publicClass`, `myEnrollmentRequests`, `studentClasses`, `studentSchedule`, `studentHomework`, `notifications`, `conversations`, `messages`.
- REST là nguồn khôi phục trạng thái; WebSocket chỉ báo “có thay đổi” để invalidate/refetch, không coi một frame WS là toàn bộ source of truth.
- Ngày/giờ parse theo dữ liệu backend và timezone nghiệp vụ; không dùng `new Date()` rồi ngầm đổi ngày cho các chuỗi date-only.
- Tiền hiển thị theo currency/decimals do backend trả; không cộng chéo token/currency và không tự suy diễn USDC nếu payload không nói rõ.
- Mọi danh sách phải có: skeleton/loading, empty state đúng nghĩa, retry, pull-to-refresh, pagination/load-more, session-expired và partial-source state.
- Write action phải chống double tap, có busy state, confirm khi hủy/xóa và refetch từ server sau thành công.

### 3.2. Ranh giới UI “giống dữ liệu Web”, không sao chép Web

- Giữ cùng business status, validation, số liệu và thông báo lỗi quan trọng với Web.
- Thiết kế native theo Safe Area, bottom tab, pull-to-refresh, bottom sheet và document/image picker; không bê nguyên layout desktop vào màn hình nhỏ.
- Accessibility label cho icon/button, vùng chạm tối thiểu, Dynamic Type hợp lý và màu/badge không phải tín hiệu duy nhất.
- Android là thiết bị nghiệm thu đầu tiên; iOS/Expo Go smoke sau mỗi milestone có thay đổi native package.

---

## 4. Lộ trình triển khai chi tiết theo từng Milestone (M0 → M8)

### Milestone M0 — Kết nối VPS, API contract và baseline kiểm thử
*Mục tiêu: app chạy ổn với dữ liệu thật trước khi xây thêm màn hình.*

1. **Cấu hình local không commit** trong `mobile-app/.env`:
   ```env
   EXPO_PUBLIC_API_URL=https://educonnectiuh.duckdns.org
   EXPO_PUBLIC_WEB_URL=https://educonnectiuh.duckdns.org
   ```
   Sau khi đổi env phải chạy `npx expo start -c`; không thêm dấu `/api` và không thêm dấu `/` cuối URL.
2. **Giữ nguyên kiến trúc auth mobile**:
   - Access token chỉ ở memory; refresh token ở `expo-secure-store`.
   - Mobile dùng `Authorization: Bearer`, không port cookie/CSRF client của Web sang React Native.
   - Không log token, refresh token, thông tin ví hoặc payload hồ sơ cá nhân.
3. **Tạo API contract inventory** trong source/test, lấy field từ response thật thay vì dùng `any`:
   - Public: class list/detail/share, tutor detail, catalog.
   - Student: enrollment requests, student classes, schedule, homework overview.
   - Optional/partial: agreements, refunds, notifications, chat.
4. **Smoke GET-only trên VPS** bằng một Student test account:
   - Public class list/detail.
   - `/api/users/me`.
   - `my-requests`, `student/classes`, `student/schedule`, `student/homework-overview`.
   - Ghi fixture đã làm mờ dữ liệu nhạy cảm để test mapper; không snapshot access/refresh token.
5. **Khóa baseline chất lượng**:
   - Sửa test runner để chạy được trên Node version được dự án chốt; không để `npm test` fail vì CLI flag.
   - Bắt buộc PASS: `npm run typecheck`, `npm test`, `npx expo-doctor`.
   - Thêm error taxonomy cho `401`, `403`, `404`, `409`, `429`, timeout, offline và `5xx`.

**Tiêu chí xong M0**: đăng nhập Student test trên thiết bị/emulator, refresh session hoạt động, các GET Student trả dữ liệu/empty đúng nghĩa, app không cần Docker/backend local và cả ba lệnh kiểm tra đều PASS.

### Milestone M4 — Tìm kiếm và Chi tiết Lớp native (read-only trước)
*Mục tiêu: Học viên không còn bị đẩy ra Web khi bấm "Tìm lớp" và xem được dữ liệu VPS đầy đủ. Chưa bật gửi/hủy yêu cầu ở milestone này.*

1. **API layer (`src/api/classes.ts`, `src/api/aiClass.ts`)**:
   - Đưa vào các endpoint public class: `getPublicClasses`, `getPublicClassById`, `getPublicClassByShareId`, `verifyJoinKey`.
   - Đưa vào `teachingCatalog` options (program types, education levels, categories, subjects) dùng cho bộ lọc lớp tương tự [ClassMarketplacePage.jsx](../frontend-web/src/pages/class/ClassMarketplacePage.jsx).
   - Đưa vào `aiClassSearchApi`: `analyze`, `ground`, `match` (`/api/ai/classes/*`).
   - Chỉ đưa các GET public/read-like vào bước đầu. `enrollClass` và `cancelEnrollmentRequest` được khai báo type nhưng chưa gắn nút UI cho tới M6.
2. **Màn hình Tìm lớp (`app/classes/index.tsx`)**:
   - Thanh tìm kiếm từ khóa, chip lọc nhanh (Chế độ Online/Trực tiếp, Mức học phí, Thứ trong tuần, Khung giờ, Còn chỗ), sắp xếp (`newest`, `soonest`, `price_asc`, `price_desc`, `rating_desc`), phân trang tải thêm.
   - Nút chuyển nhanh sang **AI Tìm lớp** (`app/classes/matching.tsx`).
3. **Màn hình Chi tiết lớp (`app/classes/[id].tsx` & `app/classes/shared/[publicShareId].tsx`)**:
   - Hiển thị đầy đủ: môn học, cấp độ, hình thức, địa chỉ (nếu Offline), lịch học lặp tuần, ngày khai giảng, sĩ số (`currentStudents/maxStudents`), tổng số buổi, học phí/buổi, thông tin gia sư + nút **Theo dõi / Đang theo dõi** (`communityApi.follow/unfollow`).
   - Hiển thị trạng thái yêu cầu hiện tại (`PENDING`, `ACCEPTED`, `ENROLLED`, `REJECTED`, `CANCELLED`, `EXPIRED`) nếu đã đăng nhập Student.
   - Hiển thị readiness nhưng **chưa mutation**: còn nhận học viên hay không, còn chỗ, hồ sơ thiếu gì, đã có ví hay chưa và có xung đột lịch hay không.
   - Với `INVITE_KEY`, chỉ hiển thị lớp cần mã; thao tác verify/gửi mã được bật cùng mutation ở M6.
   - Public class list production hiện không bảo đảm có `tutorUserId`; muốn Follow/Chat phải lấy Tutor detail bằng `tutorProfileId` rồi dùng `userId`, không dùng nhầm hai loại ID.
4. **AI Class Matching (`app/classes/matching.tsx`)**:
   - Port mô hình 3 bước `Analyze -> Ground -> Match` giống [app/matching.tsx](../mobile-app/app/matching.tsx) nhưng dùng `/api/ai/classes/*` và render thẻ lớp học có điểm phù hợp + lý do match/mismatch.
5. **Hoàn thiện điều hướng còn sót ở M3**:
   - Cập nhật [PublicExplore.tsx](../mobile-app/src/components/PublicExplore.tsx): bấm `Tìm lớp` điều hướng `router.push('/classes')` thay vì `Linking.openURL`.
   - `Xem lớp công khai` của gia sư điều hướng native và lọc theo `tutorProfileId`. Nút Follow là mutation nên chỉ bật ở M6.

**Tiêu chí xong M4**: cùng một bộ lọc, Mobile hiển thị đúng lớp, chi tiết, lịch, học phí, sĩ số và trạng thái như Web; deep link lớp public hoạt động; không có business mutation từ các màn hình M4.

---

### Milestone M5 — Student Learning Hub read-only
*Mục tiêu: đọc và hiển thị đúng dữ liệu của `/my-classes`, `/my-schedule` và `/my-homework` trước khi cho phép thao tác ghi.*

1. **API đọc (`src/api/studentLearning.ts`)**:
   - `getMyEnrollmentRequests` (chưa nối `cancelEnrollmentRequest`).
   - `getStudentClasses`, `getStudentSchedule`, `getClassroomSessions` (`/api/learning/classes/{id}/sessions`).
   - `getStudentHomeworkOverview` để dựng danh sách/badge bài tập chỉ đọc ngay trong M5.
   - `getClassroomMaterials`, `getClassroomMaterialDownloadUrl`, `getSyllabusDownloadUrl`.
   - `listAgreements` và `listRefunds` là nguồn **optional/read-only**. Dùng `Promise.allSettled`; Contract lỗi thì badge tài chính hiện “Tạm thời chưa tải được”, dữ liệu lớp Learning vẫn hiển thị.
   - Chưa phụ thuộc WebSocket để load lần đầu; pull-to-refresh và reload khi app foreground phải hoạt động trước.
2. **Màn hình Lớp học & Yêu cầu của tôi (`app/(app)/my-classes/index.tsx` & `app/(app)/my-classes/[classId].tsx`)**:
   - Mặc định mở `Đang học (ENROLLED)`; thứ tự lọc: `Đang học`, `Đã hoàn thành`, `Yêu cầu tham gia`, `Lịch sử`, và `Tất cả` sau cùng.
   - `Yêu cầu tham gia` giữ được các đơn `PENDING` / `ACCEPTED` và lịch sử đơn `REJECTED` / `CANCELLED` / `EXPIRED`; không trộn chúng thành lớp đang học.
   - Dùng session thật từ Student Schedule để phát hiện LIVE theo rule Web: mở sớm 15 phút, giữ cảnh báo 10 phút sau giờ kết thúc; lớp LIVE có banner/card nhấp nháy và luôn được đẩy lên đầu, sau đó đến buổi gần nhất.
   - Với đơn `PENDING`: hiển thị trạng thái/thời gian gửi và nút **Thu hồi yêu cầu** có confirm; sau thành công refetch request/schedule. `LOCKED + PENDING` được cảnh báo là không còn khả năng duyệt nhưng vẫn cho Student tự thu hồi dữ liệu legacy/race.
   - Với đơn `ACCEPTED`: hiển thị rõ trạng thái *"Gia sư đã chấp nhận — cần ký hợp đồng & nạp cọc trên Web để kích hoạt lớp"* (vì Web3 trên mobile đang tạm hoãn).
   - Trong chi tiết lớp:
     - Thông tin tổng quan lớp, tiến độ buổi học, trạng thái mở khóa phòng học và trạng thái hợp đồng/trial (read-only).
     - Tab **Buổi học** (timeline buổi `SCHEDULED` / `IN_PROGRESS` / `COMPLETED` / `CANCELLED`).
     - Tab **Tài liệu & Giáo trình**: xem và mở/tải file qua signed download URL (`expo-linking` / `expo-file-system`).
3. **Màn hình Lịch học của tôi (`app/(app)/schedule.tsx`)**:
   - 3 chế độ xem giống [StudentSchedulePage.jsx](../frontend-web/src/pages/student/StudentSchedulePage.jsx):
     - **Lịch tuần**: chuyển tuần trước / tuần hiện tại / tuần sau, hiển thị các buổi theo từng ngày T2–CN.
     - **Lịch cố định**: các khung giờ lặp tuần đang `ENROLLED` lẫn đang giữ chỗ `PENDING`/`ACCEPTED` (có badge phân biệt rõ, không lộ link phòng trước khi `ENROLLED`).
     - **Tất cả buổi học**: danh sách lịch sử toàn bộ các buổi kể cả buổi cũ của lớp đã kết thúc/hủy.
   - Bấm vào 1 buổi mở bottom sheet / modal xem nhanh chi tiết và điều hướng tới lớp học đó.

4. **Preview Bài tập chỉ đọc**:
   - Danh sách theo lớp/trạng thái, hạn nộp, trạng thái khóa do chưa điểm danh, file đề, bài đã nộp, điểm và nhận xét.
   - Chưa hiển thị nút nộp/gỡ/thay file ở M5.

**Tiêu chí xong M5**: Mobile và Web trên cùng Student test có cùng số yêu cầu, lớp, recurring schedules, sessions và homework; mở được material/syllabus signed URL; refresh/empty/error/partial state đều được kiểm tra; chưa phát sinh mutation.

---

### Milestone M6 — Buổi học, Tự điểm danh, Bài tập & Đánh giá khóa học
*Mục tiêu: Học viên thực hiện toàn bộ quy trình học hằng ngày ngay trên điện thoại (đúng các rule nghiệp vụ của EduConnect).*

1. **Write gate và thao tác tham gia lớp**:
   - Chỉ bật bằng feature flag local/dev trước; dùng Student test trên VPS.
   - Gửi yêu cầu học sau khi kiểm tra role, trạng thái lớp, chỗ trống, profile, ví và schedule conflict; backend `409` luôn là quyết định cuối cùng.
   - Với `INVITE_KEY`, gọi `/verify-key` trước rồi mới gửi `joinKey` trong payload enroll.
   - Cho phép hủy đúng đơn `PENDING`; luôn có confirm dialog và refresh lại requests/schedule sau thành công.
   - Nếu chưa có ví, không giả lập địa chỉ và không lưu private key: mở đúng trang Web để người dùng liên kết ví.
   - Bật Follow/Unfollow Tutor sau khi đã phân biệt đúng `tutorProfileId` và `tutorUserId`.
2. **Tự điểm danh & Gate phòng học**:
   - Tích hợp trong chi tiết lớp (`my-classes/[classId].tsx`) và màn hình buổi học (`sessions/[sessionId].tsx`):
     - Nút **Tự điểm danh** gọi `POST /api/learning/sessions/{sessionId}/student-checkin` khi đúng ngày và khung giờ buổi học.
     - Sau khi `myCheckedIn === true`, gọi `GET /api/learning/sessions/{sessionId}/student-meeting-link` để mở khóa hiển thị link phòng học (bấm để mở Meet/Zoom hoặc copy link) và mở khóa nội dung/file bài tập của buổi.
     - Hiển thị rõ outcome buổi học sau khi kết thúc (`BOTH_PRESENT`, `STUDENT_ABSENT_TUTOR_PRESENT`, `TUTOR_ABSENT`).
3. **Trung tâm Bài tập của tôi (`app/(app)/homework.tsx`)**:
   - Port đầy đủ [StudentHomeworkPage.jsx](../frontend-web/src/pages/student/StudentHomeworkPage.jsx):
     - Gọi `GET /api/learning/student/homework-overview`.
     - Lọc theo **Lớp học**, **Trạng thái** (Chưa nộp, Đã nộp, Đã chấm, Quá hạn, Chưa điểm danh để mở khóa), tìm kiếm từ khóa.
     - Hiển thị badge đếm ngược hạn nộp (`Còn X ngày/giờ`, `Sắp hết hạn`, `Đã quá hạn`, `Đã nộp muộn`).
     - Tải file đề bài & tài liệu buổi học (`getSessionFileDownloadUrl`).
     - **Nộp bài tập**:
       - Chọn file từ thiết bị qua `expo-document-picker` hoặc `expo-image-picker` (đã cài sẵn trong `package.json`), nhập ghi chú/nội dung bài làm, upload lên `POST /api/learning/sessions/{sessionId}/homework-submission-file` (hoặc `homework-submission` nếu chỉ text/link).
       - Cho phép **Gỡ / Thay thế bài nộp** (`DELETE /api/learning/sessions/{sessionId}/homework-submission`) khi còn trong hạn nộp.
     - Xem điểm (`myGradeScore`), nhận xét của gia sư (`myTutorFeedback`) và tải lại file đã nộp.
4. **Đánh giá lớp học / Gia sư**:
   - Kiểm tra trạng thái đánh giá qua `GET /api/learning/reviews/classes/{classRoomId}/my`.
   - Khi backend cho phép đánh giá (lớp `COMPLETED` và có ít nhất 1 buổi `BOTH_PRESENT`), hiển thị form đánh giá 1–5 sao + nhận xét (`POST`/`PUT /api/learning/reviews/classes/{classRoomId}/my`).

**Tiêu chí xong M6**: mỗi mutation được smoke bằng tài khoản test và được đối chiếu lại trên Web; lỗi `409/422/429` giữ nguyên message nghiệp vụ; không mutation nào được coi thành công chỉ vì Mobile cập nhật optimistic UI.

---

### Milestone M7 — Thông báo (Bell) & Nhắn tin trực tiếp Student–Tutor
*Mục tiêu: Tận dụng `RealtimeClient.ts` đã có sẵn để đưa Bell Notifications và Human Chat lên giao diện thật.*

> M7 là **in-app realtime khi app đang foreground**. Đây chưa phải push notification của hệ điều hành khi app bị đóng;
> OS push cần Expo Notifications/device token và backend delivery additive, được tách khỏi kế hoạch hiện tại để không mở rộng backend ngoài phạm vi.

1. **Trung tâm Thông báo (`src/api/notifications.ts`, `app/(app)/notifications.tsx`)**:
   - Component icon Chuông + badge đếm số chưa đọc (`GET /api/notifications/unread-count`) đặt trên header của `AppShell` khi đã đăng nhập.
   - Màn hình danh sách thông báo phân trang (`GET /api/notifications`), lọc chưa đọc/tất cả, bấm từng dòng đánh dấu đã đọc (`PATCH /api/notifications/{id}/read`), nút "Đọc tất cả" (`PATCH /api/notifications/read-all`).
   - Lắng nghe WebSocket kênh `notifications` để tăng badge và cập nhật danh sách tức thì.
   - Điều hướng thông minh khi bấm vào thông báo (nhảy tới lớp học, bài tập, bài viết Community hoặc hội thoại chat tương ứng).
2. **Nhắn tin trực tiếp (`src/api/chat.ts`, `app/(app)/messages/index.tsx`, `app/(app)/messages/[conversationId].tsx`)**:
   - Danh sách hội thoại (`GET /api/chat/conversations`) hiển thị avatar, tên đối phương, tin nhắn cuối, thời gian, badge chưa đọc.
   - Nút **Nhắn tin** từ Hồ sơ gia sư (`app/tutors/[id].tsx`) và Chi tiết lớp (`app/classes/[id].tsx`) gọi `POST /api/chat/conversations/direct` rồi mở thẳng phòng chat.
   - Phòng chat:
     - Tải lịch sử phân trang (`GET /api/chat/conversations/{id}/messages`), tự động đánh dấu đã đọc (`POST .../read`), đồng bộ trạng thái đang xem chat (`PUT /api/notifications/chat-view-context`) để tránh bắn Bell trùng khi đang mở đúng cuộc trò chuyện.
     - Gửi tin nhắn văn bản (`POST /api/chat/messages`, tối đa 3000 ký tự).
     - Gửi đính kèm 1–5 ảnh (JPG/PNG/WEBP ≤ 10 MB) hoặc 1 video (MP4/WEBM ≤ 40 MB) qua `expo-image-picker` + `POST /api/chat/conversations/{id}/attachments`.
     - Hiển thị thẻ chia sẻ `SHARED_RESOURCE` (`CLASS` hoặc `COMMUNITY_POST`) và bấm mở trực tiếp màn hình native tương ứng trên Mobile (`/classes/...` hoặc `/community/...`).
     - Nhận tin nhắn mới realtime qua kênh `chat` của `RealtimeClient`.

   - Reconnect/foreground recovery phải reload REST trước rồi mới tiếp tục nhận WS để không mất event trong thời gian app ngủ.
   - Deep link từ notification dùng allowlist route/type; payload lạ chỉ mở Notification Center, không ghép route tùy ý.

**Tiêu chí xong M7**: Học viên nhận thông báo realtime trong app, bấm vào đúng màn hình; nhắn tin 2 chiều + gửi ảnh/video + mở thẻ chia sẻ đồng bộ với Web; unread count không tăng trùng sau reconnect.

---

### Milestone M8 — Trợ lý AI Chatbot, Đổi mật khẩu & Đồng bộ chất lượng
*Mục tiêu: Hoàn thiện các tiện ích còn lại cho Học viên, cập nhật tài liệu & kiểm thử.*

1. **AI Chatbot (`src/api/chatbot.ts`, `app/ai-chat.tsx`)**:
   - Kết nối `POST /api/ai/chat` (truyền `message`, `conversation`, `pageContext`), hỗ trợ gợi ý câu hỏi nhanh và điều hướng tới gia sư/lớp học được bot nhắc đến.
2. **Đổi mật khẩu (`app/(app)/change-password.tsx`)**:
   - Port [ChangePasswordPage.jsx](../frontend-web/src/pages/ChangePasswordPage.jsx) gọi `PUT /api/users/me/password`, sau khi đổi thành công thì clear session và yêu cầu đăng nhập lại giống Web.
   - Thêm lối vào từ [profile.tsx](<../mobile-app/app/(app)/profile.tsx>).
3. **Deep-link bài viết chia sẻ & Lớp chia sẻ**:
   - Bổ sung route xử lý `publicShareId` cho cả lớp học và bài viết Community khi người dùng mở link chia sẻ trên Mobile.
4. **Hoàn thiện chất lượng & Tài liệu**:
   - Test runner đã phải được sửa từ M0; M8 chỉ mở rộng coverage, không dồn nợ baseline đến cuối dự án.
   - Bổ sung unit test cho các utils mới (`classFilters`, `scheduleConflict`, `homeworkStatus`, `chatValidation`).
   - Cập nhật [mobile-app/README.md](../mobile-app/README.md), [docs/PROJECT.md](../docs/PROJECT.md), và [docs/IMPLEMENTATION_STATUS.md](../docs/IMPLEMENTATION_STATUS.md) theo đúng trạng thái thực tế sau từng milestone.

---

### Milestone M9+ — (Tạm hoãn) Hợp đồng điện tử, MetaMask Mobile, USDC Escrow & Khiếu nại
*Sẽ tách thành kế hoạch riêng khi chuyển sang giai đoạn Web3 trên Mobile:*
- Liên kết ví qua Reown AppKit / WalletConnect cho React Native.
- Xem hợp đồng PDF/văn bản đầy đủ, ký EIP-712, gọi `approve` USDC & `fundAgreement` trên Sepolia (hoàn thiện `src/wallet/pendingOperation.ts`).
- Màn hình Ví (`/student/wallet`), lịch sử settlement/refund, gửi khiếu nại có đính kèm evidence và đề xuất chấm dứt hợp đồng / opt-out cooling-off trial.

---

## 5. Cấu trúc file dự kiến thêm/sửa trong `mobile-app`

```text
mobile-app/
├── app/
│   ├── classes/
│   │   ├── index.tsx                 # M4: Tìm lớp công khai + bộ lọc
│   │   ├── matching.tsx              # M4: AI Class Matching (Analyze -> Ground -> Match)
│   │   ├── [id].tsx                  # M4 read-only; M6 mới bật gửi yêu cầu
│   │   └── shared/[publicShareId].tsx# M4: Xem lớp qua link chia sẻ UUID
│   ├── ai-chat.tsx                   # M8: Trợ lý AI Chatbot
│   └── (app)/
│       ├── learning.tsx              # M5: Student Learning Hub
│       ├── my-classes/
│       │   ├── index.tsx             # M5: Lớp học & Yêu cầu của tôi
│       │   └── [classId].tsx         # M5-M6: Chi tiết lớp, buổi học, điểm danh, tài liệu, đánh giá
│       ├── schedule.tsx              # M5: Lịch học tuần / cố định / tất cả buổi
│       ├── homework.tsx              # M5 read-only; M6 mới bật nộp/gỡ file
│       ├── notifications.tsx         # M7: Trung tâm thông báo Bell
│       ├── messages/
│       │   ├── index.tsx             # M7: Danh sách hội thoại
│       │   └── [conversationId].tsx  # M7: Phòng chat realtime + ảnh/video/share cards
│       └── change-password.tsx       # M8: Đổi mật khẩu
└── src/
    ├── api/
    │   ├── publicClasses.ts          # M4: list/detail/share/catalog
    │   ├── aiClasses.ts              # M4: analyze/ground/match
    │   ├── studentLearning.ts        # M5-M6: requests/classes/schedule/sessions/materials
    │   ├── studentHomework.ts        # M5-M6: overview/submission/download
    │   ├── reviews.ts                # M6: my class review
    │   ├── notifications.ts          # M7: Notification REST API
    │   ├── chat.ts                   # M7: Chat REST API + multipart attachment
    │   └── chatbot.ts                # M8: AI Chat API
    ├── components/
    │   ├── classes/                  # M4-M6: ClassCard, ClassFilters, SessionTimeline, MaterialList, HomeworkModal
    │   ├── chat/                     # M7: ConversationRow, MessageBubble, SharedResourceCard
    │   └── notifications/            # M7: NotificationBellButton
    ├── queries/                       # Query keys/hooks/invalidation; WS chỉ invalidate
    ├── types/                         # DTO và domain model tách khỏi JSX
    └── utils/
        ├── schedule.ts               # Port scheduleUtils.js (conflict check, slot formatting, live check)
        └── homework.ts               # Countdown badge, submission validation
```

---

## 6. Quy trình thực hiện chuẩn cho từng chặng

1. **Môi trường chạy test**:
   - P0–P1 mặc định trỏ VPS và chỉ đọc business data. Không cần Docker hoặc sáu service local.
   - P2 mutation dùng tài khoản/lớp test có thể nhận diện rõ; không dùng tài khoản người dùng thật.
   - Chỉ chuyển localhost khi có API gap đã được xác nhận và có task backend riêng.
2. **Đối chiếu code Web trước khi code màn hình Mobile**:
   - Không tự đoán payload/rule; đọc trực tiếp file nguồn tương ứng ở `frontend-web/src/api/*` và `frontend-web/src/pages/*` để giữ nguyên validation, trạng thái và thông báo lỗi tiếng Việt thống nhất.
   - Sau đó kiểm tra controller/service liên quan và response thật trên VPS; Web source có thể mới hơn release đang deploy.
3. **Kiểm tra sau mỗi milestone**:
   - Chạy `npm run typecheck` trong `mobile-app` (bắt buộc 0 lỗi).
   - Chạy `npm test` và `npx expo-doctor` (bắt buộc PASS sau M0).
   - Smoke test thực tế bằng Expo Go / Android Emulator đối chiếu dữ liệu hiển thị khớp với `frontend-web`.
   - Test tối thiểu: loading, empty, populated, offline, timeout, 401 refresh/session lost, 403 role mismatch, 409 conflict, partial source và pull-to-refresh.
   - Cập nhật trạng thái hoàn thành vào tài liệu và commit lên nhánh `feature/quocthai`.
4. **Quy tắc nghiệm thu dữ liệu**:
   - Dùng cùng một Student và cùng thời điểm kiểm tra trên Web/Mobile.
   - So số lượng trước, rồi kiểm tra 2–3 bản ghi cụ thể: ID, status, title, lịch, hạn nộp, điểm và unread count.
   - Không coi `catch(() => [])` là empty state hợp lệ. Phải giữ error/partial metadata.
   - Với mutation, xác nhận lại bằng GET và nhìn thấy kết quả trên Web; không dựa vào state local.
5. **Quy tắc triển khai**:
   - Mỗi milestone là một thay đổi nhỏ có thể review; không gom toàn bộ Student parity vào một PR lớn.
   - Không đánh dấu `IMPLEMENTED` nếu mới có route/component nhưng chưa gọi API thật và chưa có smoke trên thiết bị.
   - Không cập nhật `docs/IMPLEMENTATION_STATUS.md` thành deployed nếu chưa có bằng chứng build/runtime tương ứng.

---

## 7. Checklist triển khai theo thứ tự thực tế

| Thứ tự | Gói công việc | Loại dữ liệu | Ảnh hưởng Web/backend | Điều kiện đi tiếp |
| ---: | --- | --- | --- | --- |
| 1 | M0 env VPS + test baseline + query provider | Auth + GET | Không | Login/refresh/GET smoke PASS |
| 2 | M4 class list + filter + detail + share route | Public GET | Không | Mobile đối chiếu đúng lớp #51 và dữ liệu Web |
| 3 | M5 Learning Hub + requests/classes/schedule | Student GET | Không | Count/status/session khớp Web |
| 4 | M5 materials + homework read-only | Student GET + signed URL | Không | Mở/tải được file, locked state đúng |
| 5 | M6 enroll/cancel/follow | POST/PUT/DELETE | Ghi production bằng account test | GET lại và Web thấy đúng kết quả |
| 6 | M6 check-in/homework/review | POST/PUT/DELETE | Ghi production bằng account test | Business gate và file lifecycle PASS |
| 7 | M7 Bell + Chat REST | GET/PATCH/POST | Ghi read-state/chat bằng account test | Đồng bộ Web, không duplicate |
| 8 | M7 WebSocket recovery | Realtime | Không đổi backend | Foreground/reconnect/refetch PASS |
| 9 | M8 AI/chatbot/password/deep link | Mixed | Account test | Device smoke + tài liệu cập nhật |

**Điểm dừng an toàn đầu tiên nên giao:** hoàn tất hàng 1–4. Lúc đó Mobile đã hiển thị gần như toàn bộ dữ liệu Học viên cần xem từ VPS nhưng chưa làm thay đổi nghiệp vụ, lớp, hợp đồng hoặc thanh toán.

## 8. Các rủi ro đã biết cần theo dõi

- Native Turnstile UI chưa có; sau ngưỡng login failure, tài khoản có thể cần challenge mà app chưa giải được. M0 dùng credential test đúng và ghi riêng task hoàn thiện challenge, không retry mật khẩu liên tục.
- Public class list có `tutorProfileId` nhưng không nên giả định luôn có `tutorUserId`; Follow/Chat cần resolve Tutor detail trước.
- `StudentMyClassesPage` trên Web tổng hợp Learning + Contract + Termination. Mobile phải chịu được từng nguồn optional lỗi độc lập.
- Signed download URL có hạn; lấy URL ngay trước khi mở/tải và không cache lâu dài.
- React Native WebSocket header behavior phải smoke trên Android/iOS thực tế; Expo Web không đại diện cho native.
- In-app Bell/Chat realtime không thay thế OS push khi app bị kill.
- Local source có thể đi trước production release; mọi endpoint trong plan phải được live-smoke trước khi nối UI.
- `npm audit --omit=dev` hiện còn advisory transitive trong Expo Router/Expo CLI (`decode-uri-component`,
  `minimatch`, `cross-spawn`, `ws`, `terser`). Không chạy `npm audit fix --force` vì dry-run đề xuất đổi Expo
  Router 58 hoặc hạ Expo 52, phá baseline SDK 57; theo dõi và nâng theo bản vá tương thích chính thức.
