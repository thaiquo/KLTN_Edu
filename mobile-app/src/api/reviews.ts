import { api } from './client';

export interface StudentClassReview {
  id: number;
  studentId: number;
  tutorId: number;
  classRoomId: number;
  rating: number;
  comment: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MyReviewStatus {
  canReview: boolean;
  reviewExists: boolean;
  reason?: string | null;
  review?: StudentClassReview | null;
}

export const reviewsApi = {
  myStatus: (classId: number) => api.request<MyReviewStatus>(`/api/learning/reviews/classes/${classId}/my`),
  create: (classId: number, rating: number, comment: string) => api.request<StudentClassReview>(`/api/learning/reviews/classes/${classId}/my`, {
    method: 'POST', body: JSON.stringify({ rating, comment }),
  }),
  update: (classId: number, rating: number, comment: string) => api.request<StudentClassReview>(`/api/learning/reviews/classes/${classId}/my`, {
    method: 'PUT', body: JSON.stringify({ rating, comment }),
  }),
};
