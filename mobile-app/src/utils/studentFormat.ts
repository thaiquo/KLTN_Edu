const days: Record<number, string> = { 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu', 7: 'Thứ Bảy', 8: 'Chủ Nhật', 1: 'Chủ Nhật' };

export function dayLabel(value?: number | null) { return value == null ? '' : days[value] || `Thứ ${value}`; }
export function timeText(value?: string | null) { return value ? value.slice(0, 5) : '--:--'; }
export function dateText(value?: string | null) {
  if (!value) return 'Chưa xác định';
  const [year, month, day] = value.slice(0, 10).split('-');
  return day && month && year ? `${day}/${month}/${year}` : value;
}
export function dateTimeText(value?: string | null) {
  if (!value) return 'Chưa xác định';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}
export function moneyText(value?: number | null) {
  if (value == null) return 'Chưa công bố';
  return `${new Intl.NumberFormat('vi-VN').format(value)}đ`;
}
export function scheduleText(day?: number | null, start?: string | null, end?: string | null) {
  return `${dayLabel(day)} · ${timeText(start)}–${timeText(end)}`;
}
export function statusLabel(status?: string | null) {
  const labels: Record<string, string> = {
    PENDING: 'Chờ gia sư duyệt', ACCEPTED: 'Đã chấp nhận · chờ hợp đồng', ENROLLED: 'Đang học',
    REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn', PUBLISHED: 'Đang tuyển sinh',
    LOCKED: 'Đã khóa', COMPLETED: 'Đã hoàn thành', CLOSED: 'Đã đóng', SCHEDULED: 'Sắp diễn ra',
    IN_PROGRESS: 'Đang diễn ra', TODO: 'Chưa nộp', SUBMITTED: 'Đã nộp', LATE_SUBMITTED: 'Nộp muộn',
    GRADED: 'Đã chấm', OVERDUE: 'Quá hạn', LOCKED_HOMEWORK: 'Chưa mở khóa',
  };
  return status ? labels[status] || status : 'Chưa xác định';
}

function minutes(value?: string | null) {
  if (!value) return null;
  const [hour, minute] = value.split(':').map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
}

export function findScheduleConflict(
  target: Array<{ dayOfWeek: number; startTime: string; endTime: string }> = [],
  current: Array<{ dayOfWeek: number; startTime: string; endTime: string; className?: string; enrollmentStatus?: string }> = [],
) {
  for (const slot of target) {
    const start = minutes(slot.startTime); const end = minutes(slot.endTime);
    if (start == null || end == null) continue;
    for (const existing of current) {
      if (Number(existing.dayOfWeek) !== Number(slot.dayOfWeek)) continue;
      if (existing.enrollmentStatus && !['PENDING', 'ACCEPTED', 'ENROLLED'].includes(existing.enrollmentStatus)) continue;
      const otherStart = minutes(existing.startTime); const otherEnd = minutes(existing.endTime);
      if (otherStart == null || otherEnd == null) continue;
      if (start < otherEnd && otherStart < end) return existing;
    }
  }
  return null;
}
