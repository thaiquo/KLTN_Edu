import assert from 'node:assert/strict';
import test from 'node:test';
import { disputeStatus, evidenceName, MAX_DISPUTE_FILE_BYTES, validateDisputeDraft } from './presentation.ts';

test('requires a non-empty dispute reason', () => {
  assert.match(validateDisputeDraft('   ', null) || '', /mô tả rõ/i);
});

test('accepts a supported evidence file under 50 MB', () => {
  assert.equal(validateDisputeDraft('Gia sư không thực hiện đúng nội dung buổi học.', {
    uri: 'file:///evidence.pdf', name: 'evidence.pdf', mimeType: 'application/pdf', size: 1024,
  }), null);
});

test('rejects evidence over the backend limit or with an unsupported MIME type', () => {
  assert.match(validateDisputeDraft('Lý do hợp lệ', {
    uri: 'file:///large.mp4', name: 'large.mp4', mimeType: 'video/mp4', size: MAX_DISPUTE_FILE_BYTES + 1,
  }) || '', /50 MB/);
  assert.match(validateDisputeDraft('Lý do hợp lệ', {
    uri: 'file:///archive.zip', name: 'archive.zip', mimeType: 'application/zip', size: 100,
  }) || '', /chưa được hỗ trợ/i);
});

test('maps blockchain-pending and final statuses for student presentation', () => {
  assert.equal(disputeStatus('OPENING').label, 'Đang ghi nhận on-chain');
  assert.equal(disputeStatus('APPROVED').label, 'Khiếu nại được chấp thuận');
});

test('removes the managed UUID prefix from evidence filenames', () => {
  assert.equal(evidenceName('disputes/a/sessions/1/student/12345678-1234-1234-1234-123456789012-proof.pdf'), 'proof.pdf');
});
