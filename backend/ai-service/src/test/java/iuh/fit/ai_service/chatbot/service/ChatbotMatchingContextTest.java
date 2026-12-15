package iuh.fit.ai_service.chatbot.service;

import iuh.fit.ai_service.chatbot.dto.ChatbotDtos.ChatMessage;
import iuh.fit.ai_service.chatbot.dto.ChatbotDtos.ChatRequest;
import iuh.fit.ai_service.chatbot.model.ChatIntent;
import iuh.fit.ai_service.chatbot.model.ChatRole;
import iuh.fit.ai_service.chatbot.security.AiUserContext;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ChatbotMatchingContextTest {
    private final ChatTutorMatchingAdapter tutor = mock(ChatTutorMatchingAdapter.class);
    private final ChatClassMatchingAdapter classes = mock(ChatClassMatchingAdapter.class);
    private final ChatRagRetrieverStub rag = new ChatRagRetrieverStub();

    @Test
    void tutorClarificationKeepsPreviousSubjectAndNewLevel() {
        ChatbotOrchestrator orchestrator = orchestrator();
        when(tutor.match(any(), any())).thenReturn(new ChatMatchingResult("Đang tìm", List.of(), null));
        var response = orchestrator.respond(new ChatRequest("Lớp 12 online", List.of(
                new ChatMessage(ChatRole.USER, "Tìm gia sư Toán"),
                new ChatMessage(ChatRole.ASSISTANT, "Bạn đang muốn học ở cấp độ nào?")
        ), null), AiUserContext.guest());
        assertThat(response.intent()).isEqualTo(ChatIntent.TUTOR_MATCHING);
        ArgumentCaptor<String> request = ArgumentCaptor.forClass(String.class);
        verify(tutor).match(request.capture(), any());
        assertThat(request.getValue()).contains("Toán", "Lớp 12 online");
        verifyNoInteractions(classes);
    }

    @Test
    void classClarificationKeepsSubjectThroughMultipleReplies() {
        ChatbotOrchestrator orchestrator = orchestrator();
        when(classes.match(any(), any())).thenReturn(new ChatMatchingResult("Đang tìm", List.of(), null));
        var response = orchestrator.respond(new ChatRequest("online", List.of(
                new ChatMessage(ChatRole.USER, "Tìm lớp Toán"),
                new ChatMessage(ChatRole.ASSISTANT, "Bạn muốn tìm lớp ở trình độ nào?"),
                new ChatMessage(ChatRole.USER, "Lớp 12"),
                new ChatMessage(ChatRole.ASSISTANT, "Bạn muốn học lớp trực tuyến hay trực tiếp?")
        ), null), AiUserContext.guest());
        assertThat(response.intent()).isEqualTo(ChatIntent.CLASS_MATCHING);
        ArgumentCaptor<String> request = ArgumentCaptor.forClass(String.class);
        verify(classes).match(request.capture(), any());
        assertThat(request.getValue()).contains("Toán", "Lớp 12", "online");
        verifyNoInteractions(tutor);
    }

    @Test
    void tutorClarificationDoesNotBecomeClassSearchAfterLevelReply() {
        ChatbotOrchestrator orchestrator = orchestrator();
        when(tutor.match(any(), any())).thenReturn(new ChatMatchingResult("Đang tìm", List.of(), null));
        var response = orchestrator.respond(new ChatRequest("online", List.of(
                new ChatMessage(ChatRole.USER, "Tìm gia sư Toán"),
                new ChatMessage(ChatRole.ASSISTANT, "Bạn đang muốn học ở cấp độ nào?"),
                new ChatMessage(ChatRole.USER, "Lớp 12"),
                new ChatMessage(ChatRole.ASSISTANT, "Bạn muốn học trực tuyến hay trực tiếp?")
        ), null), AiUserContext.guest());
        assertThat(response.intent()).isEqualTo(ChatIntent.TUTOR_MATCHING);
        ArgumentCaptor<String> request = ArgumentCaptor.forClass(String.class);
        verify(tutor).match(request.capture(), any());
        assertThat(request.getValue()).contains("Toán", "Lớp 12", "online");
        verifyNoInteractions(classes);
    }

    private ChatbotOrchestrator orchestrator() {
        return new ChatbotOrchestrator(new ChatIntentClassifier(), mock(ChatPromptBuilder.class),
                mock(ChatToolRegistry.class), mock(GeminiTextClient.class), rag.retriever,
                tutor, classes, mock(ChatPublicLookupAdapter.class),
                mock(iuh.fit.ai_service.chatbot.service.private_tools.ChatPrivateToolAdapter.class));
    }

    private static final class ChatRagRetrieverStub {
        final iuh.fit.ai_service.chatbot.rag.ChatRagRetriever retriever =
                mock(iuh.fit.ai_service.chatbot.rag.ChatRagRetriever.class);
    }
}
