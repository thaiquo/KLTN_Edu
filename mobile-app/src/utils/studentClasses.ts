export type StudentClassCategory = 'ENROLLED' | 'COMPLETED' | 'REQUEST' | 'HISTORY';

export interface StudentClassStatusInput {
  requestStatus?: string | null;
  classStatus?: string | null;
  isEnrollmentRequest?: boolean;
  agreementId?: string | null;
}

export interface StudentClassSessionInput {
  sessionId?: number;
  classRoomId: number;
  sequenceNumber?: number | null;
  sessionDate: string;
  startTime: string;
  endTime: string;
  status?: string | null;
  attendanceStopped?: boolean | null;
}

export interface StudentClassTiming {
  isLive: boolean;
  reason?: string;
  currentSession?: StudentClassSessionInput;
  nextSession?: StudentClassSessionInput;
  nextStartsAt?: number;
}

const requestHistoryStatuses = new Set(['REJECTED', 'CANCELLED', 'EXPIRED']);
const terminalClassStatuses = new Set(['COMPLETED', 'CANCELLED', 'CLOSED']);

export function normalizeStudentStatus(value?: string | null) {
  return String(value || '').trim().toUpperCase();
}

export function studentClassCategory(input: StudentClassStatusInput): StudentClassCategory {
  const requestStatus = normalizeStudentStatus(input.requestStatus);
  const classStatus = normalizeStudentStatus(input.classStatus);

  if (requestStatus === 'COMPLETED' || classStatus === 'COMPLETED') return 'COMPLETED';
  if (requestStatus === 'ENROLLED' && !terminalClassStatuses.has(classStatus)) return 'ENROLLED';
  if (input.isEnrollmentRequest && ['PENDING', 'ACCEPTED'].includes(requestStatus)) return 'REQUEST';
  if (requestHistoryStatuses.has(requestStatus) || ['CANCELLED', 'CLOSED'].includes(classStatus)) return 'HISTORY';
  if (input.isEnrollmentRequest) return 'REQUEST';
  return terminalClassStatuses.has(classStatus) ? 'HISTORY' : 'ENROLLED';
}

export function isSubmittedStudentRequest(input: StudentClassStatusInput) {
  if (!input.isEnrollmentRequest) return false;
  const status = normalizeStudentStatus(input.requestStatus);
  return ['PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED'].includes(status)
    || (status === 'CANCELLED' && !String(input.agreementId || '').trim());
}

function timeToMinutes(value?: string | null) {
  if (!value) return null;
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function sessionTimestamp(session: StudentClassSessionInput) {
  const value = new Date(`${session.sessionDate}T${session.startTime || '00:00'}:00`);
  return Number.isNaN(value.getTime()) ? null : value.getTime();
}

export function getStudentClassTiming({
  sessions = [],
  classStatus,
  terminationCutoffSession,
  now = new Date(),
  earlyBufferMinutes = 15,
  lateBufferMinutes = 10,
}: {
  sessions?: StudentClassSessionInput[];
  classStatus?: string | null;
  terminationCutoffSession?: number | null;
  now?: Date;
  earlyBufferMinutes?: number;
  lateBufferMinutes?: number;
}): StudentClassTiming {
  if (terminalClassStatuses.has(normalizeStudentStatus(classStatus))) return { isLive: false };

  const today = localDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const valid = sessions.filter((session) => {
    const status = normalizeStudentStatus(session.status);
    return !session.attendanceStopped
      && status !== 'CANCELLED'
      && status !== 'COMPLETED'
      && (terminationCutoffSession == null || session.sequenceNumber == null || session.sequenceNumber <= terminationCutoffSession);
  });

  for (const session of valid) {
    const status = normalizeStudentStatus(session.status);
    if (!['SCHEDULED', 'IN_PROGRESS'].includes(status) || session.sessionDate !== today) continue;
    const start = timeToMinutes(session.startTime);
    const end = timeToMinutes(session.endTime);
    if (start == null || end == null) continue;
    if (nowMinutes >= start - earlyBufferMinutes && nowMinutes <= end + lateBufferMinutes) {
      return {
        isLive: true,
        reason: nowMinutes < start ? 'Sắp đến giờ học · đã mở vào lớp' : 'Buổi học đang diễn ra',
        currentSession: session,
      };
    }
  }

  const upcoming = valid
    .map(session => ({ session, timestamp: sessionTimestamp(session) }))
    .filter((entry): entry is { session: StudentClassSessionInput; timestamp: number } => entry.timestamp != null && entry.timestamp > now.getTime())
    .sort((a, b) => a.timestamp - b.timestamp)[0];

  return upcoming
    ? { isLive: false, nextSession: upcoming.session, nextStartsAt: upcoming.timestamp }
    : { isLive: false };
}

export function compareStudentClassPriority(
  a: { timing?: StudentClassTiming; updatedAt?: string | null },
  b: { timing?: StudentClassTiming; updatedAt?: string | null },
) {
  if (Boolean(a.timing?.isLive) !== Boolean(b.timing?.isLive)) return a.timing?.isLive ? -1 : 1;
  const aNext = a.timing?.nextStartsAt ?? Number.POSITIVE_INFINITY;
  const bNext = b.timing?.nextStartsAt ?? Number.POSITIVE_INFINITY;
  if (aNext !== bNext) return aNext - bNext;
  return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
}
