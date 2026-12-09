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

test('matches Web/backend date ranges, Sunday aliases and skips the target classroom', () => {
  const target = [{ dayOfWeek: 8, startTime: '18:00', endTime: '19:00' }];
  const targetClass = { id: 10, startDate: '2027-02-01', endDate: '2027-03-31' };
  assert.equal(findScheduleConflict(target, [{ classRoomId: 9, dayOfWeek: 1, startTime: '18:30', endTime: '19:30', startDate: '2026-12-01', endDate: '2027-01-31', enrollmentStatus: 'PENDING' }], targetClass), null);
  assert.equal(findScheduleConflict(target, [{ classRoomId: 9, dayOfWeek: 1, startTime: '18:30', endTime: '19:30', startDate: '2027-03-01', endDate: '2027-04-01', className: 'Sunday conflict', enrollmentStatus: 'ACCEPTED' }], targetClass)?.className, 'Sunday conflict');
  assert.equal(findScheduleConflict(target, [{ classRoomId: 10, dayOfWeek: 8, startTime: '18:30', endTime: '19:30', startDate: '2027-03-01', endDate: '2027-04-01', enrollmentStatus: 'ENROLLED' }], targetClass), null);
});
