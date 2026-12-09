import assert from 'node:assert/strict';
import test from 'node:test';
import { chatMessagePreview, isChatRealtimeFrame, mergeChatMessages, realtimeMessage } from './chatSync.ts';

const frame = { type: 'NEW_MESSAGE', payload: { messageId: 'm2', conversationId: 'c1', senderUserId: 2, type: 'TEXT', content: 'Xin chào', createdAt: '2026-12-07T10:01:00Z' } };

test('chat realtime frame is validated and converted to the REST message shape', () => {
  assert.equal(isChatRealtimeFrame(frame), true);
  assert.equal(realtimeMessage(frame).content, 'Xin chào');
  assert.equal(isChatRealtimeFrame({ type: 'NEW_MESSAGE', payload: {} }), false);
});

test('REST and realtime messages are deduplicated then sorted chronologically', () => {
  const m1 = { id: 'm1', conversationId: 'c1', senderId: 1, content: 'Trước', createdAt: '2026-12-07T10:00:00Z' };
  const merged = mergeChatMessages([realtimeMessage(frame)], [m1, realtimeMessage(frame)]);
  assert.deepEqual(merged.map(item => item.id), ['m1', 'm2']);
});

test('attachment messages have stable conversation previews', () => {
  assert.equal(chatMessagePreview({ type: 'IMAGE', content: '', attachments: [{}, {}] }), '2 hình ảnh');
  assert.equal(chatMessagePreview({ type: 'VIDEO', content: '', attachments: [{}] }), 'Video');
});
