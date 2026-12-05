package iuh.fit.learning_service.repository;

import iuh.fit.learning_service.entity.ClassSession;
import iuh.fit.learning_service.enums.ClassSessionStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

@Repository
public interface ClassSessionRepository extends JpaRepository<ClassSession, Long> {
    List<ClassSession> findTop50ByStatusAndSettlementDispatchedFalseOrderByIdAsc(ClassSessionStatus status);

    List<ClassSession> findTop50ByStatusAndSettlementDispatchedFalseAndIdGreaterThanOrderByIdAsc(
            ClassSessionStatus status, Long lastScannedId);

    @Query("SELECT s.id FROM ClassSession s " +
            "WHERE s.status IN :statuses " +
            "AND s.sessionDate IS NOT NULL " +
            "AND s.sessionDate <= :today " +
            "AND s.endTime IS NOT NULL " +
            "AND s.id > :afterId " +
            "ORDER BY s.id ASC")
    List<Long> findFinalizationCandidateIdsAfter(
            @Param("statuses") Collection<ClassSessionStatus> statuses,
            @Param("today") LocalDate today,
            @Param("afterId") Long afterId,
            Pageable pageable
    );

    List<ClassSession> findByClassRoomIdOrderBySequenceNumberAsc(Long classRoomId);

    long countByClassRoomId(Long classRoomId);

    List<ClassSession> findByClassRoomIdAndStatus(Long classRoomId, ClassSessionStatus status);

    List<ClassSession> findByClassRoomIdInOrderBySessionDateAscStartTimeAsc(Collection<Long> classRoomIds);
}
