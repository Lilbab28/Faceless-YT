/**
 * Document templates.
 *
 * Deliberate split of responsibility:
 *   - This file owns STRUCTURE, DATES, SUMS and CLAUSE REFERENCES. All computed.
 *   - The agent owns the NARRATIVE paragraphs only.
 *
 * A drafted letter that cites the wrong subsection or misstates the final date
 * for payment is worse than no letter at all — it hands the other side a free
 * point. So none of the numbers below ever come from a language model.
 */

import { formatDate } from '../domain/calendar.js';
import { variationNoticeAuthority } from '../domain/contractForms.js';
import { formatPence } from '../domain/money.js';
import { assessTimeBar } from '../domain/variation.js';
import type {
  ISODate, PaymentApplication, PaymentPosition, Project, Variation,
} from '../domain/types.js';

export type DocumentKind =
  | 'cvi'
  | 'variation_notice'
  | 'quotation'
  | 'payment_application'
  | 'default_payment_notice'
  | 'notified_sum_demand'
  | 'suspension_notice'
  | 'chaser';

export interface DraftedDocument {
  kind: DocumentKind;
  title: string;
  body: string;
}

function letterhead(project: Project, to: string, subject: string, date: ISODate): string {
  return [
    `${project.subcontractorName}`,
    '',
    `To:      ${to}`,
    `Project: ${project.name}, ${project.siteAddress}`,
    `Date:    ${formatDate(date)}`,
    '',
    `**${subject}**`,
    '',
  ].join('\n');
}

const SIGN_OFF = (project: Project) => [
  '',
  'Yours faithfully,',
  '',
  '',
  `for and on behalf of ${project.subcontractorName}`,
].join('\n');

const RESERVATION =
  'All of our rights and entitlements under the sub-contract and at law are reserved.';

/**
 * Confirmation of Verbal Instruction.
 *
 * Cheapest, highest-value letter in construction. Someone said "just do it" on
 * site; this is what turns that sentence into money.
 */
export function confirmationOfVerbalInstruction(
  project: Project,
  variation: Variation,
  narrative: string,
  date: ISODate,
): DraftedDocument {
  const c = project.contract;
  const body = [
    letterhead(
      project,
      project.mainContractor,
      `Confirmation of Verbal Instruction — ${variation.ref}: ${variation.title}`,
      date,
    ),
    `We write to confirm the verbal instruction given by ${variation.instructedBy ?? '[CONFIRM: name of instructing person]'} on ${variation.instructedAt ? formatDate(variation.instructedAt) : '[CONFIRM: date of instruction]'}.`,
    '',
    '**The instruction we understood was given**',
    '',
    narrative,
    '',
    '**Effect of this confirmation**',
    '',
    `This confirmation is given under the sub-contract. If you do not dissent from it in writing within ${c.verbalDissentDays} days of receipt, the instruction shall take effect as a valid instruction from the date of this letter.`,
    '',
    'We have proceeded with this work in reliance on the instruction. A quotation for the resulting change to the sub-contract sum, and for any effect on the sub-contract programme, will follow separately.',
    '',
    'If our understanding of the instruction is not correct in any respect, please tell us in writing immediately so that we can stop the work before further cost is incurred.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].join('\n');

  return { kind: 'cvi', title: `CVI — ${variation.ref} ${variation.title}`, body };
}

/**
 * Notice of a variation / compensation event.
 *
 * Under NEC4 and FIDIC this letter IS the entitlement. It goes out before the
 * price is known, which is exactly the point subcontractors get wrong — they
 * wait until they can price it, and by then the eight weeks are gone.
 */
export function variationNotice(
  project: Project,
  variation: Variation,
  narrative: string,
  date: ISODate,
): DraftedDocument {
  const isNec = project.contract.form === 'NEC4_Sub';
  const label = isNec ? 'Notification of a Compensation Event' : 'Notice of Variation';
  const bar = assessTimeBar(variation, project.contract, date);

  const body = [
    letterhead(project, project.mainContractor, `${label} — ${variation.ref}: ${variation.title}`, date),
    isNec
      ? 'We give notice of a compensation event under clause 61.3 of the sub-contract.'
      : 'We give notice of a variation to the sub-contract works.',
    '',
    '**The event**',
    '',
    narrative,
    '',
    '**Dates**',
    '',
    `Date we became aware of the event: ${formatDate(variation.awareOfAt)}`,
    variation.instructedAt ? `Date instructed: ${formatDate(variation.instructedAt)}` : null,
    `Date of this notice: ${formatDate(date)}`,
    variation.wasVerbal ? 'The instruction was given verbally and has been confirmed separately in writing.' : null,
    '',
    '**Effect**',
    '',
    variation.delayDays > 0
      ? `This event has delayed, or is likely to delay, the sub-contract works by approximately ${variation.delayDays} days. We will submit our assessment of the effect on the sub-contract completion date with our quotation. We reserve our position on the full time and cost effect pending that assessment.`
      : 'We are assessing the effect of this event on the sub-contract sum and programme, and will submit a quotation in accordance with the sub-contract.',
    '',
    isNec
      ? `This notice is given within the period required by clause 61.3. Please notify your decision on the event and instruct a quotation.`
      : `This notice is given under ${bar.authority}.`,
    '',
    'Please confirm receipt.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].filter((l) => l !== null).join('\n');

  return { kind: 'variation_notice', title: `${label} — ${variation.ref}`, body };
}

/** Priced quotation with the valuation build-up. */
export function quotation(
  project: Project,
  variation: Variation,
  narrative: string,
  assumptions: string[],
  date: ISODate,
): DraftedDocument {
  const lineRows = variation.lines.map((l) => {
    const total = Math.round(l.quantity * l.ratePence);
    return `| ${l.description} | ${l.quantity} | ${l.unit} | ${formatPence(l.ratePence)} | ${formatPence(total)} | ${l.basis.replace(/_/g, ' ')} |`;
  });

  const ohp = variation.claimedValuePence - variation.netValuePence;

  const body = [
    letterhead(project, project.mainContractor, `Quotation — ${variation.ref}: ${variation.title}`, date),
    narrative,
    '',
    '**Valuation**',
    '',
    '| Description | Qty | Unit | Rate | Total | Basis |',
    '|---|---:|---|---:|---:|---|',
    ...lineRows,
    `| **Net total** | | | | **${formatPence(variation.netValuePence)}** | |`,
    `| Overhead and profit @ ${variation.ohpPercent}% | | | | ${formatPence(ohp)} | Contract |`,
    `| **Total** | | | | **${formatPence(variation.claimedValuePence)}** | |`,
    '',
    variation.delayDays > 0
      ? `**Effect on the programme**\n\nThis variation extends the sub-contract period by ${variation.delayDays} days. We seek an extension of time of ${variation.delayDays} days. The associated prolongation costs are claimed separately and are not included in the figure above.\n`
      : null,
    assumptions.length ? ['**Assumptions**', '', ...assumptions.map((a) => `- ${a}`), ''].join('\n') : null,
    'This quotation is open for acceptance for 30 days. It assumes the work proceeds in the sequence currently programmed; if it is deferred, we reserve the right to requote.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].filter((l) => l !== null).join('\n');

  return { kind: 'quotation', title: `Quotation — ${variation.ref}`, body };
}

/** Interim payment application, drafted to be a valid s110B default notice on its own. */
export function paymentApplication(
  project: Project,
  app: PaymentApplication,
  position: PaymentPosition,
  variations: Variation[],
  date: ISODate,
): DraftedDocument {
  const varRows = variations.map(
    (v) => `| ${v.ref} | ${v.title} | ${formatPence(v.agreedValuePence ?? v.claimedValuePence)} | ${v.agreedValuePence !== null ? 'Agreed' : 'Applied'} |`,
  );

  const body = [
    letterhead(
      project,
      project.mainContractor,
      `Interim Application for Payment ${app.ref} — valuation date ${formatDate(app.valuationDate)}`,
      date,
    ),
    'We apply for interim payment as set out below. This application states the sum we consider to be due at the payment due date and the basis on which that sum is calculated, and is given under the sub-contract and under section 110B of the Housing Grants, Construction and Regeneration Act 1996.',
    '',
    '**Summary**',
    '',
    '| | Amount |',
    '|---|---:|',
    `| Gross valuation of works to ${formatDate(app.valuationDate)} | ${formatPence(app.grossValuationPence)} |`,
    `| Less retention @ ${project.contract.retentionPercent}% | (${formatPence(app.retentionPence)}) |`,
    `| Less previously certified | (${formatPence(app.previouslyCertifiedPence)}) |`,
    `| **Net sum applied for** | **${formatPence(app.netAppliedPence)}** |`,
    '',
    varRows.length
      ? ['**Variations included in the gross valuation**', '', '| Ref | Description | Value | Status |', '|---|---|---:|---|', ...varRows, ''].join('\n')
      : null,
    '**Payment dates**',
    '',
    `| Payment due date | ${formatDate(position.dueDate)} |`,
    '|---|---|',
    `| Your payment notice must be given by | ${formatDate(position.paymentNoticeDeadline)} |`,
    `| Any pay less notice must be given by | ${formatDate(position.payLessNoticeDeadline)} |`,
    `| Final date for payment | ${formatDate(position.finalDateForPayment)} |`,
    '',
    `If you do not give a payment notice under section 110A within ${project.contract.paymentNoticeDays} days of the payment due date, the sum applied for above becomes the notified sum. In that event, and in the absence of a valid pay less notice given by ${formatDate(position.payLessNoticeDeadline)}, the notified sum of ${formatPence(app.netAppliedPence)} falls due for payment in full by ${formatDate(position.finalDateForPayment)}.`,
    '',
    'Supporting measurement, day sheets and variation quotations are attached.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].filter((l) => l !== null).join('\n');

  return { kind: 'payment_application', title: `Application ${app.ref}`, body };
}

/**
 * Demand for the notified sum where the payer served nothing valid.
 *
 * The tone here is deliberately calm. The facts do all the work, and a
 * subcontractor who stays polite while holding a cast-iron position gets paid
 * and keeps the client.
 */
export function notifiedSumDemand(
  project: Project,
  app: PaymentApplication,
  position: PaymentPosition,
  date: ISODate,
): DraftedDocument {
  const body = [
    letterhead(
      project,
      project.mainContractor,
      `Notified sum outstanding — Application ${app.ref} — ${formatPence(position.shortfallPence)}`,
      date,
    ),
    `Our application ${app.ref} for ${formatPence(app.netAppliedPence)} was submitted on ${app.submittedAt ? formatDate(app.submittedAt) : '[CONFIRM: date submitted]'}. The payment due date was ${formatDate(position.dueDate)} and the final date for payment was ${formatDate(position.finalDateForPayment)}.`,
    '',
    '**The position**',
    '',
    position.notifiedSumBasis,
    '',
    `The notified sum is therefore ${formatPence(position.notifiedSumPence)}.`,
    app.paidPence > 0 ? `We have received ${formatPence(app.paidPence)}, leaving ${formatPence(position.shortfallPence)} outstanding.` : `No payment has been received. ${formatPence(position.shortfallPence)} is outstanding.`,
    '',
    `Under section 111(1) of the Housing Grants, Construction and Regeneration Act 1996 you were required to pay the notified sum in full on or before the final date for payment. That date has passed.`,
    '',
    '**What we require**',
    '',
    `Payment of ${formatPence(position.shortfallPence)} within 7 days of the date of this letter.`,
    '',
    position.statutoryInterestPence > 0
      ? `Interest continues to accrue under the Late Payment of Commercial Debts (Interest) Act 1998 at 8% above base rate, currently ${formatPence(position.statutoryInterestPence)}, together with fixed compensation of ${formatPence(position.fixedCompensationPence)}.`
      : null,
    '',
    `If payment is not received we will exercise our right under section 112 of the Act to suspend performance of our obligations, having first given the required 7 days' notice, and we reserve our right to refer the matter to adjudication under section 108 at any time.`,
    '',
    'We would much rather resolve this by a phone call than by a referral. Please call us if there is a problem with any of the above.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].filter((l) => l !== null).join('\n');

  return {
    kind: 'notified_sum_demand',
    title: `Notified sum demand — ${app.ref}`,
    body,
  };
}

/**
 * Notice of intention to suspend performance under s112.
 *
 * Suspending WITHOUT this notice is a repudiatory breach that can end the
 * subcontract and expose the subbie to the cost of completion. The 7 days is
 * not negotiable, which is why the date is computed, never typed.
 */
export function suspensionNotice(
  project: Project,
  app: PaymentApplication,
  position: PaymentPosition,
  date: ISODate,
): DraftedDocument {
  const body = [
    letterhead(
      project,
      project.mainContractor,
      `Notice of intention to suspend performance — section 112, Housing Grants, Construction and Regeneration Act 1996`,
      date,
    ),
    `The notified sum of ${formatPence(position.notifiedSumPence)} in respect of our application ${app.ref} fell due for payment on ${formatDate(position.finalDateForPayment)}. ${formatPence(position.shortfallPence)} remains unpaid.`,
    '',
    `We give notice under section 112(2) of the Act of our intention to suspend performance of all of our obligations under the sub-contract.`,
    '',
    '**Ground of suspension**',
    '',
    `Non-payment of the notified sum of ${formatPence(position.shortfallPence)}, due in full on ${formatDate(position.finalDateForPayment)}.`,
    '',
    '**Date suspension may begin**',
    '',
    `If payment in full is not received before then, we may suspend performance on and from ${position.earliestSuspensionDate ? formatDate(position.earliestSuspensionDate) : '[CONFIRM]'}.`,
    '',
    'If we suspend, we will be entitled under section 112(3A) and (4) of the Act to an extension of time for the period of suspension, and to our reasonable costs and expenses arising from the suspension, including the costs of demobilisation and remobilisation.',
    '',
    'Payment in full before that date will avoid the suspension entirely, and that remains by far our preferred outcome. Please call us.',
    '',
    RESERVATION,
    SIGN_OFF(project),
  ].join('\n');

  return { kind: 'suspension_notice', title: `Notice of intention to suspend — ${app.ref}`, body };
}

/** Light-touch chaser for money that is late but not yet a fight. */
export function chaser(
  project: Project,
  app: PaymentApplication,
  position: PaymentPosition,
  daysOverdue: number,
  date: ISODate,
): DraftedDocument {
  const body = [
    letterhead(project, project.mainContractor, `Application ${app.ref} — payment overdue`, date),
    `Application ${app.ref} for ${formatPence(app.netAppliedPence)} had a final date for payment of ${formatDate(position.finalDateForPayment)}, which was ${daysOverdue} days ago.`,
    '',
    app.paidPence > 0
      ? `We have received ${formatPence(app.paidPence)}. ${formatPence(position.shortfallPence)} remains outstanding.`
      : `We have not received payment.`,
    '',
    position.smashAndGrabAvailable
      ? 'For completeness: no payment notice or pay less notice was received in respect of this application, so the sum applied for stands as the notified sum.'
      : null,
    '',
    'Could you let us know when payment will be made? If there is an issue with the application we would rather hear it now than find out at the next valuation.',
    '',
    SIGN_OFF(project),
  ].filter((l) => l !== null).join('\n');

  return { kind: 'chaser', title: `Chaser — ${app.ref}`, body };
}
