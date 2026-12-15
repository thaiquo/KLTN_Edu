# P3-FIX – Raw Gemini observability

`GeminiService` ghi structured DTO ngay sau parse JSON và **trước** `NaturalLanguageRequirementAnalyzer`. `GeminiResearchCapture` chỉ được tạo ở Spring profile `dev`; cờ `gemini.research-capture.enabled` mặc định false. Đường capture local `backend/ai-service/target/p3-fix-raw.jsonl` bị ignore; bản đã lọc và map query ID là [P3_FIX_RAW_GEMINI.json](P3_FIX_RAW_GEMINI.json). Không ghi raw request text, cookie, JWT, password, API key hoặc free-form provider response.

Mỗi dòng gồm message SHA-256 (correlation ID map với P2 query), prompt SHA-256, source revision/JAR SHA, configured model, provider model version nếu có, verification status, response ID, latency và structured extraction. Raw capture 100/100; source revision khớp JAR 100/100; provider model verified 100/100. Provider versions quan sát: gemini-3.5-flash-lite. Prompt SHA-256: 2a63b11ec7dd6b831e2f1cc95234589a2ef0f20ab9ee82ca0c57ca80a4257737. Analyze API response là output sau Java normalization; Ground output lưu riêng trong runtime JSON. [Metrics](P3_FIX_FIELD_METRICS.json) tính ba lớp độc lập với gold `RULE_DRAFT_NOT_HUMAN_ADJUDICATED`.

Capture có thể chứa topic/learning need từ câu nghiên cứu; chỉ bật với dữ liệu phát triển đã được phép, không bật production. Không có model fallback giả định; khi provider không trả version, ghi `NOT_PROVIDER_VERIFIED`.
