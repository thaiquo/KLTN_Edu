import { api } from './client';

export type LearningMode = 'ONLINE' | 'OFFLINE';
export type ClassStatus = 'DRAFT' | 'PENDING' | 'PUBLISHED' | 'LOCKED' | 'COMPLETED' | 'CLOSED' | 'REJECTED' | 'CANCELLED';

export interface ClassSchedule {
  id?: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface RegistrationBrief {
  id: number;
  programTypeId?: number | null;
  programTypeName?: string | null;
  educationLevelId?: number | null;
  educationLevelName?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  subjectId?: number | null;
  subjectName?: string | null;
  subjectCode?: string | null;
  tuitionMin?: number | null;
  tuitionMax?: number | null;
}

export interface PublicClassCard {
  id: number;
  publicShareId?: string | null;
  tutorSubjectRegistrationId?: number | null;
  registration?: RegistrationBrief | null;
  level?: { id: number; name: string; code?: string | null } | null;
  tutorProfileId?: number | null;
  tutorUserId?: number | null;
  tutorFullName?: string | null;
  name: string;
  description?: string | null;
  learningMode: LearningMode;
  address?: string | null;
  maxStudents: number;
  acceptedCount?: number | null;
  availableSlots?: number | null;
  isBufferPoolFull?: boolean | null;
  pricePerSession: number;
  totalPrice?: number | null;
  sessionsPerWeek?: number | null;
  durationPerSessionMinutes?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  totalSessions?: number | null;
  joinMode?: 'OPEN_REQUEST' | 'INVITE_KEY' | string | null;
  status: ClassStatus | string;
  averageRating?: number | null;
  reviewCount?: number | null;
  schedules?: ClassSchedule[];
  topicChips?: string[];
  createdAt?: string | null;
}

export interface PublicClassDetail extends PublicClassCard {
  tutorEmail?: string | null;
  meetingLink?: string | null;
  maxPendingRequests?: number | null;
  pendingCount?: number | null;
  chapters?: Array<{ id?: number; title: string; description?: string | null; expectedSessions?: number | null; orderIndex?: number | null }>;
  syllabusMode?: string | null;
  syllabusFileUrl?: string | null;
  terminationCutoffSession?: number | null;
  generatedSessionCount?: number | null;
  completedSessionCount?: number | null;
  cancelledSessionCount?: number | null;
}

export interface PublicClassPage {
  content: PublicClassCard[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  sort: string;
}

export interface PublicClassFilters {
  keyword?: string;
  teachingMode?: string;
  minPrice?: string;
  maxPrice?: string;
  weekdays?: string[];
  startTime?: string;
  endTime?: string;
  availableOnly?: boolean;
  tutorProfileId?: number;
  page?: number;
  size?: number;
  sort?: string;
}

function query(filters: PublicClassFilters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === false) return;
    if (Array.isArray(value)) value.forEach(item => params.append(key, item));
    else params.set(key, String(value));
  });
  return params.toString();
}

export const publicClassesApi = {
  list: (filters: PublicClassFilters = {}) => {
    const search = query(filters);
    return api.request<PublicClassPage>(`/api/learning/public/classes${search ? `?${search}` : ''}`, { anonymous: true });
  },
  detail: (id: number) => api.request<PublicClassDetail>(`/api/learning/public/classes/${id}`, { anonymous: true }),
  shared: (publicShareId: string) => api.request<PublicClassDetail>(`/api/learning/public/classes/shared/${encodeURIComponent(publicShareId)}`, { anonymous: true }),
};
