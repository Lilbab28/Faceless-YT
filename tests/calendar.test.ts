import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarDays, addWorkingDays, dayOfMonthIn, daysBetween, isWorkingDay,
  nextDayOfMonth, rollForwardToWorkingDay, workingDaysBetween,
} from '../src/domain/calendar.js';

test('weekends are not working days', () => {
  assert.equal(isWorkingDay('2026-08-15'), false); // Saturday
  assert.equal(isWorkingDay('2026-08-16'), false); // Sunday
  assert.equal(isWorkingDay('2026-08-17'), true);  // Monday
});

test('bank holidays are not working days', () => {
  assert.equal(isWorkingDay('2026-12-25'), false);
  assert.equal(isWorkingDay('2026-08-31'), false); // summer bank holiday
  assert.equal(isWorkingDay('2026-08-28'), true);  // the Friday before it
});

test('addWorkingDays skips weekends', () => {
  // Friday 14 Aug 2026 + 1 working day = Monday 17 Aug
  assert.equal(addWorkingDays('2026-08-14', 1), '2026-08-17');
  // Monday + 5 working days = the following Monday
  assert.equal(addWorkingDays('2026-08-17', 5), '2026-08-24');
});

test('addWorkingDays skips bank holidays', () => {
  // Fri 28 Aug 2026 + 1 wd: Mon 31st is a bank holiday, so Tue 1 Sep
  assert.equal(addWorkingDays('2026-08-28', 1), '2026-09-01');
});

test('addWorkingDays goes backwards', () => {
  assert.equal(addWorkingDays('2026-08-17', -1), '2026-08-14');
  assert.equal(addWorkingDays('2026-09-01', -1), '2026-08-28');
});

test('addWorkingDays(0) is identity even on a weekend', () => {
  assert.equal(addWorkingDays('2026-08-15', 0), '2026-08-15');
});

test('calendar day arithmetic crosses month and year boundaries', () => {
  assert.equal(addCalendarDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addCalendarDays('2026-03-01', -1), '2026-02-28');
});

test('daysBetween is signed', () => {
  assert.equal(daysBetween('2026-08-01', '2026-08-10'), 9);
  assert.equal(daysBetween('2026-08-10', '2026-08-01'), -9);
  assert.equal(daysBetween('2026-08-01', '2026-08-01'), 0);
});

test('workingDaysBetween excludes weekends and is signed', () => {
  // Mon 17th -> Mon 24th Aug 2026 = 5 working days
  assert.equal(workingDaysBetween('2026-08-17', '2026-08-24'), 5);
  assert.equal(workingDaysBetween('2026-08-24', '2026-08-17'), -5);
});

test('rollForwardToWorkingDay moves payment dates off weekends', () => {
  assert.equal(rollForwardToWorkingDay('2026-08-15'), '2026-08-17');
  assert.equal(rollForwardToWorkingDay('2026-08-17'), '2026-08-17');
  assert.equal(rollForwardToWorkingDay('2026-12-25'), '2026-12-29');
});

test('dayOfMonthIn clamps short months rather than overflowing', () => {
  assert.equal(dayOfMonthIn('2026-02-10', 30), '2026-02-28');
  assert.equal(dayOfMonthIn('2026-08-10', 25), '2026-08-25');
});

test('nextDayOfMonth rolls into the following month when already past', () => {
  assert.equal(nextDayOfMonth('2026-08-10', 25), '2026-08-25');
  assert.equal(nextDayOfMonth('2026-08-25', 25), '2026-09-25');
  assert.equal(nextDayOfMonth('2026-08-26', 25), '2026-09-25');
});
