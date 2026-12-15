package iuh.fit.ai_service.chatbot.rag;

import iuh.fit.ai_service.chatbot.rag.ChatKnowledgeModels.KnowledgeDocument;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public class AdminKnowledgeStore {
    private final JdbcTemplate jdbc;

    public AdminKnowledgeStore(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public record Entry(UUID id, String slug, String title, String status, Integer publishedVersion,
                        int latestVersion, String content, OffsetDateTime updatedAt) {}

    public record Metadata(String slug, String title, String status, Integer publishedVersion,
                           int latestVersion, OffsetDateTime updatedAt) {}

    public List<Metadata> listMetadata() {
        return jdbc.query("""
                SELECT d.slug, d.title, d.status, d.published_version,
                  COALESCE((SELECT max(v.version) FROM ai_chat_knowledge_versions v WHERE v.document_id=d.id),0) latest_version,
                  d.updated_at
                FROM ai_chat_knowledge_documents d
                """, (rs, row) -> new Metadata(rs.getString("slug"), rs.getString("title"),
                rs.getString("status"), (Integer) rs.getObject("published_version"),
                rs.getInt("latest_version"), rs.getObject("updated_at", OffsetDateTime.class)));
    }

    public List<Entry> list() {
        return jdbc.query("""
                SELECT d.id, d.slug, d.title, d.status, d.published_version,
                  COALESCE((SELECT max(v.version) FROM ai_chat_knowledge_versions v WHERE v.document_id=d.id),0) latest_version,
                  (SELECT v.content FROM ai_chat_knowledge_versions v WHERE v.document_id=d.id ORDER BY v.version DESC LIMIT 1) content,
                  d.updated_at
                FROM ai_chat_knowledge_documents d ORDER BY d.slug
                """, (rs, row) -> new Entry((UUID)rs.getObject("id"), rs.getString("slug"),
                rs.getString("title"), rs.getString("status"), (Integer)rs.getObject("published_version"),
                rs.getInt("latest_version"), rs.getString("content"), rs.getObject("updated_at", OffsetDateTime.class)));
    }

    public Entry find(UUID id) { return list().stream().filter(d -> d.id().equals(id)).findFirst().orElse(null); }
    public Entry findBySlug(String slug) { return list().stream().filter(d -> d.slug().equals(slug)).findFirst().orElse(null); }

    public List<KnowledgeDocument> published() {
        return jdbc.query("""
                SELECT d.slug, v.title, v.content FROM ai_chat_knowledge_documents d
                JOIN ai_chat_knowledge_versions v ON v.document_id=d.id AND v.version=d.published_version
                WHERE d.status='PUBLISHED' ORDER BY d.slug
                """, (rs, row) -> new KnowledgeDocument(rs.getString("slug"), rs.getString("title"),
                rs.getString("slug").replace('-', '_'), rs.getString("slug") + ".md",
                rs.getString("slug") + ".md", rs.getString("content")));
    }

    public int addVersion(UUID id, String title, String content, String hash, long actor) {
        jdbc.queryForObject("SELECT id FROM ai_chat_knowledge_documents WHERE id=? FOR UPDATE", UUID.class, id);
        Integer next = jdbc.queryForObject("SELECT COALESCE(max(version),0)+1 FROM ai_chat_knowledge_versions WHERE document_id=?", Integer.class, id);
        jdbc.update("INSERT INTO ai_chat_knowledge_versions(document_id,version,title,content,content_hash,created_by) VALUES (?,?,?,?,?,?)",
                id, next, title, content, hash, actor);
        jdbc.update("UPDATE ai_chat_knowledge_documents SET title=?,updated_by=?,updated_at=now() WHERE id=?", title, actor, id);
        return next;
    }

    public void create(UUID id, String slug, String title, long actor) {
        jdbc.update("INSERT INTO ai_chat_knowledge_documents(id,slug,title,created_by,updated_by) VALUES (?,?,?,?,?)", id, slug, title, actor, actor);
    }

    public String versionContent(UUID id, int version) {
        return jdbc.query("SELECT content FROM ai_chat_knowledge_versions WHERE document_id=? AND version=?",
                rs -> rs.next() ? rs.getString(1) : null, id, version);
    }

    public void setPublished(UUID id, int version, long actor) {
        jdbc.update("UPDATE ai_chat_knowledge_documents SET status='PUBLISHED',published_version=?,updated_by=?,updated_at=now() WHERE id=?", version, actor, id);
    }

    public void hide(UUID id, long actor) {
        jdbc.update("UPDATE ai_chat_knowledge_documents SET status='HIDDEN',updated_by=?,updated_at=now() WHERE id=?", actor, id);
    }

    public void restore(UUID id, String status, Integer version, long actor) {
        jdbc.update("UPDATE ai_chat_knowledge_documents SET status=?,published_version=?,updated_by=?,updated_at=now() WHERE id=?",
                status, version, actor, id);
    }

    @Transactional
    public void delete(UUID id) {
        jdbc.update("DELETE FROM ai_chat_knowledge_versions WHERE document_id=?", id);
        if (jdbc.update("DELETE FROM ai_chat_knowledge_documents WHERE id=?", id) != 1) {
            throw new IllegalStateException("Document was not deleted");
        }
    }

    public List<Integer> versions(UUID id) {
        return jdbc.query("SELECT version FROM ai_chat_knowledge_versions WHERE document_id=? ORDER BY version DESC", (rs, row) -> rs.getInt(1), id);
    }

    public record VersionView(int version, String title, String content, long createdBy, OffsetDateTime createdAt) {}

    public VersionView version(UUID id, int version) {
        return jdbc.query("SELECT version,title,content,created_by,created_at FROM ai_chat_knowledge_versions WHERE document_id=? AND version=?",
                rs -> rs.next() ? new VersionView(rs.getInt("version"), rs.getString("title"), rs.getString("content"),
                        rs.getLong("created_by"), rs.getObject("created_at", OffsetDateTime.class)) : null, id, version);
    }
}
