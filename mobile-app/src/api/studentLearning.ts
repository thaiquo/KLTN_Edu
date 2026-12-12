import { api } from './client';
import type { ClassSchedule, PublicClassDetail } from './publicClasses';

export type EnrollmentStatus = 'PENDING' | 'ACCEPTED' | 'ENROLLED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | string;

export interface EnrollmentRequest {
  id: number;
  classRoomId: number;
  className: string;
  tutorEmail?: string | null;
  tutorFullName?: string | null;
  studentWallet?: string | null;
  agreementId?: string | null;
  status: EnrollmentStatus;
  classRoomStatus?: string | null;
  terminationCutoffSession?: number | null;
  note?: string | null;
  rejectReason?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface EnrollClassPayload {
  joinKey?: string;
  note?: string;
  studentName: string;
  studentPhone: string;
  studentWallet: string;
  studentDateOfBirth: string;
  studentAddress: string;
}

export interface RecurringSchedule {
  classRoomId: number;
  className: string;
  tutorEmail?: string | null;
  tutorFullName?: string | null;
  meetingLink?: string | null;
  address?: string | null;
  learningMode?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  startDate?: string | null;
  endDate?: string | null;
  enrollmentStatus: EnrollmentStatus;
}

export interface ScheduleSession {
  sessionId: number;
  classRoomId: number;
  className: string;
  tutorFullName?: string | null;
  sequenceNumber?: number | null;
  topic?: string | null;
  sessionDate: string;
  dayOfWeek?: number | null;
  startTime: string;
  endTime: string;
  status: string;
  assignmentLocked?: boolean;
  attendanceStopped?: boolean;
  classStatus?: string | null;
  enrollmentStatus?: EnrollmentStatus;
}

export interface StudentSchedule {
  recurringSchedules: RecurringSchedule[];
  sessions: ScheduleSession[];
  upcomingSessions?: ScheduleSession[];
}

export interface SessionFile {
  id: number;
  sessionId: number;
  fileCategory?: string | null;
  fileName: string;
  fileSize?: number | null;
  contentType?: string | null;
}

export interface ClassSession {
  id: number;
  classRoomId: number;
  sequenceNumber: number;
  topic?: string | null;
  sessionDate: string;
  startTime: string;
  endTime: string;
  assignmentTitle?: string | null;
  assignmentDescription?: string | null;
  assignmentFileUrl?: string | null;
  assignmentDueAt?: string | null;
  submissionRequired?: boolean | null;
  lateSubmissionAllowed?: boolean | null;
  assignmentExternalUrl?: string | null;
  materialUrl?: string | null;
  materialDescription?: string | null;
  materialExternalUrl?: string | null;
  status: string;
  myCheckedIn?: boolean | null;
  tutorCheckedIn?: boolean | null;
  myFinalOutcome?: string | null;
  assignmentFiles?: SessionFile[];
  materialFiles?: SessionFile[];
  attendanceStopped?: boolean | null;
}

export interface SessionAttendance {
  id: number;
  sessionId: number;
  studentId: number;
  studentName?: string | null;
  studentEmail?: string | null;
  tutorChecked?: boolean | null;
  tutorCheckedAt?: string | null;
  studentChecked?: boolean | null;
  studentCheckedAt?: string | null;
  submissionText?: string | null;
  submissionFileUrl?: string | null;
  submittedAt?: string | null;
  gradeScore?: string | null;
  tutorFeedback?: string | null;
  gradedAt?: string | null;
  isLateSubmission?: boolean | null;
  attendanceLocked?: boolean | null;
  submissionFileName?: string | null;
  submissionFileSize?: number | null;
}

export interface StudentMeetingLink {
  status: 'READY' | 'MISSING' | string;
  meetingLink?: string | null;
}

export interface ClassroomMaterial {
  id: number;
  classRoomId: number;
  title: string;
  description?: string | null;
  externalUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  contentType?: string | null;
  createdAt?: string | null;
}

export interface DownloadUrl {
  downloadUrl: string;
  fileName?: string | null;
  contentType?: string | null;
}

export const studentLearningApi = {
  enroll: (classId: number, payload: EnrollClassPayload) => api.request<EnrollmentRequest>(`/api/learning/v1/classes/${classId}/enroll`, {
    method: 'POST', body: JSON.stringify(payload),
  }),
  requests: () => api.request<EnrollmentRequest[]>('/api/learning/v1/enrollment-requests/my-requests'),
  cancelRequest: (requestId: number) => api.request<EnrollmentRequest>(`/api/learning/v1/enrollment-requests/${requestId}/cancel`, { method: 'POST' }),
  classes: () => api.request<PublicClassDetail[]>('/api/learning/student/classes'),
  schedule: () => api.request<StudentSchedule>('/api/learning/v1/student/schedule'),
  sessions: (classId: number) => api.request<ClassSession[]>(`/api/learning/classes/${classId}/sessions`),
  studentCheckIn: (sessionId: number) => api.request<SessionAttendance>(`/api/learning/sessions/${sessionId}/student-checkin`, { method: 'POST' }),
  studentMeetingLink: (sessionId: number) => api.request<StudentMeetingLink>(`/api/learning/sessions/${sessionId}/student-meeting-link`),
  materials: (classId: number) => api.request<ClassroomMaterial[]>(`/api/learning/classes/${classId}/materials`),
  materialDownload: (classId: number, materialId: number) => api.request<DownloadUrl>(`/api/learning/classes/${classId}/materials/${materialId}/download-url`),
  syllabusDownload: (classId: number) => api.request<DownloadUrl>(`/api/learning/classes/${classId}/syllabus/download-url`),
};

export type { ClassSchedule };
