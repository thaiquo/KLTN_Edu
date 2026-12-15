package iuh.fit.ai_service.chatbot.rag;

import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.KnowledgeState;
import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.KnowledgeDocument;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AdminKnowledgeService {
    private final AdminKnowledgeStore store;
    private final ChatKnowledgeDocumentLoader loader;
    private final ChatKnowledgeIndexService index;

    public AdminKnowledgeService(AdminKnowledgeStore store, ChatKnowledgeDocumentLoader loader, ChatKnowledgeIndexService index) {
        this.store = store; this.loader = loader; this.index = index;
    }

    public record DocumentView(String id, String slug, String title, String status, Integer publishedVersion,
                               int latestVersion, String content, boolean bundled) {}
    public record DocumentInput(String title, String content) {}
    public record DocumentSummary(String slug, String title, String status, Integer publishedVersion,
                                  int latestVersion, boolean bundled, OffsetDateTime updatedAt) {}
    public record DocumentPage(List<DocumentSummary> items, int page, int size, int totalElements, int totalPages) {}

    public DocumentPage search(String query, String status, String origin, int page, int size) {
        if (page < 0 || size < 1 || size > 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page or size");
        }
        String state = status == null ? "ALL" : status.toUpperCase(Locale.ROOT);
        String source = origin == null ? "ALL" : origin.toUpperCase(Locale.ROOT);
        if (!List.of("ALL", "BUNDLED", "DRAFT", "PUBLISHED", "HIDDEN").contains(state)
                || !List.of("ALL", "BUNDLED", "ADMIN").contains(source)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid document filter");
        }
        Map<String, AdminKnowledgeStore.Metadata> stored = store.listMetadata().stream()
                .collect(Collectors.toMap(AdminKnowledgeStore.Metadata::slug, Function.identity()));
        var summaries = new java.util.ArrayList<DocumentSummary>();
        for (var file : loader.loadEditableDocuments()) {
            var override = stored.remove(file.documentId());
            summaries.add(override == null
                    ? new DocumentSummary(file.documentId(), file.title(), "BUNDLED", null, 0, true, null)
                    : summary(override, true));
        }
        for (var entry : stored.values()) summaries.add(summary(entry, false));
        String searchText = normalize(query);
        List<DocumentSummary> filtered = summaries.stream()
                .filter(item -> searchText.isBlank() || normalize(item.title() + " " + item.slug()).contains(searchText))
                .filter(item -> state.equals("ALL") || state.equals(item.status()))
                .filter(item -> source.equals("ALL") || (source.equals("BUNDLED") == item.bundled()))
                .sorted(Comparator.comparing((DocumentSummary item) -> normalize(item.title()))
                        .thenComparing(DocumentSummary::slug))
                .toList();
        int from = (int) Math.min((long) page * size, filtered.size());
        int to = Math.min(from + size, filtered.size());
        return new DocumentPage(filtered.subList(from, to), page, size, filtered.size(),
                (filtered.size() + size - 1) / size);
    }

    public DocumentView get(String slug) {
        var entry = store.findBySlug(slug);
        var bundled = loader.loadEditableDocuments().stream()
                .filter(file -> file.documentId().equals(slug)).findFirst();
        if (entry != null) return toView(entry, bundled.isPresent());
        return bundled.map(file -> new DocumentView(null, file.documentId(), file.title(), "BUNDLED", null,
                0, file.content(), true))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found"));
    }

    public List<DocumentView> list() {
        var entries = store.list();
        var views = new java.util.ArrayList<DocumentView>();
        for (var file : loader.loadEditableDocuments()) {
            var override = entries.stream().filter(e -> e.slug().equals(file.documentId())).findFirst().orElse(null);
            if (override == null) views.add(new DocumentView(null, file.documentId(), file.title(), "BUNDLED", null, 0, file.content(), true));
            else views.add(toView(override, true));
        }
        for (var entry : entries) {
            if (views.stream().noneMatch(v -> v.slug().equals(entry.slug()))) views.add(toView(entry, false));
        }
        return List.copyOf(views);
    }

    @Transactional
    public DocumentView create(DocumentInput input, long actor) {
        validate(input);
        UUID id = UUID.randomUUID();
        String slug = "admin-" + id;
        store.create(id, slug, input.title().trim(), actor);
        store.addVersion(id, input.title().trim(), input.content().trim(), hash(input.content().trim()), actor);
        return toView(store.find(id), false);
    }

    @Transactional
    public DocumentView save(String slug, DocumentInput input, long actor) {
        validate(input);
        var entry = store.findBySlug(slug);
        if (entry == null) {
            var base = loader.loadDocuments().stream().filter(d -> d.documentId().equals(slug)).findFirst().orElse(null);
            if (base == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found");
            UUID id = UUID.randomUUID();
            store.create(id, slug, input.title().trim(), actor);
            entry = store.find(id);
        }
        store.addVersion(entry.id(), input.title().trim(), input.content().trim(), hash(input.content().trim()), actor);
        return toView(store.find(entry.id()), !slug.startsWith("admin-"));
    }

    public synchronized DocumentView publish(String slug, int version, long actor) {
        var entry = required(slug);
        if (store.versionContent(entry.id(), version) == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Version not found");
        store.setPublished(entry.id(), version, actor);
        try {
            if (index.synchronizePublished().state() != KnowledgeState.READY) throw new IllegalStateException("Knowledge index is not ready");
        } catch (RuntimeException failure) {
            store.restore(entry.id(), entry.status(), entry.publishedVersion(), actor);
            index.recoverAndSynchronize();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Publishing failed; previous version restored", failure);
        }
        return toView(store.find(entry.id()), !slug.startsWith("admin-"));
    }

    public synchronized DocumentView hide(String slug, long actor) {
        var entry = required(slug);
        store.hide(entry.id(), actor);
        try {
            if (index.synchronizePublished().state() != KnowledgeState.READY) throw new IllegalStateException("Knowledge index is not ready");
        } catch (RuntimeException failure) {
            store.restore(entry.id(), entry.status(), entry.publishedVersion(), actor);
            index.recoverAndSynchronize();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Hiding failed; previous version restored", failure);
        }
        return toView(store.find(entry.id()), !slug.startsWith("admin-"));
    }

    public synchronized void delete(String slug, long actor) {
        var entry = required(slug);
        boolean bundled = loader.loadEditableDocuments().stream().anyMatch(file -> file.documentId().equals(slug));
        if (bundled || !slug.startsWith("admin-")) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bundled documents cannot be deleted online");
        }
        store.hide(entry.id(), actor);
        try {
            if (index.synchronizePublished().state() != KnowledgeState.READY) {
                throw new IllegalStateException("Knowledge index is not ready");
            }
            store.delete(entry.id());
        } catch (RuntimeException failure) {
            store.restore(entry.id(), entry.status(), entry.publishedVersion(), actor);
            index.recoverAndSynchronize();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Deleting failed; previous document state restored", failure);
        }
    }

    public List<Integer> versions(String slug) { return store.versions(required(slug).id()); }

    public AdminKnowledgeStore.VersionView version(String slug, int version) {
        var result = store.version(required(slug).id(), version);
        if (result == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Version not found");
        return result;
    }

    private AdminKnowledgeStore.Entry required(String slug) {
        var entry = store.findBySlug(slug);
        if (entry == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found");
        return entry;
    }
    private DocumentView toView(AdminKnowledgeStore.Entry entry, boolean bundled) {
        return new DocumentView(entry.id().toString(), entry.slug(), entry.title(), entry.status(),
                entry.publishedVersion(), entry.latestVersion(), entry.content(), bundled);
    }
    private DocumentSummary summary(AdminKnowledgeStore.Metadata entry, boolean bundled) {
        return new DocumentSummary(entry.slug(), entry.title(), entry.status(), entry.publishedVersion(),
                entry.latestVersion(), bundled, entry.updatedAt());
    }
    private String normalize(String value) {
        if (value == null) return "";
        return Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replace('đ', 'd').trim();
    }
    private void validate(DocumentInput input) {
        if (input == null || input.title() == null || input.title().isBlank() || input.title().length() > 180
                || input.content() == null || input.content().isBlank()
                || input.content().getBytes(StandardCharsets.UTF_8).length > 262_144) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid title or Markdown content (maximum 256 KiB)");
        }
        if (loader.chunk(new KnowledgeDocument("validation", input.title().trim(), "general",
                "validation.md", "validation.md", input.content().trim())).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Markdown must contain text under a heading");
        }
    }
    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
}
