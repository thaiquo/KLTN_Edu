import type { DisputeUploadAsset } from '../api/studentDisputes';

export const MAX_DISPUTE_REASON = 2000;
export const MAX_DISPUTE_FILE_BYTES = 50 * 1024 * 1024;

export const DISPUTE_MIME_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav',
  'application/pdf', 'text/plain', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export function validateDisputeDraft(reason: string, file: DisputeUploadAsset | null) {
  const normalized = reason.trim();
  if (!normalized) return 'Vui lòng mô tả rõ sự việc cần khiếu nại.';
  if (normalized.length > MAX_DISPUTE_REASON) return `Lý do không được vượt quá ${MAX_DISPUTE_REASON.toLocaleString('vi-VN')} ký tự.`;
  if (file?.size && file.size > MAX_DISPUTE_FILE_BYTES) return 'File minh chứng không được vượt quá 50 MB.';
  if (file && !DISPUTE_MIME_TYPES.includes(file.mimeType.toLowerCase() as typeof DISPUTE_MIME_TYPES[number])) {
    return 'Định dạng file chưa được hỗ trợ. Hãy chọn ảnh, video, audio, PDF, TXT, Word hoặc Excel.';
  }
  return null;
}

export function disputeStatus(status: string) {
  switch (status) {
    case 'OPENING': return { label: 'Đang ghi nhận on-chain', foreground: '#8b5a15', background: '#fff4d8' };
    case 'OPEN': return { label: 'Đang chờ giải trình/xử lý', foreground: '#9a4b18', background: '#fff0e4' };
    case 'UNDER_REVIEW': return { label: 'Đang thẩm định', foreground: '#245a9b', background: '#e8f1fb' };
    case 'RESOLUTION_PENDING': return { label: 'Đang xác nhận phán quyết', foreground: '#5f4a9c', background: '#f0ecff' };
    case 'APPROVED': return { label: 'Khiếu nại được chấp thuận', foreground: '#17765b', background: '#e7f8f1' };
    case 'REJECTED': return { label: 'Khiếu nại bị bác bỏ', foreground: '#8d3948', background: '#fff0f2' };
    case 'FAILED_RETRYABLE': return { label: 'Giao dịch cần hệ thống thử lại', foreground: '#bb3f52', background: '#fff0f2' };
    default: return { label: status || 'Chưa xác định', foreground: '#64737f', background: '#eef2f4' };
  }
}

export function formatDisputeTime(value: string | null | undefined) {
  if (!value) return 'Chưa cập nhật';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

export function evidenceName(objectKey: string) {
  const raw = objectKey.slice(objectKey.lastIndexOf('/') + 1);
  return raw.length > 37 && raw.charAt(36) === '-' ? raw.slice(37) : raw;
}
