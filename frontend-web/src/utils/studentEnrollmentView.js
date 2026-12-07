const TERMINAL_CLASS_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'CLOSED']);
const REQUEST_ONLY_STATUSES = new Set(['PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED']);

export function normalizeEnrollmentStatus(value) {
  return String(value || '').trim().toUpperCase();
}

export function hasEnrollmentAgreement(request) {
  return Boolean(String(request?.agreementId || '').trim());
}

export function studentEnrollmentGroup(request) {
  const status = normalizeEnrollmentStatus(request?.status);
  const classStatus = normalizeEnrollmentStatus(request?.classRoomStatus);
  const hasAgreement = hasEnrollmentAgreement(request);

  if (status === 'COMPLETED' || classStatus === 'COMPLETED') return 'COMPLETED';
  if (status === 'ENROLLED' && !TERMINAL_CLASS_STATUSES.has(classStatus) && request?.terminationCutoffSession == null) {
    return 'ENROLLED';
  }
  if (REQUEST_ONLY_STATUSES.has(status) || (status === 'CANCELLED' && !hasAgreement)) return 'REQUEST';
  return 'HISTORY';
}

export function isSubmittedEnrollmentRequest(request) {
  return studentEnrollmentGroup(request) === 'REQUEST';
}

export function canWithdrawEnrollmentRequest(request) {
  return normalizeEnrollmentStatus(request?.status) === 'PENDING';
}

export function isLockedPendingEnrollment(request) {
  return canWithdrawEnrollmentRequest(request)
    && normalizeEnrollmentStatus(request?.classRoomStatus) === 'LOCKED';
}
