import { api } from './client';
import type { ClassSchedule, LearningMode, PublicClassCard } from './publicClasses';

export interface AiClassRequirement {
  subjectHint?: string | null;
  levelHint?: string | null;
  teachingMode?: LearningMode | null;
  learningGoal?: string | null;
  weakTopics?: string[];
  classPreferences?: string[];
  locationHint?: string | null;
  budget?: { min?: number | null; max?: number | null; target?: number | null; approximate?: boolean } | null;
  availableSchedules?: Array<{ dayOfWeek?: number | null; startTime?: string | null; endTime?: string | null; timeOfDayHint?: string | null }>;
  subject?: { id: number; name: string; code?: string | null } | null;
  level?: { id: number; name: string; code?: string | null } | null;
}

export interface AiClarification {
  field: string;
  reason?: string;
  blocking: boolean;
  question?: string;
  options?: Array<{ id?: number; name?: string; value?: string; code?: string }>;
  freeTextAllowed?: boolean;
}

export interface AiClassGrounding {
  status: string;
  coreSearchReady: boolean;
  requirement: AiClassRequirement;
  clarifications?: AiClarification[];
}

export interface AiClassResult {
  classId: number;
  tutorProfileId?: number | null;
  tutorFullName?: string | null;
  name: string;
  description?: string | null;
  teachingMode: LearningMode;
  address?: string | null;
  subject?: { subjectId?: number; subjectName?: string; categoryName?: string } | null;
  level?: { levelId?: number; levelName?: string } | null;
  pricePerSession: number;
  sessionsPerWeek?: number | null;
  durationPerSessionMinutes?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  totalSessions?: number | null;
  availableSlots?: number | null;
  averageRating?: number | null;
  reviewCount?: number | null;
  schedules?: ClassSchedule[];
  topicChips?: string[];
  matchPercentage: number;
  matchingReasons?: string[];
  mismatchReasons?: string[];
}

export interface AiClassMatchResponse {
  totalCandidates: number;
  eligibleCandidates: number;
  rankingMode?: string;
  results: AiClassResult[];
}

export function aiResultAsClass(item: AiClassResult): PublicClassCard {
  return {
    id: item.classId,
    tutorProfileId: item.tutorProfileId,
    tutorFullName: item.tutorFullName,
    name: item.name,
    description: item.description,
    learningMode: item.teachingMode,
    address: item.address,
    registration: item.subject ? { id: 0, subjectId: item.subject.subjectId, subjectName: item.subject.subjectName, categoryName: item.subject.categoryName } : null,
    level: item.level?.levelId ? { id: item.level.levelId, name: item.level.levelName || 'Trình độ phù hợp' } : null,
    maxStudents: Number(item.availableSlots || 0),
    availableSlots: item.availableSlots,
    pricePerSession: item.pricePerSession,
    sessionsPerWeek: item.sessionsPerWeek,
    durationPerSessionMinutes: item.durationPerSessionMinutes,
    startDate: item.startDate,
    endDate: item.endDate,
    totalSessions: item.totalSessions,
    status: 'PUBLISHED',
    averageRating: item.averageRating,
    reviewCount: item.reviewCount,
    schedules: item.schedules,
    topicChips: item.topicChips,
  };
}

export const aiClassesApi = {
  analyze: (message: string) => api.request<{ status: string; requirement?: AiClassRequirement }>('/api/ai/classes/analyze', { method: 'POST', body: JSON.stringify({ message }), timeoutMs: 45_000 }),
  ground: (requirement: AiClassRequirement) => api.request<AiClassGrounding>('/api/ai/classes/ground', { method: 'POST', body: JSON.stringify({ requirement }), timeoutMs: 30_000 }),
  match: (requirement: AiClassRequirement, topK = 20) => api.request<AiClassMatchResponse>('/api/ai/classes/match', { method: 'POST', body: JSON.stringify({ requirement, topK }), timeoutMs: 45_000 }),
};
