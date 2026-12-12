export function normalizeAssignmentDueAt(value: string) {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, y, m, d, h, min] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(h), Number(min));
  if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(m) - 1
      || date.getDate() !== Number(d) || date.getHours() !== Number(h)
      || date.getMinutes() !== Number(min)) return null;
  return `${y}-${m}-${d}T${h}:${min}:00`;
}

export function validateTutorGrade(scoreValue: string, feedbackValue: string) {
  const score = scoreValue.trim();
  const feedback = feedbackValue.trim();
  if (!score) return 'Vui lòng nhập điểm hoặc Đạt/Chưa đạt.';
  if (score.length > 50) return 'Điểm/đánh giá không được vượt quá 50 ký tự.';
  const normalized = normalizeVietnameseLabel(score);
  const numeric = Number.parseFloat(score.replace(',', '.'));
  if (!['dat', 'chua dat', 'pass', 'fail'].includes(normalized)
      && (Number.isNaN(numeric) || numeric < 0 || numeric > 10)) {
    return 'Điểm phải từ 0 đến 10 hoặc Đạt/Chưa đạt.';
  }
  if (!feedback) return 'Vui lòng nhập nhận xét cho học viên.';
  if (feedback.length > 4000) return 'Nhận xét không được vượt quá 4.000 ký tự.';
  return null;
}

export function normalizeTutorGradeForApi(value: string) {
  const trimmed = value.trim();
  const normalized = normalizeVietnameseLabel(trimmed);
  if (normalized === 'dat') return 'Dat';
  if (normalized === 'chua dat') return 'Chua dat';
  if (normalized === 'pass') return 'Pass';
  if (normalized === 'fail') return 'Fail';
  return trimmed;
}

export function validateAssignmentUpload(existingCount: number, sizes: Array<number | null | undefined>) {
  if (existingCount + sizes.length > 5) return 'Mỗi buổi chỉ được tối đa 5 file bài tập.';
  if (sizes.some(size => (size || 0) > 50 * 1024 * 1024)) return 'Mỗi file bài tập không được vượt quá 50 MB.';
  return null;
}

function normalizeVietnameseLabel(value: string) {
  return value.toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}
