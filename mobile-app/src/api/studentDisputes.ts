import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';
import { api } from './client';
import type { PagedResponse } from './studentContracts';

export interface EligibleDisputeSession {
  agreementId: string;
  classroomId: number;
  className: string | null;
  studentName: string | null;
  sessionId: number;
  disputeDeadline: string;
}

export interface DisputeEvidenceItem {
  id: string;
  submittedByRole: 'STUDENT' | 'TUTOR';
  objectKey: string;
  contentType: string | null;
  sha256: string;
  createdAt: string | null;
}

export interface StudentDispute {
  id: string;
  agreementId: string;
  onchainAgreementId: string | null;
  settlementId: string;
  sessionId: number;
  complainantId: number;
  complainantRole: 'STUDENT';
  type: string;
  reason: string;
  status: string;
  submittedAt: string;
  resolution: string | null;
  resolutionReason: string | null;
  resolvedByEmail: string | null;
  resolvedByRole: string | null;
  resolvedAt: string | null;
  openTxHash: string | null;
  resolveTxHash: string | null;
  tutorResponseDeadline: string | null;
  readyForResolution: boolean;
  studentEvidenceObjectKey: string | null;
  studentEvidenceContentType: string | null;
  studentEvidenceSha256: string | null;
  studentWallet: string | null;
  tutorWallet: string | null;
  classroomReviewerEmail: string | null;
  disputeDeadline: string | null;
  createdAt: string;
  evidenceItems: DisputeEvidenceItem[];
  classroomId?: number | null;
  className?: string | null;
  studentName?: string | null;
  tutorName?: string | null;
  sessionPriceUsdc?: number | null;
  escalationStatus?: string | null;
}

export interface DisputeUploadAsset {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  file?: File;
}

export interface OpenDisputeResponse {
  success: boolean;
  agreementId: string;
  settlementId: string;
  transactionStatus: string;
  filename?: string;
  sha256?: string;
}

type EligibilityFilter = { page?: number; size?: number; sessionId?: number; classroomId?: number };

function queryString(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined) params.set(key, String(value));
  });
  return params.toString();
}

export const studentDisputesApi = {
  eligible: (filter: EligibilityFilter = {}) => {
    const query = queryString({ page: filter.page ?? 0, size: filter.size ?? 50, sessionId: filter.sessionId, classroomId: filter.classroomId });
    return api.request<PagedResponse<EligibleDisputeSession>>(`/api/contracts/disputes/eligible-sessions?${query}`);
  },
  list: (page = 0, size = 50) => api.request<PagedResponse<StudentDispute>>(`/api/contracts/disputes?page=${page}&size=${size}`),
  detail: (id: string) => api.request<StudentDispute>(`/api/contracts/disputes/${encodeURIComponent(id)}`),
  openText: (agreementId: string, sessionId: number, reason: string) => api.request<OpenDisputeResponse>(
    `/api/contracts/agreements/${encodeURIComponent(agreementId)}/settlements/${sessionId}/dispute`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  ),
  openWithFile: (agreementId: string, sessionId: number, reason: string, asset: DisputeUploadAsset) => {
    const body = new FormData();
    const file = Platform.OS === 'web' ? asset.file : new ExpoFile(asset.uri);
    if (!file) throw new Error('Không tìm thấy file minh chứng đã chọn. Vui lòng chọn lại.');
    body.append('reason', reason);
    body.append('file', file as Blob, asset.name);
    return api.request<OpenDisputeResponse>(
      `/api/contracts/agreements/${encodeURIComponent(agreementId)}/settlements/${sessionId}/dispute-file`,
      { method: 'POST', body, timeoutMs: 90_000 },
    );
  },
};
