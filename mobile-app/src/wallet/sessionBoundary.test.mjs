import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('./sessionBoundary.ts', import.meta.url), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const module = { exports: {} };
vm.runInNewContext(output, { module, exports: module.exports });
const { shouldDisconnectWalletSession } = module.exports;

test('ngat vi khi dang xuat tai khoan A', () => {
  assert.equal(shouldDisconnectWalletSession(11, null, true), true);
});

test('thu ngat lai khi dang nhap B neu lan dang xuat truoc do that bai', () => {
  assert.equal(shouldDisconnectWalletSession(null, 22, true), true);
});

test('khong ngat vi khi phuc hoi dung cung mot tai khoan', () => {
  assert.equal(shouldDisconnectWalletSession(11, 11, true), false);
});

test('khong goi ngat khi vi chua ket noi hoac lan khoi tao dau tien', () => {
  assert.equal(shouldDisconnectWalletSession(11, 22, false), false);
  assert.equal(shouldDisconnectWalletSession(undefined, 22, true), false);
});
