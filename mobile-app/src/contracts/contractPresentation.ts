import type { AgreementSummary } from '../api/studentContracts';

export type ContractFilter = 'ACTIVE' | 'ACTION' | 'COMPLETED' | 'ALL';

const labels: Record<string, string> = {
  DRAFT: 'Bản nháp', PENDING_TUTOR_ACCEPTANCE: 'Chờ gia sư ký', PENDING_STUDENT_ACCEPTANCE: 'Chờ học viên ký',
  PREPARING_BLOCKCHAIN: 'Đang ghi nhận on-chain', WAITING_PAYMENT: 'Chờ nạp cọc', PAYMENT_CONFIRMING: 'Đang xác nhận on-chain',
  ACTIVE: 'Đang hiệu lực', COMPLETED: 'Đã hoàn thành', CANCELLED: 'Đã hủy', EXPIRED: 'Đã hết hạn',
};

export function contractStatusLabel(status: string) { return labels[status] || status; }

export function contractStatusTone(status: string) {
  if (status === 'ACTIVE') return { foreground: '#17765b', background: '#e6f5ef' };
  if (['DRAFT', 'PENDING_TUTOR_ACCEPTANCE', 'PENDING_STUDENT_ACCEPTANCE', 'PREPARING_BLOCKCHAIN', 'WAITING_PAYMENT', 'PAYMENT_CONFIRMING'].includes(status)) return { foreground: '#8b5a15', background: '#fff4d9' };
  if (status === 'COMPLETED') return { foreground: '#2463ae', background: '#e8f1fb' };
  return { foreground: '#8b4250', background: '#f9e8eb' };
}
export function filterContracts(items: AgreementSummary[], filter: ContractFilter) {
  if (filter === 'ALL') return items;
  if (filter === 'ACTIVE') return items.filter(item => item.status === 'ACTIVE');
  if (filter === 'ACTION') return items.filter(item => ['DRAFT', 'PENDING_TUTOR_ACCEPTANCE', 'PENDING_STUDENT_ACCEPTANCE', 'PREPARING_BLOCKCHAIN', 'WAITING_PAYMENT', 'PAYMENT_CONFIRMING'].includes(item.status));
  return items.filter(item => item.status === 'COMPLETED');
}
export function formatUsdc(value: number, token = 'USDC') {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value || 0)} ${token}`;
}

