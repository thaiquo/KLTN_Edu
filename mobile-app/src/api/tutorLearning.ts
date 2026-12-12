import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';
import { api } from './client';
import type { ClassSession, DownloadUrl, SessionAttendance, SessionFile } from './studentLearning';

export interface TutorClass {
  id: number;
  name: string;
  description?: string | null;
  learningMode: 'ONLINE' | 'OFFLINE' | string;
  meetingLink?: string | null;
  address?: string | null;
  status: string;
  maxStudents?: number | null;
  acceptedCount?: number | null;
  availableSlots?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  totalSessions?: number | null;
  generatedSessionCount?: number | null;
  completedSessionCount?: number | null;
  registration?: { subjectName?: string | null } | null;
  level?: { name?: string | null } | null;
  schedules?: Array<{ id?: number; dayOfWeek: number; startTime: string; endTime: string }>;
}

export interface TutorUploadAsset {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  file?: File;
}

export interface UpdateSessionPayload {
  topic?: string | null;
  assignmentTitle?: string | null;
  assignmentDescription?: string | null;
  assignmentFileUrl?: string | null;
  assignmentDueAt?: string | null;
  submissionRequired?: boolean | null;
  lateSubmissionAllowed?: boolean | null;
  materialUrl?: string | null;
  materialDescription?: string | null;
  assignmentExternalUrl?: string | null;
  materialExternalUrl?: string | null;
}

export interface TutorHomeworkItem {
  sessionId: number;
  classRoomId: number;
  classTitle: string;
  sequenceNumber?: number | null;
  assignmentTitle?: string | null;
  assignmentDueAt?: string | null;
  totalStudents?: number | null;
  submittedCount?: number | null;
  gradedCount?: number | null;
  submissions?: SessionAttendance[];
}

function multipartFiles(assets: TutorUploadAsset[]) {
  const body = new FormData();
  for (const asset of assets) {
    const file = Platform.OS === 'web' ? asset.file : new ExpoFile(asset.uri);
    if (!file) throw new Error(`Không thể đọc file ${asset.name}. Vui lòng chọn lại.`);
    body.append('files', file as Blob, asset.name);
  }
  return body;
}

export const tutorLearningApi = {
  classes: () => api.request<TutorClass[]>('/api/learning/tutor/classes'),
  classDetail: (classId: number) => api.request<TutorClass>(`/api/learning/tutor/classes/${classId}`),
  sessions: (classId: number) => api.request<ClassSession[]>(`/api/learning/classes/${classId}/sessions`),
  tutorCheckIn: (sessionId: number) => api.request<ClassSession>(`/api/learning/sessions/${sessionId}/tutor-attendance`, {
    method: 'POST', body: JSON.stringify({}),
  }),
  updateSession: (sessionId: number, payload: UpdateSessionPayload) => api.request<ClassSession>(`/api/learning/sessions/${sessionId}/details`, {
    method: 'PUT', body: JSON.stringify(payload),
  }),
  attendances: (sessionId: number) => api.request<SessionAttendance[]>(`/api/learning/sessions/${sessionId}/attendances`),
  grade: (sessionId: number, attendanceId: number, gradeScore: string, tutorFeedback: string) => api.request<SessionAttendance>(`/api/learning/sessions/${sessionId}/attendances/${attendanceId}/grade`, {
    method: 'PUT', body: JSON.stringify({ gradeScore, tutorFeedback }),
  }),
  uploadAssignmentFiles: (sessionId: number, assets: TutorUploadAsset[]) => api.request<SessionFile[]>(`/api/learning/sessions/${sessionId}/assignment-files`, {
    method: 'POST', body: multipartFiles(assets), timeoutMs: 90_000,
  }),
  deleteSessionFile: (sessionId: number, fileId: number) => api.request<void>(`/api/learning/sessions/${sessionId}/files/${fileId}`, { method: 'DELETE' }),
  sessionFileDownload: (sessionId: number, fileId: number) => api.request<DownloadUrl>(`/api/learning/sessions/${sessionId}/files/${fileId}/download-url`),
  submissionDownload: (sessionId: number, attendanceId: number) => api.request<DownloadUrl>(`/api/learning/sessions/${sessionId}/attendances/${attendanceId}/submission-download-url`),
  homeworkOverview: () => api.request<TutorHomeworkItem[]>('/api/learning/tutor/homework-overview'),
};
