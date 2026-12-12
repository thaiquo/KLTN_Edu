import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAssignmentDueAt, normalizeTutorGradeForApi, validateAssignmentUpload, validateTutorGrade } from './tutorTeaching.ts';

test('normalizes a valid local homework deadline without changing its wall-clock value', () => {
  assert.equal(normalizeAssignmentDueAt('2026-12-15 20:30'), '2026-12-15T20:30:00');
  assert.equal(normalizeAssignmentDueAt('2026-12-15T20:30'), '2026-12-15T20:30:00');
});

test('rejects invalid or impossible homework deadlines', () => {
  assert.equal(normalizeAssignmentDueAt('15/12/2026 20:30'), null);
  assert.equal(normalizeAssignmentDueAt('2026-02-31 20:30'), null);
  assert.equal(normalizeAssignmentDueAt('2026-12-15 25:00'), null);
});

test('accepts numeric and pass-fail grades with mandatory feedback', () => {
  assert.equal(validateTutorGrade('8,5', 'Làm bài tốt.'), null);
  assert.equal(validateTutorGrade('Đạt', 'Đúng yêu cầu.'), null);
  assert.equal(validateTutorGrade('Chưa đạt', 'Cần làm lại.'), null);
  assert.equal(normalizeTutorGradeForApi('Đạt'), 'Dat');
  assert.equal(normalizeTutorGradeForApi('Chưa đạt'), 'Chua dat');
  assert.match(validateTutorGrade('11', 'Quá thang điểm.'), /0 đến 10/);
  assert.match(validateTutorGrade('8', ''), /nhận xét/);
});

test('caps assignment uploads to five files and 50 MB each', () => {
  assert.equal(validateAssignmentUpload(3, [1024, 2048]), null);
  assert.match(validateAssignmentUpload(4, [1, 1]), /tối đa 5/);
  assert.match(validateAssignmentUpload(0, [51 * 1024 * 1024]), /50 MB/);
});
