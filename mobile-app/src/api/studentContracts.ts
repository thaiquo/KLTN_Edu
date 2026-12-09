import { api } from './client';

export type AgreementStatus = 'DRAFT' | 'PENDING_TUTOR_ACCEPTANCE' | 'PENDING_STUDENT_ACCEPTANCE' | 'PREPARING_BLOCKCHAIN' | 'WAITING_PAYMENT' | 'PAYMENT_CONFIRMING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | string;

export interface AgreementSummary {
  id: string;
  onchainAgreementId: string | null;
  classroomId: number;
  className?: string | null;
  studentId?: number | null;
  studentName?: string | null;
  studentWallet?: string | null;
  tutorId?: number | null;
  tutorName?: string | null;
  tutorEmail?: string | null;
  tutorWallet?: string | null;
  platformWallet?: string | null;
  tokenSymbol: string;
  totalAmountUsdc: number;
  pricePerSessionUsdc: number;
  totalSessions: number;
  settledSessions: number;
  status: AgreementStatus;
  createdAt: string;
  paymentDeadline: string | null;
  chainId?: number | null;
  escrowContractAddress?: string | null;
  onchainFunded?: boolean;
  legacyUnreconciled?: boolean;
  terminationPending?: boolean;
  fundedTxHash?: string | null;
  remainingDeposit?: number;
  remainingAmountUsdc?: number;
  releasedAmountUsdc?: number;
  refundedAmountUsdc?: number;
}

export interface SettlementDto {
  id: string;
  sessionId: number;
  outcome: string;
  amountUsdc: number;
  tutorAmountUsdc: number;
  platformAmountUsdc: number;
  studentRefundUsdc: number;
  status: string;
  proposeTxHash: string | null;
  finalizeTxHash: string | null;
  disputeDeadline: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface BlockchainTxDto {
  id: string;
  action: string;
  transactionHash: string | null;
  status: string;
  blockNumber: number | null;
  receiptStatus: number | null;
  agreementId: string | null;
  settlementId: string | null;
  chainId: number;
  createdAt: string;
  updatedAt: string;
  errorMessage: string | null;
}

export interface TerminationRefundView {
  request: { id: string; wholeClass: boolean; createdAt: string };
  items: Array<{
    agreementId: string;
    status: string;
    transactionHash: string | null;
    refundedUnits: string | null;
    tokenDecimals: number;
    updatedAt?: string | null;
  }>;
}

export interface AgreementDetail {
  summary: AgreementSummary;
  termsHash: string;
  contractVersion: number;
  totalPriceVnd: number;
}

export interface ContractDocumentArtifact {
  agreementId: string;
  contractVersion: number;
  templateVersion: string;
  status: 'GENERATING' | 'READY' | 'FAILED';
  pdfAvailable: boolean;
  pdfSha256: string | null;
  pdfSize: number | null;
  generatedAt: string | null;
  failureMessage: string | null;
}

export interface ContractDocumentView {
  agreementId: string;
  onchainAgreementId: string | null;
  className?: string | null;
  tutor: { walletAddress?: string | null };
  student: { walletAddress?: string | null };
  platform: {
    walletAddress?: string | null;
    chainId: number | null;
    escrowContractAddress: string | null;
    tokenAddress: string | null;
  };
  financialTerms: {
    tokenSymbol: string;
    tokenDecimals: number;
    totalAmountUsdc: string;
    pricePerSessionUsdc: string;
    totalSessions: number;
  };
  termsHash: string;
  contractVersion: number;
  status: AgreementStatus;
  createdAt: string;
  paymentDeadline: string | null;
  tutorSignature?: { signed: boolean } | null;
  studentSignature?: { signed: boolean } | null;
}

export interface PagedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  last: boolean;
}

export const studentContractsApi = {
  list: (page = 0, size = 100) => api.request<PagedResponse<AgreementSummary>>(`/api/contracts/agreements?page=${page}&size=${size}`),
  detail: (id: string) => api.request<AgreementDetail>(`/api/contracts/agreements/${encodeURIComponent(id)}`),
  documentView: (id: string) => api.request<ContractDocumentView>(`/api/contracts/agreements/${encodeURIComponent(id)}/document-view`),
  artifact: (id: string) => api.request<ContractDocumentArtifact>(`/api/contracts/agreements/${encodeURIComponent(id)}/document-artifact`),
  sign: (id: string, payload: { walletAddress: string; signature: string }) => api.request<AgreementDetail>(`/api/contracts/agreements/${encodeURIComponent(id)}/sign`, {
    method: 'POST', body: JSON.stringify(payload),
  }),
  paymentSubmitted: (id: string, txHash: string) => api.request<AgreementDetail>(`/api/contracts/agreements/${encodeURIComponent(id)}/payment-submitted`, {
    method: 'POST', body: JSON.stringify({ txHash }),
  }),
  settlements: (id: string) => api.request<SettlementDto[]>(`/api/contracts/agreements/${encodeURIComponent(id)}/settlements`),
  transactions: (id: string) => api.request<BlockchainTxDto[]>(`/api/contracts/agreements/${encodeURIComponent(id)}/transactions`),
  terminationRefunds: () => api.request<TerminationRefundView[]>('/api/contracts/terminations/refunds'),
};
