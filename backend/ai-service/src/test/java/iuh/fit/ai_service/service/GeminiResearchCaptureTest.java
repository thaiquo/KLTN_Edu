package iuh.fit.ai_service.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import iuh.fit.ai_service.dto.RequirementAnalysisDtos.GeminiRequirementExtraction;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class GeminiResearchCaptureTest {
    @TempDir Path tempDir;

    @Test
    void disabledCaptureDoesNotWriteAnyFile() {
        Path output = tempDir.resolve("disabled.jsonl");
        new GeminiResearchCapture(new ObjectMapper().findAndRegisterModules(), false, output.toString(), "test")
                .record("private input", "prompt", "configured-model", null, null, 42, extraction());
        assertThat(output).doesNotExist();
    }

    @Test
    void enabledCaptureStoresStructuredExtractionAndHashesButNoRequestText() throws Exception {
        Path output = tempDir.resolve("raw.jsonl");
        new GeminiResearchCapture(new ObjectMapper().findAndRegisterModules(), true, output.toString(), "source-test")
                .record("private input", "prompt-v1", "configured-model", "provider-model", "response-1", 42,
                        extraction());
        String line = Files.readString(output);
        assertThat(line).contains("provider-model", "source-test", "messageSha256", "promptSha256", "subjectHint");
        assertThat(line).doesNotContain("private input", "prompt-v1", "access_token", "password");
    }

    private GeminiRequirementExtraction extraction() {
        return new GeminiRequirementExtraction(true, "Toán", "Lớp 12", null, null, List.of(),
                null, List.of("hình học"), List.of(), null, List.of());
    }
}
