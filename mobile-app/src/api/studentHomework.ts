import { api } from './client';
import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';
import type { DownloadUrl, SessionFile } from './studentLearning';

export interface HomeworkUploadAsset {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  file?: File;
}

export interface HomeworkSubmissionResponse {
  id: number;
  sessionId: number;
  submittedAt?: string | null;
  submissionText?: string | null;
  submissionFileUrl?: string | null;
  submissionFileName?: string | null;
  submissionFileSize?: number | null;
  isLateSubmission?: boolean | null;
}

export interface StudentHomeworkItem {
  sessionId: number;
  attendanceId?: number | null;
  classRoomId: number;
  classTitle: string;
  tutorName?: string | null;
  sequenceNumber?: number | null;
  topic?: string | null;
  sessionDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  assignmentTitle?: string | null;
  assignmentDescription?: string | null;
  assignmentFileUrl?: string | null;
  assignmentDueAt?: string | null;
  submissionRequired?: boolean | null;
  lateSubmissionAllowed?: boolean | null;
  studentCheckedIn?: boolean | null;
  submissionText?: string | null;
  submissionFileUrl?: string | null;
  submittedAt?: string | null;
  gradeScore?: string | null;
  tutorFeedback?: string | null;
  gradedAt?: string | null;
  status: string;
  assignmentFiles?: SessionFile[];
  materialFiles?: SessionFile[];
  assignmentExternalUrl?: string | null;
  materialUrl?: string | null;
  materialDescription?: string | null;
  materialExternalUrl?: string | null;
  submissionFileName?: string | null;
  submissionFileSize?: number | null;
  isLateSubmission?: boolean | null;
  submissionBlockedByDeadline?: boolean | null;
}

export const studentHomeworkApi = {
  overview: () => api.request<StudentHomeworkItem[]>('/api/learning/student/homework-overview'),
  sessionFileDownload: (sessionId: number, fileId: number) => api.request<DownloadUrl>(`/api/learning/sessions/${sessionId}/files/${fileId}/download-url`),
  submissionDownload: (sessionId: number, attendanceId: number) => api.request<DownloadUrl>(`/api/learning/sessions/${sessionId}/attendances/${attendanceId}/submission-download-url`),
  submitFile: (sessionId: number, asset: HomeworkUploadAsset, submissionText?: string, submissionFileUrl?: string) => {
    const body = new FormData();
    const file = Platform.OS === 'web' ? asset.file : new ExpoFile(asset.uri);
    if (!file) throw new Error('Không tìm thấy file đã chọn. Vui lòng chọn lại.');
    body.append('file', file as Blob, asset.name);
    if (submissionText?.trim()) body.append('submissionText', submissionText.trim());
    if (submissionFileUrl?.trim()) body.append('submissionFileUrl', submissionFileUrl.trim());
    return api.request<HomeworkSubmissionResponse>(`/api/learning/sessions/${sessionId}/homework-submission-file`, {
      method: 'POST', body, timeoutMs: 60_000,
    });
  },
  submitText: (sessionId: number, submissionText: string, submissionFileUrl: string) => api.request<HomeworkSubmissionResponse>(`/api/learning/sessions/${sessionId}/homework-submission`, {
    method: 'POST', body: JSON.stringify({ submissionText, submissionFileUrl }),
  }),
  removeSubmission: (sessionId: number) => api.request<HomeworkSubmissionResponse>(`/api/learning/sessions/${sessionId}/homework-submission`, { method: 'DELETE' }),
};
