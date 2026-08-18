/**
 * Default notice periods per standard form.
 *
 * These are sensible starting points, NOT a substitute for reading the
 * subcontract. Main contractors amend these periods constantly — usually in
 * their own favour — so every profile is editable per project and the UI
 * nags the user to confirm the numbers against their executed contract.
 */

import type { ContractForm, ContractProfile } from './types.js';

/** UK statutory floors under the Housing Grants, Construction and Regeneration Act 1996. */
export const UK_STATUTORY = {
  /** s110A(2) — payer's payment notice, within 5 days of the due date. */
  paymentNoticeDays: 5,
  /** s112(2) — 7 days' notice of intention to suspend performance. */
  suspensionNoticeDays: 7,
  /** s108 — adjudicator's decision within 28 days of referral. */
  adjudicationDecisionDays: 28,
  /**
   * Late Payment of Commercial Debts (Interest) Act 1998 — 8% above the Bank of
   * England base rate. Base rate is a config value; update it when it moves.
   */
  interestMarginPercent: 8,
  bankOfEnglandBasePercent: 4.0,
} as const;

/**
 * Fixed compensation under s5A of the Late Payment Act, by debt size.
 * Small money, but it signals to the payer that you know the legislation.
 */
export function fixedCompensationPence(debtPence: number): number {
  if (debtPence < 100_000) return 4_000; // debt < £1,000 => £40
  if (debtPence < 1_000_000) return 7_000; // < £10,000 => £70
  return 10_000; // >= £10,000 => £100
}

const BASE: Omit<ContractProfile, 'form'> = {
  jurisdiction: 'UK',
  variationNoticeDays: 14,
  variationNoticeBasis: 'calendar',
  variationNoticeTrigger: 'instruction',
  variationNoticeIsConditionPrecedent: false,
  quotationDays: 21,
  quotationBasis: 'calendar',
  quotationResponseDays: 14,
  verbalConfirmDays: 7,
  verbalDissentDays: 7,
  applicationDayOfMonth: 25,
  dueDateOffsetDays: 7,
  dueDateBasis: 'calendar',
  finalDateOffsetDays: 21,
  finalDateBasis: 'calendar',
  paymentNoticeDays: UK_STATUTORY.paymentNoticeDays,
  paymentNoticeBasis: 'calendar',
  payLessNoticeDays: 5,
  payLessNoticeBasis: 'calendar',
  suspensionNoticeDays: UK_STATUTORY.suspensionNoticeDays,
  retentionPercent: 5,
  deemedServiceDays: 0,
};

export const CONTRACT_FORM_DEFAULTS: Record<ContractForm, ContractProfile> = {
  /**
   * JCT sub-contracts: a variation is only valid if instructed by the contractor
   * in writing. Late notice weakens the claim but does not usually extinguish it,
   * so the time bar is a warning rather than a cliff edge.
   */
  JCT_SBCSub: { ...BASE, form: 'JCT_SBCSub' },
  JCT_DBSub: { ...BASE, form: 'JCT_DBSub', applicationDayOfMonth: 25, finalDateOffsetDays: 21 },
  JCT_ICSub: { ...BASE, form: 'JCT_ICSub' },

  /**
   * NEC4 subcontract. The dangerous one.
   *
   * cl.61.3 — the Subcontractor notifies a compensation event within 8 WEEKS of
   * becoming aware of it. Miss that and you are not entitled to a change in the
   * Prices, the Completion Date, or a Key Date. Full stop. It is a condition
   * precedent and adjudicators enforce it.
   *
   * The clock runs from AWARENESS, not from a piece of paper — which is why a
   * WhatsApp message eight weeks ago can quietly kill a £40k claim.
   */
  NEC4_Sub: {
    ...BASE,
    form: 'NEC4_Sub',
    variationNoticeDays: 56, // 8 weeks
    variationNoticeBasis: 'calendar',
    variationNoticeTrigger: 'awareness',
    variationNoticeIsConditionPrecedent: true,
    quotationDays: 21, // cl.62.3 — 3 weeks to submit a quotation
    quotationResponseDays: 14, // 2 weeks for the PM/Contractor to reply
    applicationDayOfMonth: 25,
    finalDateOffsetDays: 21,
  },

  /** FIDIC — 28 days from awareness, condition precedent under cl.20.2.1. */
  FIDIC_Sub: {
    ...BASE,
    form: 'FIDIC_Sub',
    variationNoticeDays: 28,
    variationNoticeTrigger: 'awareness',
    variationNoticeIsConditionPrecedent: true,
    quotationDays: 42,
  },

  BESPOKE: { ...BASE, form: 'BESPOKE' },
};

export const CONTRACT_FORM_LABELS: Record<ContractForm, string> = {
  JCT_SBCSub: 'JCT Standard Building Sub-Contract',
  JCT_DBSub: 'JCT Design & Build Sub-Contract',
  JCT_ICSub: 'JCT Intermediate Sub-Contract',
  NEC4_Sub: 'NEC4 Engineering & Construction Subcontract',
  FIDIC_Sub: 'FIDIC Subcontract',
  BESPOKE: 'Bespoke / amended contract',
};

/** Human-readable citation for the variation time bar, used on notices and alerts. */
export function variationNoticeAuthority(profile: ContractProfile): string {
  switch (profile.form) {
    case 'NEC4_Sub':
      return 'NEC4 ECS cl.61.3 — 8 weeks from awareness, condition precedent';
    case 'FIDIC_Sub':
      return 'FIDIC cl.20.2.1 — 28 days from awareness, condition precedent';
    case 'JCT_SBCSub':
    case 'JCT_DBSub':
    case 'JCT_ICSub':
      return `JCT sub-contract — notice within ${profile.variationNoticeDays} days of instruction`;
    default:
      return `Contract — notice within ${profile.variationNoticeDays} days`;
  }
}
