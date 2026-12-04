package iuh.fit.learning_service.migration;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.time.OffsetDateTime;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class LearningSchemaMigrationTest {
    private static JdbcTemplate jdbc;
    private static Connection keepAlive;

    @BeforeAll
    static void migrateFreshSchema() throws SQLException {
        String url = "jdbc:h2:mem:learning_schema_migration;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE";
        keepAlive = DriverManager.getConnection(url, "sa", "");
        var dataSource = new DriverManagerDataSource(url, "sa", "");
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("""
                CREATE TABLE class_sessions (
                    id BIGINT PRIMARY KEY,
                    sequence_number INTEGER NOT NULL
                )
                """);
        jdbc.execute("""
                CREATE TABLE class_rooms (
                    id BIGINT PRIMARY KEY,
                    status VARCHAR(30) NOT NULL,
                    CONSTRAINT ck_class_room_status CHECK (status IN (
                        'DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'PRIVATE', 'PUBLISHED',
                        'LOCKED', 'REJECTED', 'CLOSED', 'CANCELLED'
                    ))
                )
                """);
        new ResourceDatabasePopulator(
                new ClassPathResource("db/migration/V17__absence_governance_safety.sql"),
                new ClassPathResource("db/migration/V18__command_inbox_class_cancelled.sql"),
                new ClassPathResource("db/migration/V21__classroom_completed_status.sql"))
                .populate(keepAlive);
    }

    @AfterAll
    static void closeDatabase() throws SQLException {
        keepAlive.close();
    }

    @Test
    void v17AndV18CreateGovernanceColumnsAndCommandInboxWithClassCancelled() {
        Integer columns = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_name = 'class_sessions'
                   AND column_name IN (
                       'attendance_finalized_at',
                       'governance_next_session_sequence',
                       'governance_next_session_start_at',
                       'governance_snapshot_captured_at'
                   )
                """, Integer.class);
        assertEquals(4, columns);

        Integer inbox = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.tables
                 WHERE table_name = 'learning_termination_command_inbox'
                """, Integer.class);
        assertEquals(1, inbox);

        Integer classCancelledCol = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_name = 'learning_termination_command_inbox'
                   AND column_name = 'class_cancelled'
                """, Integer.class);
        assertEquals(1, classCancelledCol);
    }

    @Test
    void commandInboxEnforcesIdempotencyAndLifecycleShape() {
        UUID commandId = UUID.randomUUID();
        insertInbox(UUID.randomUUID(), commandId, "HOLD", 3, "a".repeat(64));

        assertThrows(DataIntegrityViolationException.class,
                () -> insertInbox(UUID.randomUUID(), commandId, "HOLD", 3, "b".repeat(64)));
        assertThrows(DataIntegrityViolationException.class,
                () -> insertInbox(UUID.randomUUID(), UUID.randomUUID(), "UNKNOWN", 3, "c".repeat(64)));
        assertThrows(DataIntegrityViolationException.class,
                () -> insertInbox(UUID.randomUUID(), UUID.randomUUID(), "HOLD", -1, "d".repeat(64)));
        assertThrows(DataIntegrityViolationException.class,
                () -> insertInbox(UUID.randomUUID(), UUID.randomUUID(), "HOLD", 3, "short"));
    }

    @Test
    void v21AllowsCompletedClassroomStatusAndStillRejectsUnknownValues() {
        jdbc.update("INSERT INTO class_rooms (id, status) VALUES (1, 'COMPLETED')");
        assertEquals("COMPLETED", jdbc.queryForObject(
                "SELECT status FROM class_rooms WHERE id = 1", String.class));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("INSERT INTO class_rooms (id, status) VALUES (2, 'UNKNOWN')"));
    }

    @Test
    void governanceConstraintRejectsExpiredNextSessionAndAcceptsValidSnapshots() {
        OffsetDateTime finalizedAt = OffsetDateTime.parse("2026-10-30T14:29:53Z");
        jdbc.update("INSERT INTO class_sessions (id, sequence_number, attendance_finalized_at) VALUES (101, 3, ?)",
                finalizedAt);

        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                UPDATE class_sessions
                   SET governance_next_session_sequence = 4,
                       governance_next_session_start_at = ?,
                       governance_snapshot_captured_at = ?
                 WHERE id = 101
                """, OffsetDateTime.parse("2026-10-19T11:30:00Z"), finalizedAt.plusMinutes(1)));

        jdbc.update("""
                UPDATE class_sessions
                   SET governance_next_session_sequence = 4,
                       governance_next_session_start_at = ?,
                       governance_snapshot_captured_at = ?
                 WHERE id = 101
                """, OffsetDateTime.parse("2026-11-02T11:30:00Z"), finalizedAt.plusMinutes(1));
        assertEquals(4, jdbc.queryForObject(
                "SELECT governance_next_session_sequence FROM class_sessions WHERE id = 101", Integer.class));

        jdbc.update("INSERT INTO class_sessions (id, sequence_number, attendance_finalized_at) VALUES (102, 9, ?)",
                finalizedAt);
        jdbc.update("UPDATE class_sessions SET governance_snapshot_captured_at = ? WHERE id = 102",
                finalizedAt.plusMinutes(1));
        assertNull(jdbc.queryForObject(
                "SELECT governance_next_session_sequence FROM class_sessions WHERE id = 102", Integer.class));
    }

    private static void insertInbox(UUID id, UUID commandId, String action, int cutoff, String hash) {
        jdbc.update("""
                INSERT INTO learning_termination_command_inbox (
                    id, command_id, action, classroom_id, agreement_id, cutoff_session,
                    payload_hash, status, required_session_sequences_csv, created_at, updated_at
                ) VALUES (?, ?, ?, 100, ?, ?, ?, 'COMPLETED', '1,2,3', ?, ?)
                """, id, commandId, action, UUID.randomUUID().toString(), cutoff, hash,
                OffsetDateTime.now(), OffsetDateTime.now());
    }
}
