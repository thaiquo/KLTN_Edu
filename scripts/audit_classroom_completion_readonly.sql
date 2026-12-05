-- Read-only VPS audit. Run against the learning-service database after V21.
-- No UPDATE/DELETE: the application lifecycle scanner owns status transitions.
BEGIN TRANSACTION READ ONLY;

WITH session_progress AS (
    SELECT c.id AS classroom_id,
           COUNT(s.id) AS generated_sessions,
           COUNT(s.id) FILTER (WHERE s.status = 'COMPLETED') AS completed_sessions,
           COUNT(s.id) FILTER (WHERE s.status IN ('SCHEDULED', 'IN_PROGRESS')) AS unfinished_sessions,
           COUNT(DISTINCT s.sequence_number) AS distinct_sequence_numbers,
           MIN(s.sequence_number) AS first_sequence_number,
           MAX(s.sequence_number) AS last_sequence_number,
           COUNT(s.id) FILTER (
               WHERE s.sequence_number IS NULL
                  OR s.sequence_number < 1
                  OR s.sequence_number > c.total_sessions
           ) AS out_of_range_sequences,
           MAX(s.session_date) AS last_session_date
    FROM class_rooms c
    LEFT JOIN class_sessions s ON s.class_room_id = c.id
    GROUP BY c.id
)
SELECT c.id AS classroom_id,
       c.name AS classroom_name,
       c.tutor_email,
       c.status AS classroom_status,
       c.total_sessions,
       p.generated_sessions,
       p.completed_sessions,
       p.unfinished_sessions,
       p.distinct_sequence_numbers,
       p.first_sequence_number,
       p.last_sequence_number,
       p.out_of_range_sequences,
       p.last_session_date,
       CASE
           WHEN c.total_sessions > 0
                AND p.generated_sessions = c.total_sessions
                AND p.completed_sessions = c.total_sessions
                AND (p.distinct_sequence_numbers <> c.total_sessions
                     OR p.first_sequence_number <> 1
                     OR p.last_sequence_number <> c.total_sessions
                     OR p.out_of_range_sequences <> 0)
               THEN 'INVALID_SESSION_SEQUENCE'
           WHEN c.status IN ('ACTIVE', 'PRIVATE', 'PUBLISHED', 'LOCKED')
                AND c.termination_cutoff_session IS NULL
                AND c.total_sessions > 0
                AND p.generated_sessions = c.total_sessions
                AND p.completed_sessions = c.total_sessions
                AND p.distinct_sequence_numbers = c.total_sessions
                AND p.first_sequence_number = 1
                AND p.last_sequence_number = c.total_sessions
                AND p.out_of_range_sequences = 0
               THEN 'SCANNER_SHOULD_COMPLETE'
           WHEN c.status = 'COMPLETED'
                AND (p.generated_sessions IS DISTINCT FROM c.total_sessions
                     OR p.completed_sessions IS DISTINCT FROM c.total_sessions
                     OR p.distinct_sequence_numbers IS DISTINCT FROM c.total_sessions
                     OR p.first_sequence_number IS DISTINCT FROM 1
                     OR p.last_sequence_number IS DISTINCT FROM c.total_sessions
                     OR p.out_of_range_sequences IS DISTINCT FROM 0)
               THEN 'INCONSISTENT_COMPLETED_CLASS'
           ELSE 'OK_OR_IN_PROGRESS'
       END AS audit_result
FROM class_rooms c
JOIN session_progress p ON p.classroom_id = c.id
ORDER BY audit_result DESC, c.id;

ROLLBACK;
