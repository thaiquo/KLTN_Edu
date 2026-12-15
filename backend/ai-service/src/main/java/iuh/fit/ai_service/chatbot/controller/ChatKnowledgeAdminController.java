package iuh.fit.ai_service.chatbot.controller;

import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeIndexService;
import iuh.fit.ai_service.chatbot.rag.AdminKnowledgeService;
import iuh.fit.ai_service.chatbot.security.AiUserContextResolver;
import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.IndexResult;
import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.IndexStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.List;

@RestController
@RequestMapping("/api/ai/admin/chatbot-knowledge")
public class ChatKnowledgeAdminController {
    private final ChatKnowledgeIndexService indexService;
    private final AdminKnowledgeService documents;
    private final AiUserContextResolver users;

    public ChatKnowledgeAdminController(ChatKnowledgeIndexService indexService, AdminKnowledgeService documents,
                                         AiUserContextResolver users) {
        this.indexService = indexService;
        this.documents = documents;
        this.users = users;
    }

    @GetMapping("/documents")
    public List<AdminKnowledgeService.DocumentView> documents() { return documents.list(); }

    @GetMapping("/documents/search")
    public AdminKnowledgeService.DocumentPage search(
            @RequestParam(defaultValue = "") String query,
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "ALL") String origin,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "8") int size
    ) { return documents.search(query, status, origin, page, size); }

    @GetMapping("/documents/{slug}")
    public AdminKnowledgeService.DocumentView document(@PathVariable String slug) { return documents.get(slug); }

    @PostMapping("/documents")
    public AdminKnowledgeService.DocumentView create(@RequestBody AdminKnowledgeService.DocumentInput input) {
        return documents.create(input, actor());
    }

    @PutMapping("/documents/{slug}")
    public AdminKnowledgeService.DocumentView save(@PathVariable String slug,
                                                   @RequestBody AdminKnowledgeService.DocumentInput input) {
        return documents.save(slug, input, actor());
    }

    @GetMapping("/documents/{slug}/versions")
    public List<Integer> versions(@PathVariable String slug) { return documents.versions(slug); }

    @GetMapping("/documents/{slug}/versions/{version}")
    public iuh.fit.ai_service.chatbot.rag.AdminKnowledgeStore.VersionView version(@PathVariable String slug,
                                                                                  @PathVariable int version) {
        return documents.version(slug, version);
    }

    @PostMapping("/documents/{slug}/publish/{version}")
    public AdminKnowledgeService.DocumentView publish(@PathVariable String slug, @PathVariable int version) {
        return documents.publish(slug, version, actor());
    }

    @PostMapping("/documents/{slug}/hide")
    public AdminKnowledgeService.DocumentView hide(@PathVariable String slug) { return documents.hide(slug, actor()); }

    @DeleteMapping("/documents/{slug}")
    public ResponseEntity<Void> delete(@PathVariable String slug) {
        documents.delete(slug, actor());
        return ResponseEntity.noContent().build();
    }

    private long actor() {
        var user = users.currentUser();
        if (!user.hasActiveRole("ADMIN") || user.userId() == null) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return user.userId();
    }

    @PostMapping("/reindex")
    public ResponseEntity<IndexResult> reindex() {
        return ResponseEntity.ok(indexService.reindex());
    }

    @GetMapping("/status")
    public ResponseEntity<IndexStatus> status() {
        return ResponseEntity.ok(indexService.status());
    }

    @ExceptionHandler(ChatKnowledgeIndexService.KnowledgeSyncInProgressException.class)
    public ResponseEntity<java.util.Map<String, Object>> syncInProgress(
            ChatKnowledgeIndexService.KnowledgeSyncInProgressException exception
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(java.util.Map.of(
                "status", 409,
                "message", exception.getMessage()
        ));
    }
}
