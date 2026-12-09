import type { AgreementSummary, BlockchainTxDto, SettlementDto, TerminationRefundView } from '../api/studentContracts';

export type WalletLedgerKind = 'FUND' | 'SETTLEMENT' | 'REFUND' | 'OTHER';

export interface WalletLedgerEntry {
  id: string;
  agreementId: string;
  kind: WalletLedgerKind;
  title: string;
  className: string;
  status: string;
  amountUsdc: number | null;
  direction: 'IN' | 'OUT' | 'ESCROW' | null;
  transactionHash: string | null;
  detail?: string;
  createdAt: string;
}

export interface AgreementFinancialData {
  agreement: AgreementSummary;
  transactions: BlockchainTxDto[];
  settlements: SettlementDto[];
}

export function buildStudentWalletLedger(
  data: AgreementFinancialData[],
  terminationCases: TerminationRefundView[],
) {
  const entries: WalletLedgerEntry[] = [];
  const agreementById = new Map(data.map(item => [item.agreement.id, item.agreement]));

  for (const { agreement, transactions, settlements } of data) {
    if (agreement.legacyUnreconciled) continue;
    const className = agreement.className || `Lớp học #${agreement.classroomId}`;

    for (const transaction of transactions) {
      if (transaction.action === 'FINALIZE') continue;
      const isFunding = /DEPOSIT|FUND/i.test(transaction.action || '');
      entries.push({
        id: `transaction-${transaction.id}`,
        agreementId: agreement.id,
        kind: isFunding ? 'FUND' : 'OTHER',
        title: isFunding ? 'Ký quỹ học phí vào Smart Contract' : transactionActionLabel(transaction.action),
        className,
        status: transaction.status,
        amountUsdc: isFunding ? finiteAmount(agreement.totalAmountUsdc) : null,
        direction: isFunding ? 'OUT' : null,
        transactionHash: transaction.transactionHash,
        detail: transaction.errorMessage || undefined,
        createdAt: transaction.updatedAt || transaction.createdAt,
      });
    }

    for (const settlement of settlements) {
      const total = finiteAmount(settlement.amountUsdc) || 0;
      const distribution = settlementDistribution(settlement, total);
      const refund = distribution.studentRefund;
      const terminal = settlement.status === 'SETTLED' || settlement.status === 'REFUNDED';
      entries.push({
        id: `settlement-${settlement.id}`,
        agreementId: agreement.id,
        kind: refund > 0 ? 'REFUND' : 'SETTLEMENT',
        title: settlementTitle(settlement.status, settlement.sessionId, refund > 0, settlement.outcome),
        className,
        status: settlement.status,
        amountUsdc: refund > 0 ? refund : total || null,
        direction: refund > 0 ? 'IN' : 'ESCROW',
        transactionHash: terminal ? settlement.finalizeTxHash : settlement.proposeTxHash,
        detail: `Gia sư ${distribution.tutor} · Nền tảng ${distribution.platform} · Hoàn học viên ${refund} USDC`,
        createdAt: terminal ? (settlement.updatedAt || settlement.createdAt) : settlement.createdAt,
      });
    }
  }

  for (const termination of terminationCases) {
    for (const item of termination.items || []) {
      if (item.status !== 'COMPLETED' || !item.refundedUnits) continue;
      const agreement = agreementById.get(item.agreementId);
      if (!agreement || agreement.legacyUnreconciled) continue;
      const amount = Number(item.refundedUnits) / Math.pow(10, Number(item.tokenDecimals ?? 6));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      entries.push({
        id: `termination-${termination.request.id}-${item.agreementId}`,
        agreementId: item.agreementId,
        kind: 'REFUND',
        title: termination.request.wholeClass ? 'Hoàn cọc do hủy lớp' : 'Hoàn cọc do chấm dứt hợp đồng',
        className: agreement.className || `Lớp học #${agreement.classroomId}`,
        status: item.status,
        amountUsdc: amount,
        direction: 'IN',
        transactionHash: item.transactionHash,
        detail: 'Khoản cọc chưa sử dụng đã được hoàn về ví học viên.',
        createdAt: item.updatedAt || termination.request.createdAt,
      });
    }
  }

  return entries.sort((left, right) => dateValue(right.createdAt) - dateValue(left.createdAt));
}

export function studentWalletTotals(data: AgreementFinancialData[], entries: WalletLedgerEntry[]) {
  const valid = data.map(item => item.agreement).filter(item => item.onchainFunded && !item.legacyUnreconciled);
  return {
    deposited: valid.reduce((sum, item) => sum + (finiteAmount(item.totalAmountUsdc) || 0), 0),
    locked: valid.reduce((sum, item) => sum + (finiteAmount(item.remainingDeposit ?? item.remainingAmountUsdc) || 0), 0),
    released: valid.reduce((sum, item) => sum + (finiteAmount(item.releasedAmountUsdc) || 0), 0),
    refunded: entries.filter(item => item.kind === 'REFUND' && ['SETTLED', 'REFUNDED', 'COMPLETED'].includes(item.status))
      .reduce((sum, item) => sum + (item.amountUsdc || 0), 0),
  };
}

function settlementTitle(status: string, sessionId: number, hasRefund: boolean, outcome: string) {
  const prefix = `Buổi #${sessionId} · ${outcomeLabel(outcome)}`;
  if (status === 'PROPOSED') return `${prefix} · Chờ quyết toán 24 giờ`;
  if (status === 'DISPUTED' || status === 'DISPUTE_OPENING') return `${prefix} · Đang giữ do khiếu nại`;
  if (status === 'FINALIZE_PENDING' || status === 'FAILED_RETRYABLE') return `${prefix} · Đang giải ngân`;
  return hasRefund ? `${prefix} · Đã hoàn tiền` : `${prefix} · Đã quyết toán`;
}

function outcomeLabel(outcome: string) {
  if (outcome === 'BOTH_PRESENT') return 'Hai bên có mặt';
  if (outcome === 'STUDENT_ABSENT_TUTOR_PRESENT') return 'Học viên vắng';
  if (outcome === 'TUTOR_ABSENT') return 'Gia sư vắng';
  return outcome || 'Chưa có kết quả';
}

function transactionActionLabel(action: string) {
  if (action === 'REGISTER') return 'Đăng ký hợp đồng on-chain';
  if (action === 'CANCEL') return 'Xử lý hủy hợp đồng on-chain';
  if (action === 'PROPOSE') return 'Đề xuất quyết toán on-chain';
  if (action === 'OPEN_DISPUTE') return 'Mở khiếu nại on-chain';
  return action ? `Giao dịch ${action}` : 'Giao dịch Smart Contract';
}

function settlementDistribution(settlement: SettlementDto, total: number) {
  let tutor = finiteAmount(settlement.tutorAmountUsdc) || 0;
  let platform = finiteAmount(settlement.platformAmountUsdc) || 0;
  let studentRefund = finiteAmount(settlement.studentRefundUsdc) || 0;
  const pending = ['PROPOSED', 'FINALIZE_PENDING', 'FAILED_RETRYABLE', 'DISPUTED', 'DISPUTE_OPENING'].includes(settlement.status);
  if (pending && total > 0 && tutor === 0 && platform === 0 && studentRefund === 0) {
    if (settlement.outcome === 'BOTH_PRESENT') {
      tutor = roundMoney(total * .85); platform = roundMoney(total * .15);
    } else if (settlement.outcome === 'STUDENT_ABSENT_TUTOR_PRESENT') {
      tutor = roundMoney(total * .45); platform = roundMoney(total * .10); studentRefund = roundMoney(total * .45);
    } else if (settlement.outcome === 'TUTOR_ABSENT') {
      studentRefund = total;
    }
  }
  return { tutor, platform, studentRefund };
}

function roundMoney(value: number) { return Math.round(value * 100) / 100; }

function finiteAmount(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function dateValue(value: string) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}
