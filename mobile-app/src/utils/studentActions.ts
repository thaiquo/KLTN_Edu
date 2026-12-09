export interface CheckInSessionInput {
  sessionDate: string;
  startTime: string;
  endTime: string;
  status?: string | null;
  attendanceStopped?: boolean | null;
  myCheckedIn?: boolean | null;
}

export function getCheckInAvailability(session: CheckInSessionInput, now = new Date()) {
  if (session.myCheckedIn) return { allowed: false, reason: 'Đã điểm danh' };
  if (session.attendanceStopped) return { allowed: false, reason: 'Điểm danh đã dừng' };
  if (!['SCHEDULED', 'IN_PROGRESS'].includes(String(session.status || '').toUpperCase())) {
    return { allowed: false, reason: 'Buổi học đã kết thúc hoặc bị hủy' };
  }

  const today = localDateKey(now);
  if (session.sessionDate > today) return { allowed: false, reason: `Mở vào ngày ${session.sessionDate}` };
  if (session.sessionDate < today) return { allowed: false, reason: 'Đã quá thời gian điểm danh' };

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = timeToMinutes(session.startTime);
  const endMinutes = timeToMinutes(session.endTime);
  if (startMinutes == null || endMinutes == null) return { allowed: false, reason: 'Khung giờ chưa hợp lệ' };
  if (currentMinutes < startMinutes) return { allowed: false, reason: `Mở lúc ${shortTime(session.startTime)}` };
  if (currentMinutes >= endMinutes) return { allowed: false, reason: 'Đã quá thời gian điểm danh' };
  return { allowed: true, reason: 'Tự điểm danh' };
}

export function hasHomeworkSubmission(item: { submittedAt?: string | null; submissionText?: string | null; submissionFileUrl?: string | null; submissionFileName?: string | null }) {
  return Boolean(item.submittedAt || item.submissionText || item.submissionFileUrl || item.submissionFileName);
}

export function canMutateHomework(item: {
  studentCheckedIn?: boolean | null;
  submissionRequired?: boolean | null;
  submissionBlockedByDeadline?: boolean | null;
  status?: string | null;
  gradeScore?: string | null;
  gradedAt?: string | null;
}) {
  if (item.studentCheckedIn === false) return { allowed: false, reason: 'Cần điểm danh để mở bài tập.' };
  if (item.submissionRequired === false) return { allowed: false, reason: 'Bài này chỉ dùng để luyện tập, không yêu cầu nộp.' };
  if (item.submissionBlockedByDeadline || String(item.status || '').toUpperCase() === 'CLOSED') return { allowed: false, reason: 'Đã đóng hạn nộp bài.' };
  if (item.gradeScore || item.gradedAt || String(item.status || '').toUpperCase() === 'GRADED') return { allowed: false, reason: 'Bài đã được chấm nên không thể cập nhật.' };
  return { allowed: true, reason: '' };
}

export function validateHomeworkDraft({ hasFile, text, url }: { hasFile: boolean; text: string; url: string }) {
  const normalizedUrl = url.trim();
  if (!hasFile && !text.trim() && !normalizedUrl) return 'Hãy chọn file, nhập nội dung hoặc dán link bài làm.';
  if (normalizedUrl && !/^https?:\/\//i.test(normalizedUrl)) return 'Link bài làm phải bắt đầu bằng http:// hoặc https://.';
  return null;
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function timeToMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
}

function shortTime(value: string) { return value.slice(0, 5); }
