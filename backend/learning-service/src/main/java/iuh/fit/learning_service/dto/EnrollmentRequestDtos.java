package iuh.fit.learning_service.dto;

import iuh.fit.learning_service.enums.EnrollmentRequestStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.time.LocalDate;

public final class EnrollmentRequestDtos {
    private EnrollmentRequestDtos() {}

    public record EnrollClassRequest(
            @Size(max = 50) String joinKey,
            @Size(max = 1000) String note,
            @Size(max = 255) String studentName,
            @Size(max = 50) String studentPhone,
            @Size(min = 42, max = 42) String studentWallet,
            LocalDate studentDateOfBirth,
            @Size(max = 500) String studentAddress
    ) {}

    public record RejectRequestPayload(
            @Size(max = 1000) String reason
    ) {}

    public record AcceptRequestPayload(
            @NotBlank(message = "Phải ký hợp đồng trước khi chấp nhận yêu cầu học")
            @Pattern(
                    regexp = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$",
                    message = "agreementId không hợp lệ")
            String agreementId
    ) {}

    public record InternalEnrollmentActivationRequest(
            Long classRoomId,
            Long studentId,
            String agreementId
    ) {}

    public record EnrollmentRequestResponse(
            Long id,
            Long classRoomId,
            String className,
            String tutorEmail,
            String tutorFullName,
            Long studentId,
            String studentEmail,
            String studentName,
            String studentPhone,
            String studentWallet,
            LocalDate studentDateOfBirth,
            String studentAddress,
            String agreementId,
            EnrollmentRequestStatus status,
            String classRoomStatus,
            Integer terminationCutoffSession,
            String joinKey,
            String note,
            String rejectReason,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {}

    public record BufferPoolStatusResponse(
            Long classRoomId,
            int maxStudents,
            int maxPendingRequests,
            long pendingCount,
            long acceptedCount,
            long totalInPool,
            long availableSlots,
            boolean isFull,
            boolean isBufferPoolFull
    ) {}

    public record ScheduleItemDto(
            Long classRoomId,
            String className,
            String tutorEmail,
            String tutorFullName,
            String meetingLink,
            String address,
            String learningMode,
            Integer dayOfWeek,
            String startTime,
            String endTime,
            java.time.LocalDate startDate,
            java.time.LocalDate endDate,
            EnrollmentRequestStatus enrollmentStatus
    ) {}

    public record UpcomingSessionItemDto(
            Long sessionId,
            Long classRoomId,
            String className,
            String tutorFullName,
            Integer sequenceNumber,
            String topic,
            java.time.LocalDate sessionDate,
            Integer dayOfWeek,
            String startTime,
            String endTime,
            String status,
            String meetingLink,
            boolean assignmentLocked,
            boolean attendanceStopped,
            String classStatus,
            String enrollmentStatus
    ) {}

    public record StudentScheduleResponse(
            java.util.List<ScheduleItemDto> recurringSchedules,
            java.util.List<UpcomingSessionItemDto> sessions
    ) {}
}
