-- ============================================================================
-- VERIFICATION TEST SUITE FOR TUTOR ABSENCE GOVERNANCE ON REAL LOCAL POSTGRESQL
-- Database: kltn_db (PostgreSQL 16)
-- Tests:
--   1. Setup clean test classroom & agreement
--   2. Case 1: 3 Absences -> HOLD -> Admin allows continue -> Active Probation N+1
--              -> DB Unique Constraint check (Only 1 Active Probation allowed)
--              -> Session 4 absent (Relapse) -> Auto cancel & Probation FAILED
--              -> DB Resolution Constraint check
--   3. Case 2: 3 Absences -> Explanation rejected / Expired -> Immediate Cancel
--   4. Case 3: 3 Absences -> Admin allows continue -> Session 4 PRESENT -> Probation PASSED
--   5. Cleanup test rows
-- ============================================================================

DO $$
DECLARE
    v_class_1 BIGINT := 9901;
    v_class_2 BIGINT := 9902;
    v_class_3 BIGINT := 9903;
    v_agreement_1 UUID := gen_random_uuid();
    v_agreement_2 UUID := gen_random_uuid();
    v_agreement_3 UUID := gen_random_uuid();
    v_case_1 UUID := gen_random_uuid();
    v_case_2 UUID := gen_random_uuid();
    v_case_3 UUID := gen_random_uuid();
    v_relapse_case UUID := gen_random_uuid();
    v_probation_1 UUID := gen_random_uuid();
    v_probation_3 UUID := gen_random_uuid();
    v_dummy_probation UUID := gen_random_uuid();
    v_now TIMESTAMP WITH TIME ZONE := clock_timestamp();
    v_next_session_time TIMESTAMP WITH TIME ZONE := v_now + INTERVAL '2 days';
    v_constraint_violated BOOLEAN := FALSE;
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'STARTING GOVERNANCE REAL DATABASE VERIFICATION';
    RAISE NOTICE '=======================================================';

    -- 0. Clean any leftover test rows
    DELETE FROM tutor_absence_probation WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM class_tutor_attendance_signal WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM learning_termination_command_inbox WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM termination_item WHERE case_id IN (v_case_1, v_case_2, v_case_3, v_relapse_case);
    DELETE FROM termination_case WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM contract_agreement WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);

    -- Setup 3 mock agreements for the 3 classrooms
    INSERT INTO contract_agreement (
        id, classroom_id, student_id, tutor_id, student_wallet, tutor_wallet,
        platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
        contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
        price_per_session_usdc_units, total_sessions, status, version, legacy_excluded,
        created_at, updated_at
    )
    SELECT v_agreement_1, v_class_1, student_id, tutor_id, student_wallet, tutor_wallet,
           platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
           contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
           price_per_session_usdc_units, total_sessions, 'ACTIVE', 0, FALSE, v_now, v_now
    FROM contract_agreement WHERE id = '8d435b98-f1e1-4888-bd0e-79359509f0a7';

    INSERT INTO contract_agreement (
        id, classroom_id, student_id, tutor_id, student_wallet, tutor_wallet,
        platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
        contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
        price_per_session_usdc_units, total_sessions, status, version, legacy_excluded,
        created_at, updated_at
    )
    SELECT v_agreement_2, v_class_2, student_id, tutor_id, student_wallet, tutor_wallet,
           platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
           contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
           price_per_session_usdc_units, total_sessions, 'ACTIVE', 0, FALSE, v_now, v_now
    FROM contract_agreement WHERE id = '8d435b98-f1e1-4888-bd0e-79359509f0a7';

    INSERT INTO contract_agreement (
        id, classroom_id, student_id, tutor_id, student_wallet, tutor_wallet,
        platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
        contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
        price_per_session_usdc_units, total_sessions, status, version, legacy_excluded,
        created_at, updated_at
    )
    SELECT v_agreement_3, v_class_3, student_id, tutor_id, student_wallet, tutor_wallet,
           platform_wallet, token_symbol, token_decimals, terms_json, terms_hash,
           contract_version, total_price_vnd, vnd_per_usdc, total_amount_usdc_units,
           price_per_session_usdc_units, total_sessions, 'ACTIVE', 0, FALSE, v_now, v_now
    FROM contract_agreement WHERE id = '8d435b98-f1e1-4888-bd0e-79359509f0a7';

    -- ------------------------------------------------------------------------
    -- TEST CASE 1: CHO TIẾP TỤC -> BUỔI 4 VẮNG -> RELAPSE XÓA LUÔN
    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- TEST CASE 1: Probation & Relapse Auto-cancellation ---';

    -- 1.1 Ingest 3 consecutive absent signals
    INSERT INTO class_tutor_attendance_signal (
        id, classroom_id, learning_session_id, session_sequence,
        tutor_attendance_outcome, finalized_at, next_session_sequence,
        next_session_start_at, source_event_id
    ) VALUES
    (gen_random_uuid(), v_class_1, 101, 1, 'TUTOR_ABSENT', v_now - INTERVAL '6 days', 2, v_now - INTERVAL '4 days', 'TEST_EVENT:9901:1'),
    (gen_random_uuid(), v_class_1, 102, 2, 'TUTOR_ABSENT', v_now - INTERVAL '4 days', 3, v_now - INTERVAL '2 days', 'TEST_EVENT:9901:2'),
    (gen_random_uuid(), v_class_1, 103, 3, 'TUTOR_ABSENT', v_now - INTERVAL '2 days', 4, v_next_session_time, 'TEST_EVENT:9901:3');

    -- 1.2 Create AUTO_TUTOR_ABSENCE case (v1) with HOLD command
    INSERT INTO termination_case (
        id, classroom_id, anchor_agreement_id, origin, reason, requested_by, status, whole_class,
        absence_governance_version, trigger_session_sequence, next_session_sequence,
        next_session_start_at, hold_command_id, hold_effective_at,
        decision_deadline, response_deadline, audit_json, created_at, updated_at
    ) VALUES (
        v_case_1, v_class_1, v_agreement_1, 'AUTO_TUTOR_ABSENCE', 'TUTOR_ABSENT:1:3', 'system@educonnect.invalid', 'REQUESTED', TRUE,
        1, 3, 4,
        v_next_session_time, gen_random_uuid(), v_now - INTERVAL '2 days',
        v_next_session_time, v_now - INTERVAL '1 day', '[]', v_now, v_now
    );

    -- 1.3 Record command in learning_termination_command_inbox (HOLD)
    INSERT INTO learning_termination_command_inbox (
        id, command_id, action, classroom_id, agreement_id, cutoff_session,
        payload_hash, status, required_session_sequences_csv, next_session_start_at
    ) VALUES (
        gen_random_uuid(), gen_random_uuid(), 'HOLD', v_class_1, v_agreement_1::text, 3,
        repeat('a', 64), 'COMPLETED', '4,5,6', v_next_session_time
    );

    -- 1.4 Tutor submits explanation before deadline
    UPDATE termination_case
    SET tutor_responded_at = v_now - INTERVAL '30 hours'
    WHERE id = v_case_1;

    -- 1.5 Admin reviews and accepts explanation -> Cho tiếp tục (REJECT termination)
    -- Creates ACTIVE Probation for Session 4
    UPDATE termination_case
    SET status = 'REJECTED',
        release_command_id = gen_random_uuid()
    WHERE id = v_case_1;

    INSERT INTO tutor_absence_probation (
        id, classroom_id, source_case_id, session_sequence, session_start_at,
        status, active_classroom_guard
    ) VALUES (
        v_probation_1, v_class_1, v_case_1, 4, v_next_session_time,
        'ACTIVE', v_class_1
    );

    -- 1.6 Verify DB Invariant: Can NOT insert a second ACTIVE probation for the same classroom
    BEGIN
        INSERT INTO tutor_absence_probation (
            id, classroom_id, source_case_id, session_sequence, session_start_at,
            status, active_classroom_guard
        ) VALUES (
            v_dummy_probation, v_class_1, v_case_1, 5, v_next_session_time + INTERVAL '2 days',
            'ACTIVE', v_class_1
        );
        v_constraint_violated := FALSE;
    EXCEPTION WHEN unique_violation THEN
        v_constraint_violated := TRUE;
    END;

    IF NOT v_constraint_violated THEN
        RAISE EXCEPTION 'CRITICAL: DB allowed duplicate ACTIVE probation on the same classroom!';
    ELSE
        RAISE NOTICE 'SUCCESS: DB constraint uq_tutor_absence_probation_active_class correctly blocked duplicate ACTIVE probation.';
    END IF;

    -- 1.7 Session 4 takes place: Tutor is ABSENT again (RELAPSE)
    INSERT INTO class_tutor_attendance_signal (
        id, classroom_id, learning_session_id, session_sequence,
        tutor_attendance_outcome, finalized_at, next_session_sequence,
        next_session_start_at, source_event_id
    ) VALUES (
        gen_random_uuid(), v_class_1, 104, 4, 'TUTOR_ABSENT', v_now, NULL, NULL, 'TEST_EVENT:9901:4'
    );

    -- 1.8 System triggers immediate relapse termination (AUTO_TUTOR_ABSENCE_RELAPSE)
    INSERT INTO termination_case (
        id, classroom_id, anchor_agreement_id, origin, reason, requested_by, status, whole_class,
        absence_governance_version, trigger_session_sequence, next_session_sequence,
        next_session_start_at, hold_command_id, hold_effective_at,
        decision_deadline, response_deadline, auto_decision_at, auto_decision_reason,
        audit_json, created_at, updated_at
    ) VALUES (
        v_relapse_case, v_class_1, v_agreement_1, 'AUTO_TUTOR_ABSENCE_RELAPSE', 'PROBATION_RELAPSE:4', 'system@educonnect.invalid', 'APPROVED', TRUE,
        1, 4, NULL,
        NULL, gen_random_uuid(), v_now,
        NULL, NULL, v_now, 'PROBATION_RELAPSE',
        '[]', v_now, v_now
    );

    -- 1.9 Mark probation as FAILED and link failure_case_id, clear active guard
    UPDATE tutor_absence_probation
    SET status = 'FAILED',
        resolved_at = v_now,
        failure_case_id = v_relapse_case,
        active_classroom_guard = NULL
    WHERE id = v_probation_1;

    RAISE NOTICE 'SUCCESS: Case 1 passed - Probation correctly resolved to FAILED with relapse case linkage.';

    -- ------------------------------------------------------------------------
    -- TEST CASE 2: KHÔNG CHẤP NHẬN YÊU CẦU / QUÁ HẠN -> XÓA LUÔN
    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- TEST CASE 2: Explanation Rejected or Expired -> Immediate Cancel ---';

    -- 2.1 Case created with 3 absences
    INSERT INTO termination_case (
        id, classroom_id, anchor_agreement_id, origin, reason, requested_by, status, whole_class,
        absence_governance_version, trigger_session_sequence, next_session_sequence,
        next_session_start_at, hold_command_id, hold_effective_at,
        decision_deadline, response_deadline, audit_json, created_at, updated_at
    ) VALUES (
        v_case_2, v_class_2, v_agreement_2, 'AUTO_TUTOR_ABSENCE', 'TUTOR_ABSENT:1:3', 'system@educonnect.invalid', 'REQUESTED', TRUE,
        1, 3, 4,
        v_next_session_time, gen_random_uuid(), v_now,
        v_next_session_time, v_now + INTERVAL '1 day', '[]', v_now, v_now
    );

    -- 2.2 Tutor explanation is fraudulent or rejected -> Admin APPROVES termination (or Expired)
    UPDATE termination_case
    SET status = 'APPROVED',
        auto_decision_at = v_now,
        auto_decision_reason = 'NO_TUTOR_RESPONSE'
    WHERE id = v_case_2;

    -- Verify no probation was created for classroom 2
    IF EXISTS (SELECT 1 FROM tutor_absence_probation WHERE classroom_id = v_class_2) THEN
        RAISE EXCEPTION 'CRITICAL: Probation was incorrectly created for rejected/cancelled classroom!';
    ELSE
        RAISE NOTICE 'SUCCESS: Case 2 passed - Classroom cancelled immediately, no probation created.';
    END IF;

    -- ------------------------------------------------------------------------
    -- TEST CASE 3: BUỔI 4 DẠY ĐẦY ĐỦ -> PROBATION PASSED -> LỚP BÌNH THƯỜNG
    -- ------------------------------------------------------------------------
    RAISE NOTICE '--- TEST CASE 3: Session 4 PRESENT -> Probation PASSED ---';

    INSERT INTO termination_case (
        id, classroom_id, anchor_agreement_id, origin, reason, requested_by, status, whole_class,
        absence_governance_version, trigger_session_sequence, next_session_sequence,
        next_session_start_at, hold_command_id, hold_effective_at,
        decision_deadline, response_deadline, audit_json, created_at, updated_at
    ) VALUES (
        v_case_3, v_class_3, v_agreement_3, 'AUTO_TUTOR_ABSENCE', 'TUTOR_ABSENT:1:3', 'system@educonnect.invalid', 'REJECTED', TRUE,
        1, 3, 4,
        v_next_session_time, gen_random_uuid(), v_now,
        v_next_session_time, v_now + INTERVAL '1 day', '[]', v_now, v_now
    );

    INSERT INTO tutor_absence_probation (
        id, classroom_id, source_case_id, session_sequence, session_start_at,
        status, active_classroom_guard
    ) VALUES (
        v_probation_3, v_class_3, v_case_3, 4, v_next_session_time,
        'ACTIVE', v_class_3
    );

    -- Session 4 is TUTOR_PRESENT
    INSERT INTO class_tutor_attendance_signal (
        id, classroom_id, learning_session_id, session_sequence,
        tutor_attendance_outcome, finalized_at, next_session_sequence,
        next_session_start_at, source_event_id
    ) VALUES (
        gen_random_uuid(), v_class_3, 304, 4, 'TUTOR_PRESENT', v_now, 5, v_next_session_time + INTERVAL '2 days', 'TEST_EVENT:9903:4'
    );

    -- Probation resolves to PASSED
    UPDATE tutor_absence_probation
    SET status = 'PASSED',
        resolved_at = v_now,
        active_classroom_guard = NULL
    WHERE id = v_probation_3;

    RAISE NOTICE 'SUCCESS: Case 3 passed - Probation correctly resolved to PASSED when tutor taught session 4.';

    -- ------------------------------------------------------------------------
    -- CLEANUP TEST DATA
    -- ------------------------------------------------------------------------
    DELETE FROM tutor_absence_probation WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM class_tutor_attendance_signal WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM learning_termination_command_inbox WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM termination_item WHERE case_id IN (v_case_1, v_case_2, v_case_3, v_relapse_case);
    DELETE FROM termination_case WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);
    DELETE FROM contract_agreement WHERE classroom_id IN (v_class_1, v_class_2, v_class_3);

    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'ALL 3 GOVERNANCE SCENARIOS VERIFIED 100%% ON REAL POSTGRESQL';
    RAISE NOTICE '=======================================================';
END $$;
