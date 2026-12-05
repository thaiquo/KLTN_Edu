package iuh.fit.learning_service.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component
public class ContractServiceDispatcher {
    private static final Logger log = LoggerFactory.getLogger(ContractServiceDispatcher.class);

    private final HttpClient httpClient;
    private final String contractServiceUrl;
    private final ObjectMapper objectMapper;
    private final javax.crypto.SecretKey serviceKey;

    public ContractServiceDispatcher(
            @Value("${CONTRACT_SERVICE_URL:http://localhost:8083}") String contractServiceUrl,
            @Value("${jwt.secret}") String jwtSecret) {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .build();
        this.contractServiceUrl = contractServiceUrl;
        this.objectMapper = new ObjectMapper();
        this.serviceKey = io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    public record StudentAttendanceOutcomeItem(Long studentId, String outcome) {}

    public record AutoProposePayload(
            List<StudentAttendanceOutcomeItem> attendances,
            Long learningSessionId,
            Integer sessionSequence,
            String tutorAttendanceOutcome,
            java.time.OffsetDateTime finalizedAt,
            String sourceEventId,
            Integer nextSessionSequence,
            java.time.OffsetDateTime nextSessionStartAt
    ) {}

    public boolean dispatchAutoPropose(Long classroomId, Long sessionId, List<StudentAttendanceOutcomeItem> outcomes) {
        return dispatchAutoPropose(classroomId, sessionId, new AutoProposePayload(
                outcomes, null, sessionId != null ? sessionId.intValue() : null, null, null, null, null, null
        ));
    }

    public boolean dispatchAutoPropose(Long classroomId, Long sessionId, AutoProposePayload payload) {
        if (classroomId == null || sessionId == null) {
            return false;
        }

        try {
            String url = contractServiceUrl + "/api/contracts/internal/classrooms/" + classroomId + "/sessions/" + sessionId + "/auto-propose";
            Map<String, Object> bodyMap = new java.util.LinkedHashMap<>();
            bodyMap.put("attendances", payload != null && payload.attendances() != null ? payload.attendances() : List.of());
            if (payload != null) {
                if (payload.learningSessionId() != null) bodyMap.put("learningSessionId", payload.learningSessionId());
                if (payload.sessionSequence() != null) bodyMap.put("sessionSequence", payload.sessionSequence());
                if (payload.tutorAttendanceOutcome() != null) bodyMap.put("tutorAttendanceOutcome", payload.tutorAttendanceOutcome());
                if (payload.finalizedAt() != null) bodyMap.put("finalizedAt", payload.finalizedAt().toString());
                if (payload.sourceEventId() != null) bodyMap.put("sourceEventId", payload.sourceEventId());
                if (payload.nextSessionSequence() != null) bodyMap.put("nextSessionSequence", payload.nextSessionSequence());
                if (payload.nextSessionStartAt() != null) bodyMap.put("nextSessionStartAt", payload.nextSessionStartAt().toString());
            }
            String bodyJson = objectMapper.writeValueAsString(bodyMap);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(5))
                    .header("Content-Type", "application/json")
                    .header("X-Service-Token", io.jsonwebtoken.Jwts.builder()
                            .subject("learning-service").claim("serviceScope", "contract-settlement")
                            .expiration(java.util.Date.from(java.time.Instant.now().plusSeconds(60)))
                            .signWith(serviceKey).compact())
                    .POST(HttpRequest.BodyPublishers.ofString(bodyJson))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) return false;
            var proposals = objectMapper.readTree(response.body()).get("proposals");
            if (proposals == null || !proposals.isArray()) return false;
            var acknowledgedStudents = new java.util.HashSet<Long>();
            for (var proposal : proposals) {
                if (proposal.has("error")) return false;
                var studentId = proposal.get("studentId");
                if (studentId != null && studentId.canConvertToLong()) {
                    acknowledgedStudents.add(studentId.asLong());
                }
            }
            // An empty or partial 2xx response is not a financial acknowledgement.
            // A cancelled student's confirmed terminal settlement is represented by
            // a skipped proposal with their studentId on the Contract side.
            return payload == null || payload.attendances() == null || payload.attendances().stream()
                    .filter(item -> item != null && item.studentId() != null)
                    .allMatch(item -> acknowledgedStudents.contains(item.studentId()));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return false;
        } catch (Exception ex) {
            log.warn("Error initiating auto-propose call to contract-service: {}", ex.getMessage());
            return false;
        }
    }
}
