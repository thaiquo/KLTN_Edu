import test from 'node:test';
import assert from 'node:assert/strict';
import { dateText, findScheduleConflict, moneyText } from './studentFormat.ts';

test('formats date-only and money without changing the calendar day', () => {
  assert.equal(dateText('2026-12-17'), '17/12/2026');
  assert.match(moneyText(15000), /15[.,]000đ/);
});

test('detects true overlap but allows adjacent schedules', () => {
  const target = [{ dayOfWeek: 5, startTime: '09:00', endTime: '10:30' }];
  assert.equal(findScheduleConflict(target, [{ dayOfWeek: 5, startTime: '10:30', endTime: '11:30', className: 'Adjacent', enrollmentStatus: 'ENROLLED' }]), null);
  assert.equal(findScheduleConflict(target, [{ dayOfWeek: 5, startTime: '10:00', endTime: '11:00', className: 'Conflict', enrollmentStatus: 'PENDING' }])?.className, 'Conflict');
});

test('ignores historical enrollment statuses', () => {
  const target = [{ dayOfWeek: 2, startTime: '18:00', endTime: '19:00' }];
  assert.equal(findScheduleConflict(target, [{ dayOfWeek: 2, startTime: '18:30', endTime: '19:30', className: 'Old', enrollmentStatus: 'CANCELLED' }]), null);
});
