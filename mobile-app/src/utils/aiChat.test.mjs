import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('./aiChat.ts', import.meta.url), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const module = { exports: {} };
vm.runInNewContext(output, { module, exports: module.exports });
const { aiChatStorageKey, isAiChatHistoryReady, aiChatActionTarget, aiChatToolTarget, conversationForAi, aiChatButtonBounds, clampAiChatButton, snapAiChatButton } = module.exports;

test('lich su AI tach guest, user va vai tro', () => {
  assert.notEqual(aiChatStorageKey(null, null), aiChatStorageKey(7, 'STUDENT'));
  assert.notEqual(aiChatStorageKey(7, 'STUDENT'), aiChatStorageKey(7, 'TUTOR'));
  assert.notEqual(aiChatStorageKey(7, 'STUDENT'), aiChatStorageKey(8, 'STUDENT'));
  assert.equal(isAiChatHistoryReady(aiChatStorageKey(7, 'STUDENT'), aiChatStorageKey(8, 'STUDENT')), false);
  assert.equal(isAiChatHistoryReady(aiChatStorageKey(8, 'STUDENT'), aiChatStorageKey(8, 'STUDENT')), true);
});

test('action AI dung native cho hoc vien va Web cho thao tac gia su nang cao', () => {
  assert.equal(aiChatActionTarget('OPEN_STUDENT_HOMEWORK', true).href, '/(app)/homework');
  assert.equal(aiChatActionTarget('OPEN_TUTOR_CLASSES', true).href, '/(app)/teaching');
  assert.equal(aiChatActionTarget('OPEN_TUTOR_CONTRACTS', true).webPath, '/dashboard?tab=contracts');
});

test('tool AI chi dieu huong voi ID so an toan', () => {
  assert.equal(aiChatToolTarget('VIEW_CLASS', 51).href, '/classes/51');
  assert.equal(aiChatToolTarget('VIEW_TUTOR', '../admin'), null);
});

test('conversation bo loi va chi gui toi da tam tin gan nhat', () => {
  const messages = Array.from({ length: 10 }, (_, index) => ({ id: String(index), role: index % 2 ? 'ASSISTANT' : 'USER', content: String(index), error: index === 8 }));
  const result = conversationForAi(messages);
  assert.equal(result.length, 8);
  assert.equal(result.some(item => item.content === '8'), false);
  assert.equal(result.at(-1).content, '9');
});

test('nut AI keo tu do nhung khong ra khoi vung an toan va nep vao mep', () => {
  const bounds = aiChatButtonBounds(400, 800, 24, 20, 68);
  assert.equal(JSON.stringify(clampAiChatButton({ x: -20, y: 900 }, bounds)), JSON.stringify({ x: 8, y: 649 }));
  assert.equal(JSON.stringify(snapAiChatButton({ x: 150, y: 300 }, bounds)), JSON.stringify({ x: 8, y: 300 }));
  assert.equal(JSON.stringify(snapAiChatButton({ x: 300, y: 300 }, bounds)), JSON.stringify({ x: 337, y: 300 }));
});
