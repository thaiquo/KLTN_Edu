# Ghi chú phản biện: Đăng ký, đăng nhập và chống thử đăng nhập liên tục

> Phạm vi: luồng **Web** của EduConnect, đối chiếu source trên `feature/quocthai` ngày 14/12/2026. Mobile được nhắc riêng ở cuối. Đây là ghi chú đọc code, không phải bằng chứng production đang chạy. Các đường dẫn dưới đây tính từ thư mục chứa file này; nhấp vào tên file để mở source trong repository.

## 1. Bức tranh nghiệp vụ

| Thành phần | Vai trò trong luồng |
| --- | --- |
| Guest | Đăng ký Student hoặc Tutor, xác minh email rồi đăng nhập. Staff/Admin không tự đăng ký qua form này. |
| `frontend-web` | Thu thập và kiểm tra dữ liệu nhập, gọi API, hiện OTP/Turnstile/lỗi, giữ trạng thái người dùng. |
| `api-gateway` | Chuyển `/api/auth/**` tới Account Service và giới hạn request đăng nhập theo IP. |
| `account-service` | Sở hữu tài khoản, profile, role, OTP, mật khẩu, JWT, refresh session và bộ đếm sai mật khẩu theo email. |
| Redis | Lưu bộ đếm theo IP ở Gateway; bộ đếm sai theo email và khóa ngắn ở Account Service. |
| Cloudflare Turnstile | Cấp token thử thách trên Web; Account Service xác minh token phía server. |

Đường đi tổng quát: `Browser → API Gateway → Account Service → database/Redis`; khi cần thử thách, `Browser → Turnstile widget` và `Account Service → Cloudflare Siteverify`. Route Gateway: [application.properties](../../backend/api-gateway/src/main/resources/application.properties#L45).

## 2. Đăng ký tài khoản và xác minh email

### 2.1 Luồng chính

1. **Guest chọn Student hoặc Tutor và nhập biểu mẫu.** FE kiểm tra họ tên, định dạng email, mật khẩu từ 8 ký tự và xác nhận mật khẩu. FE chuẩn hóa email thành chữ thường khi gửi `POST /api/auth/register`. Xem [RegisterPage.jsx](../../frontend-web/src/pages/RegisterPage.jsx#L6), [auth.js](../../frontend-web/src/api/auth.js#L3).
2. **API nhận request và kiểm tra lại ở BE.** `@Valid RegisterRequest` kiểm tra dữ liệu; `AuthService.register` chuẩn hóa email, cắt khoảng trắng họ tên, kiểm tra mật khẩu xác nhận và dùng BCrypt để mã hóa mật khẩu. Kiểm tra FE chỉ để hỗ trợ trải nghiệm, không thay thế kiểm tra BE. Xem [AuthController.java](../../backend/account-service/src/main/java/iuh/fit/account_service/controller/AuthController.java#L38), [RegisterRequest.java](../../backend/account-service/src/main/java/iuh/fit/account_service/dto/auth/RegisterRequest.java#L10), [AuthService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L108), [SecurityConfig.java](../../backend/account-service/src/main/java/iuh/fit/account_service/config/SecurityConfig.java#L44).
3. **BE tạo dữ liệu theo vai trò.** User mới có `emailVerified=false`, trạng thái tài khoản `ACTIVE`. Student có `Student` + role `STUDENT`; Tutor có `Tutor` + role `TUTOR` + `TutorApplication=DRAFT`. `ACTIVE` ở đây là trạng thái tài khoản, không có nghĩa email đã xác minh hay Tutor đã được duyệt. Xem [AuthService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L139), [AuthService.java – tạo profile](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L159).
4. **BE tạo OTP và gửi email.** Mã gồm 6 chữ số; cấu hình mặc định hết hạn sau 5 phút, cooldown gửi lại 60 giây, `maxAttempts=5`. Tạo mã mới sẽ vô hiệu hóa mã cũ. Xem [OtpService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/OtpService.java#L94), [OtpProperties.java](../../backend/account-service/src/main/java/iuh/fit/account_service/config/OtpProperties.java#L10).
5. **FE chuyển sang màn hình OTP.** Người dùng gửi email + OTP qua `POST /api/auth/verify-email`. BE kiểm tra mã còn hiệu lực rồi đặt `emailVerified=true`; FE chuyển về trang đăng nhập. Xem [VerifyEmailPage.jsx](../../frontend-web/src/pages/VerifyEmailPage.jsx#L65), [AuthService.java – xác minh](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L200).

### 2.2 Nhánh cần nhớ khi phản biện

| Tình huống | Kết quả theo source |
| --- | --- |
| Email chưa tồn tại | Tạo một User chưa xác minh, profile/role theo lựa chọn, gửi OTP. |
| Email đã xác minh | `409`, email đã tồn tại; không tạo User thứ hai. |
| Email đã đăng ký nhưng chưa xác minh | Cập nhật họ tên, mật khẩu và bổ sung profile/role nếu cần; gửi OTP mới. Đây là tiếp tục đăng ký trên **cùng User**, không phải tài khoản thứ hai. |
| Đăng ký lại hoặc yêu cầu gửi OTP quá sớm | Cooldown BE trả `429`; vì `register` là giao dịch, thao tác cập nhật của lần đăng ký lại không hoàn tất khi exception làm rollback. |
| OTP sai/hết hạn | Không xác minh được email; người dùng có thể yêu cầu gửi lại sau cooldown. |

Ví dụ: lần đầu đăng ký `tanthinh@gmail.com` tên “Gia Cơ”, Student nhưng chưa xác minh. Đăng ký lại cùng email với tên “Tấn Thịnh” ngay trong 60 giây sẽ bị giới hạn gửi OTP. Sau cooldown, BE cập nhật **User cũ** bằng tên và mật khẩu của lần thứ hai, gửi mã mới và vô hiệu hóa mã cũ. Xem [AuthService.java – nhánh email tồn tại](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L117), [OtpService.java – cooldown](../../backend/account-service/src/main/java/iuh/fit/account_service/service/OtpService.java#L125).

**Điểm cần kiểm tra kỹ nếu được hỏi về giới hạn nhập sai OTP:** code có `maxAttempts=5`, tăng `attempts` rồi ném `InvalidOtpException`. `AuthService.verifyEmail` chạy trong `@Transactional`; exception này là `RuntimeException`, nên có nguy cơ bản cập nhật `attempts` bị rollback. Unit test của `OtpService` chưa chứng minh số lần sai được lưu qua các request/database transaction. Vì vậy nên trình bày đây là **giới hạn được thiết kế trong code**, chưa khẳng định đã cưỡng chế bền vững cho đến khi có integration test hoặc sửa transaction. Xem [OtpService.java – kiểm tra OTP](../../backend/account-service/src/main/java/iuh/fit/account_service/service/OtpService.java#L64), [InvalidOtpException.java](../../backend/account-service/src/main/java/iuh/fit/account_service/exception/InvalidOtpException.java#L3).

## 3. Đăng nhập Web và phiên đăng nhập

1. **FE gửi thông tin.** Trang đăng nhập kiểm tra email/mật khẩu, gửi `email`, `password`, `tutorMode` và, chỉ khi cần, `turnstileToken` tới `POST /api/auth/login`. Xem [LoginPage.jsx](../../frontend-web/src/pages/LoginPage.jsx#L89), [auth.js](../../frontend-web/src/api/auth.js#L14), [LoginRequest.java](../../backend/account-service/src/main/java/iuh/fit/account_service/dto/auth/LoginRequest.java#L10).
2. **Gateway kiểm tra IP** rồi Account Service kiểm tra số lần sai theo email như mục 4. Sau đó BE xác thực email/mật khẩu bằng Spring Security, kiểm tra email đã xác minh và trạng thái tài khoản. Xem [LoginRateLimitWebFilter.java](../../backend/api-gateway/src/main/java/iuh/fit/api_gateway/security/LoginRateLimitWebFilter.java#L38), [AuthService.java – authenticate](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L280).
3. **BE chọn ngữ cảnh quyền `activeRole`.** `tutorMode=true` yêu cầu có hồ sơ Tutor. Nếu không chọn Tutor, tài khoản Admin/Staff vào ngữ cảnh tương ứng; người dùng thông thường cần profile Student. Tutor `DRAFT/PENDING/REJECTED` có thể vào ngữ cảnh Tutor để hoàn thiện hồ sơ, nhưng chỉ Tutor được duyệt mới có quyền giảng dạy đầy đủ. Xem [AuthService.java – chọn role](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L304), [CustomUserDetailsService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/config/security/CustomUserDetailsService.java#L39).
4. **BE cấp phiên.** JWT access chứa danh tính/roles/`activeRole`; refresh token ngẫu nhiên có bản băm SHA-256 trong `refresh_sessions`. `AuthController` đặt `access_token` và `refresh_token` vào cookie `HttpOnly`, không đưa token vào JSON response. Mặc định access sống 15 phút, refresh sống 7 ngày. Xem [AuthService.java – tạo token](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthService.java#L331), [AuthController.java – set cookie](../../backend/account-service/src/main/java/iuh/fit/account_service/controller/AuthController.java#L85), [AuthCookieService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/AuthCookieService.java#L24), [RefreshTokenService.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RefreshTokenService.java#L42).
5. **FE xác nhận người dùng và điều hướng.** Sau login, `AuthContext` gọi `/api/users/me`, lưu thông tin người dùng trong React state và chọn trang theo role. FE không đọc JWT từ cookie. Xem [AuthContext.jsx](../../frontend-web/src/store/AuthContext.jsx#L74), [LoginPage.jsx – điều hướng](../../frontend-web/src/pages/LoginPage.jsx#L113).

### Cookie, CSRF, refresh và logout

- Mọi Web API request dùng `credentials: 'include'`. Trước request thay đổi dữ liệu, FE gọi `GET /api/auth/csrf` nếu thiếu `XSRF-TOKEN`, rồi gửi `X-XSRF-TOKEN`. BE dùng `CookieCsrfTokenRepository`. Đây là phần cần có vì browser tự gửi auth cookie. Xem [client.js](../../frontend-web/src/api/client.js#L37), [SecurityConfig.java – CSRF](../../backend/account-service/src/main/java/iuh/fit/account_service/config/SecurityConfig.java#L56).
- Khi API nghiệp vụ trả `401` vì access token hết hạn, FE gọi `POST /api/auth/refresh` rồi thử lại request một lần. BE kiểm tra refresh session còn hiệu lực, thu hồi session cũ, tạo session/token mới và cập nhật hai cookie. Xem [client.js – refresh](../../frontend-web/src/api/client.js#L64), [AuthController.java – refresh](../../backend/account-service/src/main/java/iuh/fit/account_service/controller/AuthController.java#L137), [RefreshTokenService.java – rotation](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RefreshTokenService.java#L54).
- `POST /api/auth/logout` thu hồi refresh session hiện tại và xóa cookie. Đổi hoặc đặt lại mật khẩu thu hồi tất cả refresh session của User. Xem [AuthController.java – logout](../../backend/account-service/src/main/java/iuh/fit/account_service/controller/AuthController.java#L158), [RefreshTokenService.java – revoke](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RefreshTokenService.java#L105).

## 4. Chống spam/thử đăng nhập liên tục

Đây là **hai lớp bảo vệ khác nhau**, không phải chỉ một CAPTCHA.

| Lớp | Khóa đếm và phạm vi | Ngưỡng mặc định | Phản hồi |
| --- | --- | --- | --- |
| Gateway | IP khách; chỉ `POST /api/auth/login` và `POST /api/auth/mobile/login` | 20 request trong cửa sổ 1 phút | `429 LOGIN_RATE_LIMITED`, có `Retry-After` tính bằng giây. |
| Account Service | Email đã chuẩn hóa, dùng chung Student/Tutor mode | 3 lần sai thông tin xác thực trong cửa sổ 10 phút | Web: `401 LOGIN_CHALLENGE_REQUIRED`; mobile: `429 LOGIN_MOBILE_RETRY_LATER`. |

### 4.1 Gateway theo IP

`LoginRateLimitWebFilter` chỉ xử lý đúng hai route POST login. `RedisGatewayLoginRateLimiter` dùng lệnh Redis `INCR` + TTL trong Lua script cho fixed window. `ClientIpResolver` chỉ tin `X-Forwarded-For` khi peer trực tiếp thuộc CIDR proxy tin cậy; không tin header IP do client tự gửi. Redis lỗi sẽ trả `503 LOGIN_RATE_LIMIT_UNAVAILABLE` và không cho request đăng nhập đi tiếp. Xem [LoginRateLimitWebFilter.java](../../backend/api-gateway/src/main/java/iuh/fit/api_gateway/security/LoginRateLimitWebFilter.java#L20), [RedisGatewayLoginRateLimiter.java](../../backend/api-gateway/src/main/java/iuh/fit/api_gateway/security/RedisGatewayLoginRateLimiter.java#L18), [ClientIpResolver.java](../../backend/api-gateway/src/main/java/iuh/fit/api_gateway/security/ClientIpResolver.java#L23), [LoginRateLimitProperties.java](../../backend/api-gateway/src/main/java/iuh/fit/api_gateway/security/LoginRateLimitProperties.java#L11).

### 4.2 Account Service theo email + Turnstile

`RedisLoginProtection` lấy lease Redis ngắn theo email để xử lý các request đồng thời, đọc bộ đếm thất bại, rồi mới gọi xác thực. Lần sai thứ 1–2 trả lỗi thông tin đăng nhập. Đến lần sai thứ 3, trả `401 LOGIN_CHALLENGE_REQUIRED`; các request sau phải có Turnstile token hợp lệ **trước khi** kiểm tra mật khẩu. Chỉ `BadCredentialsException` tăng bộ đếm. Đăng nhập hoàn chỉnh thành công xóa bộ đếm. Redis lỗi hoặc Cloudflare không khả dụng trả `503 LOGIN_PROTECTION_UNAVAILABLE`. Xem [RedisLoginProtection.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RedisLoginProtection.java#L29), [RedisLoginAttemptStore.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RedisLoginAttemptStore.java#L29), [LoginProtectionProperties.java](../../backend/account-service/src/main/java/iuh/fit/account_service/config/LoginProtectionProperties.java#L10).

FE chỉ tải Turnstile sau khi nhận đúng mã lỗi `LOGIN_CHALLENGE_REQUIRED`. Widget lấy token; BE gọi Cloudflare Siteverify, kiểm tra `success` và trong cấu hình production còn kiểm tra `action`/`hostname`. FE đọc `Retry-After` để đếm ngược khi nhận `429`. Xem [LoginPage.jsx – lỗi/challenge](../../frontend-web/src/pages/LoginPage.jsx#L62), [TurnstileWidget.jsx](../../frontend-web/src/components/TurnstileWidget.jsx#L7), [CloudflareTurnstileVerifier.java](../../backend/account-service/src/main/java/iuh/fit/account_service/service/CloudflareTurnstileVerifier.java#L24), [client.js – Retry-After](../../frontend-web/src/api/client.js#L204).

**Giới hạn phạm vi:** lớp Gateway này không áp dụng cho `register`, `refresh`, `logout`, CSRF bootstrap hay API khác. Đăng ký có kiểm tra dữ liệu và cooldown gửi lại OTP, nhưng không nên nói đã có cùng bộ rate limit IP/Turnstile cho đăng ký. Mobile có API/session riêng; sau ngưỡng sai email trả thời gian chờ, không hiện Turnstile Web. Xem [MobileAuthController.java](../../backend/account-service/src/main/java/iuh/fit/account_service/controller/MobileAuthController.java#L20), [RedisLoginProtection.java – mobile](../../backend/account-service/src/main/java/iuh/fit/account_service/service/RedisLoginProtection.java#L77).

## 5. Bảng lỗi để nhớ khi demo

| Trường hợp | HTTP / mã lỗi | FE thể hiện |
| --- | --- | --- |
| Đăng ký bằng email đã xác minh | `409` | Email đã tồn tại. |
| Gửi lại OTP quá sớm | `429` | Chờ hết cooldown 60 giây. |
| Sai email/mật khẩu lần đầu | Lỗi xác thực | Thông báo email hoặc mật khẩu không đúng. |
| Sai thông tin xác thực đến ngưỡng | `401 LOGIN_CHALLENGE_REQUIRED` | Hiện Turnstile rồi cho thử lại. |
| Quá nhiều login cùng IP | `429 LOGIN_RATE_LIMITED` | Khóa nút và đếm ngược theo `Retry-After`. |
| Có request cùng email đang xử lý | `429 LOGIN_ATTEMPT_IN_PROGRESS` | Yêu cầu thử lại sau. |
| Redis/Turnstile bị lỗi | `503 LOGIN_RATE_LIMIT_UNAVAILABLE` hoặc `LOGIN_PROTECTION_UNAVAILABLE` | Báo bảo vệ đăng nhập tạm gián đoạn. |
| Email chưa xác minh/tài khoản không hoạt động | `403` | Không cấp phiên; yêu cầu xác minh hoặc xử lý trạng thái tài khoản. |

Mapping mã lỗi FE: [loginProtection.js](../../frontend-web/src/utils/loginProtection.js#L1), [client.js](../../frontend-web/src/api/client.js#L111), [LoginPage.jsx](../../frontend-web/src/pages/LoginPage.jsx#L62).

## 6. Câu trả lời ngắn khi hội đồng hỏi

> “Guest đăng ký Student hoặc Tutor. Account Service kiểm tra dữ liệu, mã hóa mật khẩu và tạo tài khoản chưa xác minh, sau đó gửi OTP email. Xác minh thành công mới có thể đăng nhập. Login đi qua Gateway để giới hạn số request theo IP, rồi Account Service theo dõi số lần sai theo email trong Redis. Sau ba lần sai trong mười phút, Web phải giải Turnstile và backend xác minh token với Cloudflare. Đăng nhập thành công nhận JWT access và refresh token trong HttpOnly cookie; Web dùng CSRF token cho request ghi và refresh session khi access hết hạn. Tutor mới đăng ký còn phải qua xét duyệt mới có quyền giảng dạy đầy đủ.”

**Ba câu dễ bị hỏi vặn:**

1. **“OTP xong Tutor dạy được chưa?”** Chưa. Xác minh email chỉ chứng minh quyền kiểm soát email; `TutorApplication` ban đầu là `DRAFT`, Tutor phải được xét duyệt.
2. **“Vì sao cần cả giới hạn IP và email?”** IP chặn một nguồn gửi quá nhanh; email chặn việc thử nhiều mật khẩu với cùng tài khoản dù request đến từ nhiều IP. Hai bộ đếm độc lập.
3. **“CAPTCHA có thay thế kiểm tra mật khẩu không?”** Không. Turnstile chỉ cho phép tiếp tục bước xác thực sau ngưỡng thất bại; mật khẩu, trạng thái tài khoản và quyền vẫn do BE kiểm tra.

## 7. Mức độ bằng chứng

Source hiện có đầy đủ FE, Gateway, Account Service, Redis và test cho các nhánh bảo vệ đăng nhập. [IMPLEMENTATION_STATUS.md](../IMPLEMENTATION_STATUS.md#L82) ghi nhận phần chống lạm dụng login đã được kiểm thử cục bộ nhưng chưa xác nhận triển khai production. Khi bảo vệ, dùng cách nói “đã triển khai trong source và kiểm thử local”; muốn nói “đang chạy production” cần bằng chứng runtime/deployment mới.

Tài liệu nền liên quan: [PROJECT.md](../PROJECT.md), [AUTH_SECURITY.md](../AUTH_SECURITY.md), [API.md](../API.md), [BUSINESS_RULES.md](../BUSINESS_RULES.md).
