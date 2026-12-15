package iuh.fit.ai_service.chatbot.rag;

import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.IndexResult;
import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.KnowledgeDocument;
import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.KnowledgeState;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class AdminKnowledgeServiceTest {
    private final AdminKnowledgeStore store = mock(AdminKnowledgeStore.class);
    private final ChatKnowledgeDocumentLoader loader = mock(ChatKnowledgeDocumentLoader.class);
    private final ChatKnowledgeIndexService index = mock(ChatKnowledgeIndexService.class);
    private final AdminKnowledgeService service = new AdminKnowledgeService(store, loader, index);

    @Test
    void bundledDocumentRemainsAvailableUntilAdminPublishesOverride() {
        when(loader.loadEditableDocuments()).thenReturn(List.of(new KnowledgeDocument(
                "overview", "Overview", "general", "overview.md", "overview.md", "# Overview\n## Help\nOld")));
        when(store.list()).thenReturn(List.of());
        assertThat(service.list()).singleElement().satisfies(view -> {
            assertThat(view.status()).isEqualTo("BUNDLED");
            assertThat(view.content()).contains("Old");
        });
        verifyNoInteractions(index);
    }

    @Test
    void failedPublishingRestoresPreviousVersion() {
        UUID id = UUID.randomUUID();
        var entry = new AdminKnowledgeStore.Entry(id, "admin-" + id, "Help", "PUBLISHED", 1, 2,
                "# Help\n## FAQ\nNew", OffsetDateTime.now());
        when(store.findBySlug(entry.slug())).thenReturn(entry);
        when(store.versionContent(id, 2)).thenReturn(entry.content());
        when(index.synchronizePublished()).thenReturn(new IndexResult("knowledge", 1, 1, 0, 0, 0,
                List.of("provider unavailable"), java.time.Instant.now(), 1, KnowledgeState.DEGRADED));

        assertThatThrownBy(() -> service.publish(entry.slug(), 2, 10L))
                .isInstanceOf(ResponseStatusException.class);
        verify(store).setPublished(id, 2, 10L);
        verify(store).restore(id, "PUBLISHED", 1, 10L);
        verify(index).recoverAndSynchronize();
    }

    @Test
    void searchFiltersAndPaginatesMetadataWithoutLoadingDocumentContent() {
        var metadata = new ArrayList<AdminKnowledgeStore.Metadata>();
        for (int number = 1; number <= 23; number++) {
            metadata.add(new AdminKnowledgeStore.Metadata("admin-" + number,
                    "Tài liệu " + String.format("%02d", number), number % 2 == 0 ? "PUBLISHED" : "DRAFT",
                    number % 2 == 0 ? 1 : null, 1, OffsetDateTime.now()));
        }
        when(store.listMetadata()).thenReturn(metadata);
        when(loader.loadEditableDocuments()).thenReturn(List.of());

        var page = service.search("tai lieu", "PUBLISHED", "ADMIN", 1, 8);

        assertThat(page.totalElements()).isEqualTo(11);
        assertThat(page.totalPages()).isEqualTo(2);
        assertThat(page.items()).hasSize(3);
        assertThat(page.items()).allSatisfy(item -> assertThat(item.status()).isEqualTo("PUBLISHED"));
        verify(store, never()).list();
    }

    @Test
    void deletingAdminDocumentRemovesIndexBeforeVersionsAndDocument() {
        UUID id = UUID.randomUUID();
        var entry = new AdminKnowledgeStore.Entry(id, "admin-" + id, "Temporary", "PUBLISHED", 2, 2,
                "# Temporary\nContent", OffsetDateTime.now());
        when(store.findBySlug(entry.slug())).thenReturn(entry);
        when(loader.loadEditableDocuments()).thenReturn(List.of());
        when(index.synchronizePublished()).thenReturn(new IndexResult("knowledge", 0, 0, 0, 0, 1,
                List.of(), java.time.Instant.now(), 58, KnowledgeState.READY));

        service.delete(entry.slug(), 10L);

        var order = inOrder(store, index);
        order.verify(store).hide(id, 10L);
        order.verify(index).synchronizePublished();
        order.verify(store).delete(id);
    }

    @Test
    void failedIndexRemovalRestoresDocumentAndDoesNotDeleteVersions() {
        UUID id = UUID.randomUUID();
        var entry = new AdminKnowledgeStore.Entry(id, "admin-" + id, "Temporary", "PUBLISHED", 1, 1,
                "# Temporary\nContent", OffsetDateTime.now());
        when(store.findBySlug(entry.slug())).thenReturn(entry);
        when(loader.loadEditableDocuments()).thenReturn(List.of());
        when(index.synchronizePublished()).thenReturn(new IndexResult("knowledge", 1, 1, 0, 0, 0,
                List.of("Qdrant unavailable"), java.time.Instant.now(), 59, KnowledgeState.DEGRADED));

        assertThatThrownBy(() -> service.delete(entry.slug(), 10L))
                .isInstanceOf(ResponseStatusException.class);
        verify(store).restore(id, "PUBLISHED", 1, 10L);
        verify(store, never()).delete(id);
        verify(index).recoverAndSynchronize();
    }

    @Test
    void bundledDocumentCannotBeDeletedThroughWebsite() {
        UUID id = UUID.randomUUID();
        when(store.findBySlug("overview")).thenReturn(new AdminKnowledgeStore.Entry(id, "overview",
                "Overview", "HIDDEN", null, 1, "# Overview", OffsetDateTime.now()));
        when(loader.loadEditableDocuments()).thenReturn(List.of(new KnowledgeDocument(
                "overview", "Overview", "general", "overview.md", "overview.md", "# Overview")));

        assertThatThrownBy(() -> service.delete("overview", 10L))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("409");
        verify(store, never()).hide(any(), anyLong());
        verifyNoInteractions(index);
    }
}
