import assert from 'node:assert/strict';
import test from 'node:test';
import { notificationTarget } from './navigation.ts';

test('student notification targets open native learning, homework and chat screens', () => {
  assert.deepEqual(notificationTarget({ type: 'ENROLLMENT_ACCEPTED', referenceType: 'ENROLLMENT_REQUEST', referenceId: '9' }, 'STUDENT'), { href: '/(app)/my-classes' });
  assert.deepEqual(notificationTarget({ type: 'HOMEWORK_GRADED', referenceType: 'HOMEWORK', referenceId: '44' }, 'STUDENT'), { href: '/(app)/homework?sessionId=44' });
  assert.deepEqual(notificationTarget({ type: 'CHAT_MESSAGE', referenceType: 'CHAT_CONVERSATION', referenceId: 'abc' }, 'STUDENT'), { href: '/(app)/messages/abc' });
});

test('tutor notification targets use native core screens and Web for advanced workflows', () => {
  assert.deepEqual(notificationTarget({ type: 'HOMEWORK_SUBMITTED', referenceType: 'HOMEWORK_SUBMISSION', referenceId: '44' }, 'TUTOR'), { href: '/(app)/teaching' });
  assert.deepEqual(notificationTarget({ type: 'ENROLLMENT_REQUESTED', referenceType: 'ENROLLMENT_REQUEST', referenceId: '9' }, 'TUTOR'), { webPath: '/dashboard?tab=requests' });
  assert.equal(notificationTarget({ type: 'UNKNOWN', referenceType: 'UNKNOWN', referenceId: null }, 'TUTOR'), null);
});
