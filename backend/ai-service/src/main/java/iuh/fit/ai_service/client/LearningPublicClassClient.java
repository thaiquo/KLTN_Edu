package iuh.fit.ai_service.client;

import iuh.fit.ai_service.dto.ClassMatchingDtos.PublicClassSemanticSourceResponse;
import iuh.fit.ai_service.dto.ClassMatchingDtos.PublicClassSearchPage;
import iuh.fit.ai_service.dto.ClassMatchingDtos.PublicClassSource;
import iuh.fit.ai_service.dto.TutorMatchingDtos.TeachingMode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;

@Component
public class LearningPublicClassClient {
    private static final int DEFAULT_MAX = 500;

    private final RestClient restClient;
    private final String learningServiceUrl;

    public LearningPublicClassClient(
            RestClient.Builder restClientBuilder,
            @Value("${learning.service.url:http://localhost:8082}") String learningServiceUrl
    ) {
        this.restClient = restClientBuilder.build();
        this.learningServiceUrl = stripTrailingSlash(learningServiceUrl);
    }

    public List<PublicClassSource> findSemanticSources(
            List<Long> ids,
            Long subjectId,
            Long levelId,
            TeachingMode teachingMode,
            boolean availableOnly,
            Integer max
    ) {
        List<PublicClassSource> all = new ArrayList<>();
        Long afterId = null;
        while (true) {
            int batchSize = max == null || max <= 0 ? DEFAULT_MAX : Math.min(DEFAULT_MAX, max - all.size());
            if (batchSize <= 0) break;
            List<PublicClassSource> batch = fetchSemanticSourcePage(ids, subjectId, levelId,
                    teachingMode, availableOnly, batchSize, afterId);
            if (batch.isEmpty()) break;
            Long lastId = batch.getLast().id();
            if (lastId == null || (afterId != null && lastId <= afterId)) {
                throw new IllegalStateException("Class semantic source did not advance its cursor");
            }
            all.addAll(batch);
            afterId = lastId;
            if (batch.size() < batchSize) break;
        }
        return List.copyOf(all);
    }

    private List<PublicClassSource> fetchSemanticSourcePage(
            List<Long> ids, Long subjectId, Long levelId, TeachingMode teachingMode,
            boolean availableOnly, int batchSize, Long afterId
    ) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(learningServiceUrl)
                .path("/api/public/classes/semantic-source")
                .queryParam("availableOnly", availableOnly)
                .queryParam("max", batchSize);
        if (afterId != null) builder.queryParam("afterId", afterId);
        if (ids != null && !ids.isEmpty()) {
            builder.queryParam("ids", ids.toArray());
        }
        if (subjectId != null) {
            builder.queryParam("subjectId", subjectId);
        }
        if (levelId != null) {
            builder.queryParam("levelId", levelId);
        }
        if (teachingMode != null) {
            builder.queryParam("teachingMode", teachingMode.name());
        }
        URI uri = builder.build().toUri();
        PublicClassSemanticSourceResponse response = restClient.get()
                .uri(uri)
                .retrieve()
                .body(PublicClassSemanticSourceResponse.class);
        return response == null || response.content() == null ? List.of() : response.content();
    }

    public PublicClassSearchPage searchPublicClasses(Long subjectId, TeachingMode teachingMode, Boolean availableOnly, int previewSize) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(learningServiceUrl)
                .path("/api/public/classes")
                .queryParam("page", 0)
                .queryParam("size", Math.max(0, previewSize))
                .queryParam("sort", "newest");
        if (subjectId != null) {
            builder.queryParam("subjectId", subjectId);
        }
        if (teachingMode != null) {
            builder.queryParam("teachingMode", teachingMode.name());
        }
        if (availableOnly != null) {
            builder.queryParam("availableOnly", availableOnly);
        }
        URI uri = builder.build().toUri();
        return restClient.get()
                .uri(uri)
                .retrieve()
                .body(PublicClassSearchPage.class);
    }

    private String stripTrailingSlash(String value) {
        if (value == null || value.isBlank()) {
            return "http://localhost:8082";
        }
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }
}
