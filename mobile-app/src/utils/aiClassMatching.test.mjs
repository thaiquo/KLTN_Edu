import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeAiClassOptional, patchAiClassRequirement } from './aiClassMatching.ts';

test('class AI clarification patches catalog hints and clears offline location for online mode', () => {
  const subject = patchAiClassRequirement({}, { field: 'SUBJECT', blocking: true }, { name: 'Toán' });
  assert.equal(subject.subjectHint, 'Toán');
  const online = patchAiClassRequirement({ locationHint: 'Quận 1' }, { field: 'TEACHING_MODE', blocking: true }, { value: 'ONLINE' });
  assert.equal(online.teachingMode, 'ONLINE');
  assert.equal(online.locationHint, null);
});

test('class AI optional enrichment only fills missing analyzed values', () => {
  const result = mergeAiClassOptional({ learningGoal: 'Ôn thi' }, {
    learningGoal: 'Không ghi đè', weakTopics: 'Hình học, Hàm số', classPreferences: 'Lớp ít người; nhiều bài tập',
  });
  assert.equal(result.learningGoal, 'Ôn thi');
  assert.deepEqual(result.weakTopics, ['Hình học', 'Hàm số']);
  assert.deepEqual(result.classPreferences, ['Lớp ít người', 'nhiều bài tập']);
});
