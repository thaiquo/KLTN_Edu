package iuh.fit.ai_service.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.GeminiRequirementExtraction;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

/** Opt-in development evidence. Never stores request text, credentials, or the provider's free-form response. */
@Component
@Profile("dev")
public class GeminiResearchCapture {
    private static final Logger log = LoggerFactory.getLogger(GeminiResearchCapture.class);

    private final ObjectMapper mapper;
    private final boolean enabled;
    private final Path output;
    private final String sourceRevision;

    public GeminiResearchCapture(ObjectMapper mapper,
                                 @Value("${gemini.research-capture.enabled:false}") boolean enabled,
                                 @Value("${gemini.research-capture.path:target/p3-raw-gemini.jsonl}") String output,
                                 @Value("${gemini.research-capture.source-revision:UNVERIFIED}") String sourceRevision) {
        this.mapper = mapper;
        this.enabled = enabled;
        this.output = Path.of(output);
        this.sourceRevision = sourceRevision;
    }

    public synchronized void record(String message, String prompt, String configuredModel, String providerModelVersion,
                                    String responseId, long latencyMs, GeminiRequirementExtraction extraction) {
        if (!enabled) return;
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("capturedAt", Instant.now().toString());
        row.put("messageSha256", sha256(message));
        row.put("promptSha256", sha256(prompt));
        row.put("sourceRevision", sourceRevision);
        row.put("configuredModel", configuredModel);
        row.put("providerModelVersion", providerModelVersion);
        row.put("modelVerification", providerModelVersion == null ? "NOT_PROVIDER_VERIFIED" : "PROVIDER_REPORTED");
        row.put("responseId", responseId);
        row.put("latencyMs", latencyMs);
        row.put("extraction", extraction);
        try {
            Path parent = output.toAbsolutePath().getParent();
            if (parent != null) Files.createDirectories(parent);
            Files.writeString(output, mapper.writeValueAsString(row) + System.lineSeparator(), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (Exception exception) {
            log.warn("Gemini research capture failed: {}", exception.getClass().getSimpleName());
        }
    }

    private String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }
}
