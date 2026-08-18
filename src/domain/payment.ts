/**
 * The statutory payment cycle.
 *
 * Under the Housing Grants, Construction and Regeneration Act 1996 (as amended
 * by the LDEDC Act 2009), payment is driven by NOTICES, not by the true value
 * of the work. The chain runs:
 *
 *   application  ->  due date  ->  [payer's payment notice, within 5 days]
 *                              ->  [payer's pay less notice, N days before FDP]
 *                              ->  final date for payment
 *
 * The critical rule is s111(1): the payer MUST pay the "notified sum" by the
 * final date for payment. If the payer served no valid payment notice and no
 * valid pay less notice, the notified sum is the amount the subcontractor
 * applied for — even if that number is generous. That is the "smash and grab",
 * and it is the single most valuable thing this software watches for, because
 * main contractors miss these deadlines constantly and subbies never notice.
 *
 * Everything here is pure. The agent drafts words; this module decides money.
 */

import { addDays, daysBetween, formatDate, rollForwardToWorkingDay, today } from './calendar.js';
import { UK_STATUTORY, fixedCompensationPence } from './contractForms.js';
import { formatPence } from './money.js';
import type {
  ContractProfile, ISODate, PayerNotice, PaymentApplication, PaymentPosition, Pence,
} from './types.js';

export interface CycleDates {
  dueDate: ISODate;
  finalDateForPayment: ISODate;
  paymentNoticeDeadline: ISODate;
  payLessNoticeDeadline: ISODate;
}

/**
 * Compute the four dates that govern an application.
 *
 * Note the pay less notice deadline counts BACKWARDS from the final date for
 * payment (s111(5)) — it is not an offset from the application. Getting the
 * direction wrong is a common and expensive bug.
 */
export function cycleDates(
  app: PaymentApplication,
  profile: ContractProfile,
): CycleDates {
  const anchor = app.submittedAt ?? app.valuationDate;

  const dueDate = addDays(anchor, profile.dueDateOffsetDays, profile.dueDateBasis);
  const finalDateForPayment = addDays(
    dueDate,
    profile.finalDateOffsetDays,
    profile.finalDateBasis,
  );
  const paymentNoticeDeadline = addDays(
    dueDate,
    profile.paymentNoticeDays,
    profile.paymentNoticeBasis,
  );
  const payLessNoticeDeadline = addDays(
    finalDateForPayment,
    -profile.payLessNoticeDays,
    profile.payLessNoticeBasis,
  );

  return { dueDate, finalDateForPayment, paymentNoticeDeadline, payLessNoticeDeadline };
}

/**
 * A notice only counts if it arrived in time AND is substantively valid.
 *
 * s111(4) requires the notice to specify the sum considered due and the BASIS
 * on which it was calculated. A bare "we are paying you £0" with no build-up is
 * routinely held invalid — and an invalid pay less notice means the full
 * notified sum falls due. `isValid` is set by the agent's assessment in
 * agent/noticeAnalysis.ts; timing is decided here.
 */
function effectiveNotice(
  notice: PayerNotice | null,
  deadline: ISODate,
): { notice: PayerNotice | null; rejected: string | null } {
  if (!notice) return { notice: null, rejected: null };
  if (notice.receivedAt > deadline) {
    return {
      notice: null,
      rejected: `${labelFor(notice)} received ${formatDate(notice.receivedAt)}, after the ${formatDate(deadline)} deadline — out of time and of no effect.`,
    };
  }
  if (!notice.isValid) {
    return {
      notice: null,
      rejected: `${labelFor(notice)} received in time but invalid: ${notice.validityRationale}`,
    };
  }
  return { notice, rejected: null };
}

function labelFor(n: PayerNotice): string {
  return n.kind === 'pay_less_notice' ? 'Pay less notice' : 'Payment notice';
}

/** Simple interest under the Late Payment of Commercial Debts (Interest) Act 1998. */
export function statutoryInterest(
  principalPence: Pence,
  fromDate: ISODate,
  toDate: ISODate,
): Pence {
  const days = daysBetween(fromDate, toDate);
  if (days <= 0 || principalPence <= 0) return 0;
  const annualRate =
    (UK_STATUTORY.bankOfEnglandBasePercent + UK_STATUTORY.interestMarginPercent) / 100;
  return Math.round((principalPence * annualRate * days) / 365);
}

/**
 * Work out exactly where an application stands and what is payable.
 *
 * This is the function the whole product hangs off. Every notice, chaser, and
 * dashboard number is derived from it.
 */
export function assessPosition(
  app: PaymentApplication,
  profile: ContractProfile,
  notices: PayerNotice[],
  asOf: ISODate = today(),
): PaymentPosition {
  const dates = cycleDates(app, profile);

  const rawPaymentNotice =
    notices.find((n) => n.kind === 'payment_notice') ?? null;
  const rawPayLess = notices.find((n) => n.kind === 'pay_less_notice') ?? null;
  const defaultNotice =
    notices.find((n) => n.kind === 'default_payment_notice') ?? null;

  const pn = effectiveNotice(rawPaymentNotice, dates.paymentNoticeDeadline);
  const pl = effectiveNotice(rawPayLess, dates.payLessNoticeDeadline);

  // --- Step 1: establish the notified sum -------------------------------
  //
  // s110B: where the payer fails to give a payment notice, the payee's own
  // application stands as the notice. So silence from the payer means the
  // subcontractor's number becomes the notified sum.
  let notifiedSum: Pence;
  let basis: string;

  if (pn.notice) {
    notifiedSum = pn.notice.statedSumPence;
    basis = `Payer's payment notice dated ${formatDate(pn.notice.receivedAt)} (s110A) — sum stated ${formatPence(pn.notice.statedSumPence)}.`;
  } else if (defaultNotice) {
    notifiedSum = defaultNotice.statedSumPence;
    basis = `No valid payment notice from the payer. Default payment notice served ${formatDate(defaultNotice.receivedAt)} under s110B.`;
  } else {
    notifiedSum = app.netAppliedPence;
    basis = `No valid payment notice from the payer. The application dated ${formatDate(app.submittedAt ?? app.valuationDate)} stands as the notice (s110B) — the applied sum is the notified sum.`;
  }
  if (pn.rejected) basis += ` ${pn.rejected}`;

  // --- Step 2: a valid pay less notice reduces it ------------------------
  if (pl.notice) {
    notifiedSum = pl.notice.statedSumPence;
    basis += ` Reduced by a valid pay less notice dated ${formatDate(pl.notice.receivedAt)} (s111).`;
  } else if (pl.rejected) {
    basis += ` ${pl.rejected} The sum above therefore remains payable in full.`;
  }

  notifiedSum = Math.max(0, notifiedSum);

  // --- Step 3: is a smash-and-grab available? ---------------------------
  //
  // Only where the payer served NEITHER a valid payment notice NOR a valid pay
  // less notice, and the application itself was properly made and is unpaid.
  const noValidNotices = !pn.notice && !pl.notice;
  const applicationSubmitted = app.submittedAt !== null;
  const shortfall = Math.max(0, notifiedSum - app.paidPence);
  const finalDatePassed = asOf > dates.finalDateForPayment;

  const smashAndGrabAvailable =
    noValidNotices && applicationSubmitted && shortfall > 0 && finalDatePassed;

  // --- Step 4: suspension and interest ----------------------------------
  const suspensionRightAccrued = finalDatePassed && shortfall > 0;
  const earliestSuspensionDate = suspensionRightAccrued
    ? rollForwardToWorkingDay(addDays(asOf, profile.suspensionNoticeDays, 'calendar'))
    : null;

  const interest = finalDatePassed
    ? statutoryInterest(shortfall, dates.finalDateForPayment, asOf)
    : 0;
  const compensation = finalDatePassed && shortfall > 0
    ? fixedCompensationPence(shortfall)
    : 0;

  return {
    ...dates,
    paymentNotice: pn.notice,
    payLessNotice: pl.notice,
    notifiedSumPence: notifiedSum,
    notifiedSumBasis: basis,
    smashAndGrabAvailable,
    shortfallPence: shortfall,
    suspensionRightAccrued,
    earliestSuspensionDate,
    statutoryInterestPence: interest,
    fixedCompensationPence: compensation,
  };
}

/**
 * Net sum to apply for this cycle.
 * Gross valuation less what has already been certified, less retention.
 */
export function netApplied(
  grossPence: Pence,
  previouslyCertifiedPence: Pence,
  retentionPence: Pence,
): Pence {
  return grossPence - previouslyCertifiedPence - retentionPence;
}
