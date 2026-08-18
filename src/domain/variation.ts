/**
 * Variation valuation and time-bar assessment.
 *
 * The time bar is the single biggest cause of unpaid subcontractor work. A
 * subbie does the extra, invoices it three months later, and discovers the
 * contract required notice within 8 weeks of becoming aware. This module turns
 * that into a countdown.
 */

import { addDays, daysUntil, today } from './calendar.js';
import { variationNoticeAuthority } from './contractForms.js';
import { applyPercent, sum } from './money.js';
import type {
  ContractProfile, ISODate, Pence, Severity, Variation, VariationLine,
} from './types.js';

/** Net value of the priced lines, before overhead and profit. */
export function netValue(lines: VariationLine[]): Pence {
  return sum(lines.map((l) => Math.round(l.quantity * l.ratePence)));
}

/** Total claimed = net + overhead & profit. */
export function claimedValue(lines: VariationLine[], ohpPercent: number): Pence {
  const net = netValue(lines);
  return net + applyPercent(net, ohpPercent);
}

export interface TimeBarStatus {
  /** Date by which notice must be served. */
  deadline: ISODate;
  /** Days left on the contract's own day basis. Negative = already blown. */
  daysRemaining: number;
  severity: Severity;
  /** True if entitlement is lost outright once the date passes. */
  isConditionPrecedent: boolean;
  /** Already served? */
  satisfied: boolean;
  /** Served, but late. Entitlement is at risk even though paperwork exists. */
  servedLate: boolean;
  authority: string;
  consequence: string;
}

/**
 * Where a variation sits against its notice deadline.
 *
 * The clock start depends on the form: JCT-style contracts run from the
 * instruction, NEC4/FIDIC from the date the subcontractor became AWARE. We fall
 * back to awareness when there is no instruction date, because an undocumented
 * verbal instruction is exactly the case where the subbie is most exposed.
 */
export function assessTimeBar(
  variation: Variation,
  profile: ContractProfile,
  asOf: ISODate = today(),
): TimeBarStatus {
  const clockStart =
    profile.variationNoticeTrigger === 'awareness'
      ? variation.awareOfAt
      : variation.instructedAt ?? variation.awareOfAt;

  // Deemed service works against us: if service is deemed to take 2 days, the
  // notice has to leave 2 days earlier than the contractual date.
  const rawDeadline = addDays(
    clockStart,
    profile.variationNoticeDays,
    profile.variationNoticeBasis,
  );
  const deadline = addDays(rawDeadline, -profile.deemedServiceDays, 'calendar');

  const satisfied = variation.notifiedAt !== null;
  const servedLate = satisfied && variation.notifiedAt! > deadline;
  const daysRemaining = daysUntil(deadline, profile.variationNoticeBasis, asOf);
  const cp = profile.variationNoticeIsConditionPrecedent;

  let severity: Severity;
  if (satisfied) {
    severity = servedLate ? 'urgent' : 'ok';
  } else if (daysRemaining < 0) {
    severity = 'missed';
  } else if (daysRemaining <= 3) {
    severity = 'critical';
  } else if (daysRemaining <= 7) {
    severity = 'urgent';
  } else if (daysRemaining <= 14) {
    severity = 'soon';
  } else {
    severity = 'ok';
  }

  let consequence: string;
  if (satisfied && !servedLate) {
    consequence = 'Notice served in time. Entitlement preserved.';
  } else if (servedLate) {
    consequence = cp
      ? 'Notice was served LATE under a condition precedent. Expect the claim to be rejected on time-bar grounds — argue waiver, estoppel, or actual knowledge.'
      : 'Notice was served late. The payer may argue prejudice, but entitlement is not automatically lost.';
  } else if (daysRemaining < 0) {
    consequence = cp
      ? 'TIME BARRED. Entitlement to extra money and time is lost under the contract unless the payer waived the requirement or had actual knowledge. Serve immediately anyway and take advice.'
      : 'Notice period has expired. Serve immediately — entitlement is weakened but not automatically extinguished.';
  } else {
    consequence = cp
      ? `Serve within ${daysRemaining} day(s) or entitlement to this money is lost entirely.`
      : `Serve within ${daysRemaining} day(s) to keep the claim clean.`;
  }

  return {
    deadline,
    daysRemaining,
    severity,
    isConditionPrecedent: cp,
    satisfied,
    servedLate,
    authority: variationNoticeAuthority(profile),
    consequence,
  };
}

/** Deadline to confirm a verbal instruction in writing, where one was given verbally. */
export function verbalConfirmationDeadline(
  variation: Variation,
  profile: ContractProfile,
): ISODate | null {
  if (!variation.wasVerbal) return null;
  const start = variation.instructedAt ?? variation.awareOfAt;
  return addDays(start, profile.verbalConfirmDays, 'calendar');
}

/** Deadline to submit the priced quotation, once notified. */
export function quotationDeadline(
  variation: Variation,
  profile: ContractProfile,
): ISODate | null {
  if (!variation.notifiedAt) return null;
  return addDays(variation.notifiedAt, profile.quotationDays, profile.quotationBasis);
}

/**
 * Money genuinely at risk on a variation.
 *
 * Once the payer has agreed a figure, only the disputed balance is exposed —
 * the agreed part is a debt, not a claim.
 */
export function amountAtRisk(variation: Variation): Pence {
  if (variation.agreedValuePence === null) return variation.claimedValuePence;
  return Math.max(0, variation.claimedValuePence - variation.agreedValuePence);
}
