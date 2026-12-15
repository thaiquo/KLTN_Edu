package iuh.fit.ai_service.client;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.stream.Collectors;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class LearningPublicClassClientTest {
    @Test
    void retrievesClassesBeyondFirstFiveHundred() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        String firstPage = LongStream.rangeClosed(1, 500)
                .mapToObj(id -> "{\"id\":" + id + "}")
                .collect(Collectors.joining(",", "{\"content\":[", "]}"));
        server.expect(requestTo("http://localhost:8082/api/public/classes/semantic-source?availableOnly=false&max=500"))
                .andRespond(withSuccess(firstPage, MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://localhost:8082/api/public/classes/semantic-source?availableOnly=false&max=500&afterId=500"))
                .andRespond(withSuccess("{\"content\":[{\"id\":501}]}", MediaType.APPLICATION_JSON));

        var classes = new LearningPublicClassClient(builder, "http://localhost:8082")
                .findSemanticSources(null, null, null, null, false, null);

        server.verify();
        assertThat(classes).hasSize(501);
        assertThat(classes.getLast().id()).isEqualTo(501L);
    }
}
