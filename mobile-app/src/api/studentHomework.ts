import { api } from './client';
import type { DownloadUrl, SessionFile } from './studentLearning';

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
};
