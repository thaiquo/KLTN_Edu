# P3-FIX – Regression và runtime

| Gate | Bằng chứng | Kết quả |
| --- | --- | --- |
| Test đỏ trước sửa | 106 tests, 5 FAIL + 1 ERROR ở Analyzer mode/lịch, catalog lớp 10, explanation phủ định | EXPECTED FAIL, chứng minh lỗi |
| Full AI suite sau sửa | Maven Surefire 33 suites, 354 tests: 350 PASS, 4 skipped, 0 failures/errors | PASS |
| Build JAR | `mvn -DskipTests package`, [JAR SHA](P3_FIX_BUILD_PROVENANCE.json) `01efcfafdc79a4b952d7b7496bdfb40130e6af9d18b38202b0b317db1a02ef91` | PASS |
| Runtime Analyze/Ground | 100/100 và 100/100 HTTP 200, 100 raw capture tương ứng | PASS cho request coverage |
| Match 920033 | HTTP 200, boost 0, reason/mismatch trong [runtime JSON](P3_FIX_RUNTIME_RESULTS.json) | PASS explanation |
| Empty-result HARD | HTTP 200, 0 results | PASS |
| Frontend E2E | Headless Playwright, isolated browser context, no mocks; Playwright Chromium headless: login, Analyze, Ground clarification, Review confirmation and real Match PASS (1/1). | PASS |
| Baseline/data | P3/P2 SHA preserved true, no P4/P5 benchmark rerun | PASS |

Các skipped là tests external runtime theo cấu hình Maven; không được tính PASS. Lần package khi JAR đang mở bị khóa file trên Windows; đã dừng đúng AI process và package lại thành công. Trong lúc chạy 100 câu, Docker daemon ngừng hoạt động; Ground P2-Q11-2 trả 503, đã khôi phục dịch vụ và gọi lại riêng Ground bằng Analyze đã lưu. Frontend npm run build đồng thời thất bại vì thiếu bộ nhớ của máy local; E2E trên frontend đang chạy vẫn PASS. Không có test sản phẩm FAIL ở suite AI cuối.
