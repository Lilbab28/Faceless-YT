import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessPosition, cycleDates, netApplied, statutoryInterest } from '../src/domain/payment.js';
import { CONTRACT_FORM_DEFAULTS } from '../src/domain/contractForms.js';
import type { PayerNotice, PaymentApplication } from '../src/domain/types.js';

const profile = CONTRACT_FORM_DEFAULTS.JCT_SBCSub;

/** Submitted 25 May 2026, £100,000 applied for. */
function app(overrides: Partial<PaymentApplication> = {}): PaymentApplication {
  return {
    id: 'app_1', projectId: 'prj_1', ref: 'App 07',
    valuationDate: '2026-05-25', submittedAt: '2026-05-25',
    grossValuationPence: 10_000_000, previouslyCertifiedPence: 0,
    retentionPence: 0, netAppliedPence: 10_000_000,
    variationIds: [], status: 'submitted', paidPence: 0, paidAt: null,
    createdAt: '2026-05-25T00:00:00Z', ...overrides,
  };
}

function notice(overrides: Partial<PayerNotice> = {}): PayerNotice {
  return {
    id: 'not_1', applicationId: 'app_1', kind: 'payment_notice',
    receivedAt: '2026-06-01', statedSumPence: 6_000_000, body: '',
    isValid: 1, validityRationale: '', createdAt: '', ...overrides,
  };
}

test('cycle dates chain from the application through to the final date', () => {
  const d = cycleDates(app(), profile);
  assert.equal(d.dueDate, '2026-06-01');            // +7 calendar days
  assert.equal(d.finalDateForPayment, '2026-06-22'); // +21 from due date
  assert.equal(d.paymentNoticeDeadline, '2026-06-06'); // +5 from due date
  assert.equal(d.payLessNoticeDeadline, '2026-06-17'); // 5 days BEFORE final date
});

test('pay less deadline counts backwards from the final date, not forwards from the application', () => {
  const d = cycleDates(app(), profile);
  assert.ok(d.payLessNoticeDeadline < d.finalDateForPayment);
  assert.equal(
    Date.parse(d.finalDateForPayment) - Date.parse(d.payLessNoticeDeadline),
    5 * 86_400_000,
  );
});

test('payer silence makes the applied sum the notified sum (s110B)', () => {
  const pos = assessPosition(app(), profile, [], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 10_000_000);
  assert.equal(pos.smashAndGrabAvailable, true);
  assert.equal(pos.shortfallPence, 10_000_000);
  assert.match(pos.notifiedSumBasis, /stands as the notice/);
});

test('a valid payment notice in time sets the notified sum', () => {
  const pos = assessPosition(app(), profile, [notice()], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 6_000_000);
  assert.equal(pos.smashAndGrabAvailable, false);
});

test('a payment notice served one day late has no effect', () => {
  // Deadline is 2026-06-06; this arrives on the 7th.
  const late = notice({ receivedAt: '2026-06-07' });
  const pos = assessPosition(app(), profile, [late], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 10_000_000);
  assert.equal(pos.smashAndGrabAvailable, true);
  assert.match(pos.notifiedSumBasis, /out of time/);
});

test('a payment notice served exactly on the deadline is effective', () => {
  const onTime = notice({ receivedAt: '2026-06-06' });
  const pos = assessPosition(app(), profile, [onTime], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 6_000_000);
});

test('an invalid payment notice is disregarded and the applied sum stands', () => {
  const invalid = notice({ isValid: 0, validityRationale: 'no basis of calculation stated' });
  const pos = assessPosition(app(), profile, [invalid], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 10_000_000);
  assert.equal(pos.smashAndGrabAvailable, true);
  assert.match(pos.notifiedSumBasis, /no basis of calculation/);
});

test('a valid pay less notice reduces the notified sum', () => {
  const payLess = notice({
    id: 'not_2', kind: 'pay_less_notice',
    receivedAt: '2026-06-15', statedSumPence: 4_000_000,
  });
  const pos = assessPosition(app(), profile, [payLess], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 4_000_000);
  assert.equal(pos.smashAndGrabAvailable, false);
});

test('a pay less notice served after its deadline does not reduce anything', () => {
  // Pay less deadline is 2026-06-17; this lands on the 18th.
  const latePayLess = notice({
    id: 'not_2', kind: 'pay_less_notice',
    receivedAt: '2026-06-18', statedSumPence: 4_000_000,
  });
  const pos = assessPosition(app(), profile, [latePayLess], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 10_000_000);
  assert.equal(pos.smashAndGrabAvailable, true);
});

test('a valid payment notice plus a late pay less notice: the payment notice sum stands', () => {
  const pos = assessPosition(app(), profile, [
    notice(),
    notice({ id: 'not_2', kind: 'pay_less_notice', receivedAt: '2026-06-20', statedSumPence: 0 }),
  ], '2026-06-23');
  // Payment notice was valid, so no smash and grab — but the late pay less
  // notice cannot cut the £60k down to zero.
  assert.equal(pos.notifiedSumPence, 6_000_000);
  assert.equal(pos.smashAndGrabAvailable, false);
});

test('no smash and grab before the final date has passed', () => {
  const pos = assessPosition(app(), profile, [], '2026-06-10');
  assert.equal(pos.smashAndGrabAvailable, false);
  assert.equal(pos.suspensionRightAccrued, false);
  assert.equal(pos.statutoryInterestPence, 0);
});

test('no smash and grab where the application was never submitted', () => {
  const pos = assessPosition(app({ submittedAt: null }), profile, [], '2026-07-30');
  assert.equal(pos.smashAndGrabAvailable, false);
});

test('part payment reduces the shortfall but keeps the right to suspend', () => {
  const pos = assessPosition(app({ paidPence: 3_000_000 }), profile, [], '2026-06-23');
  assert.equal(pos.shortfallPence, 7_000_000);
  assert.equal(pos.suspensionRightAccrued, true);
});

test('payment in full closes the position', () => {
  const pos = assessPosition(app({ paidPence: 10_000_000 }), profile, [], '2026-06-23');
  assert.equal(pos.shortfallPence, 0);
  assert.equal(pos.smashAndGrabAvailable, false);
  assert.equal(pos.suspensionRightAccrued, false);
  assert.equal(pos.fixedCompensationPence, 0);
});

test('suspension date is 7 days out and never lands on a non-working day', () => {
  const pos = assessPosition(app(), profile, [], '2026-06-23');
  assert.equal(pos.suspensionRightAccrued, true);
  assert.equal(pos.earliestSuspensionDate, '2026-06-30');
});

test('statutory interest accrues from the final date at base + 8%', () => {
  // £100,000 unpaid for 365 days at 12% = £12,000
  assert.equal(statutoryInterest(10_000_000, '2026-06-22', '2027-06-22'), 1_200_000);
  assert.equal(statutoryInterest(10_000_000, '2026-06-22', '2026-06-22'), 0);
  assert.equal(statutoryInterest(0, '2026-06-22', '2027-06-22'), 0);
});

test('fixed compensation steps with debt size', () => {
  const big = assessPosition(app(), profile, [], '2026-06-23');
  assert.equal(big.fixedCompensationPence, 10_000); // >= £10k debt => £100
  const small = assessPosition(
    app({ netAppliedPence: 50_000 }), profile, [], '2026-06-23',
  );
  assert.equal(small.fixedCompensationPence, 4_000); // < £1k debt => £40
});

test('netApplied deducts previous certificates and retention', () => {
  assert.equal(netApplied(10_000_000, 4_000_000, 500_000), 5_500_000);
});

test('a default payment notice sets the notified sum where the payer went silent', () => {
  const def = notice({ id: 'not_3', kind: 'default_payment_notice', statedSumPence: 9_500_000 });
  const pos = assessPosition(app(), profile, [def], '2026-06-23');
  assert.equal(pos.notifiedSumPence, 9_500_000);
  assert.match(pos.notifiedSumBasis, /s110B/);
});
