/**
 * Core domain types.
 *
 * Money is ALWAYS stored and passed as integer pence. Never floats — a rounding
 * drift of 1p on a £400k application is the kind of thing that loses an
 * adjudication on credibility grounds.
 *
 * Dates are ISO date strings (YYYY-MM-DD) in the contract's local timezone.
 * Construction notice periods are whole-day periods; time-of-day only matters
 * for the deeming provisions, which we handle with `deemedServiceDays`.
 */

export type ISODate = string;
export type Pence = number;

export type Jurisdiction =
  | 'UK' // Housing Grants, Construction and Regeneration Act 1996 (as amended)
  | 'AU_NSW' // Building and Construction Industry Security of Payment Act 1999
  | 'AU_VIC'
  | 'AU_QLD'
  | 'OTHER';

/** Standard forms we carry defaults for. BESPOKE = user enters their own periods. */
export type ContractForm =
  | 'JCT_SBCSub' // JCT Standard Building Sub-Contract
  | 'JCT_DBSub' // JCT Design and Build Sub-Contract
  | 'JCT_ICSub' // JCT Intermediate Sub-Contract
  | 'NEC4_Sub' // NEC4 Engineering and Construction Subcontract
  | 'FIDIC_Sub'
  | 'BESPOKE';

/** Whether a period counts calendar days or business days (excl. weekends + bank holidays). */
export type DayBasis = 'calendar' | 'working';

/**
 * What starts the clock on a variation notice.
 *  - 'instruction': time runs from the date the instruction was given (JCT-ish)
 *  - 'awareness':   time runs from when the subcontractor became aware of the
 *                   event. NEC4 cl.61.3 works this way, and it is much harsher
 *                   because awareness usually predates paperwork.
 */
export type TimeBarTrigger = 'instruction' | 'awareness';

export interface ContractProfile {
  form: ContractForm;
  jurisdiction: Jurisdiction;

  // ---- Variation / compensation event mechanics ----
  /** Days to notify a variation/CE before entitlement is at risk. */
  variationNoticeDays: number;
  variationNoticeBasis: DayBasis;
  variationNoticeTrigger: TimeBarTrigger;
  /**
   * True if late notice EXTINGUISHES entitlement (NEC4 cl.61.3, FIDIC 20.2.1),
   * as opposed to merely weakening it. Drives how loudly we shout.
   */
  variationNoticeIsConditionPrecedent: boolean;
  /** Days to submit a quotation once the variation is notified/instructed. */
  quotationDays: number;
  quotationBasis: DayBasis;
  /** Days for the payer to respond to a quotation. */
  quotationResponseDays: number;

  // ---- Verbal instructions ----
  /** Days to confirm a verbal instruction in writing (CVI). */
  verbalConfirmDays: number;
  /** Days the payer has to dissent from a CVI before it takes effect. */
  verbalDissentDays: number;

  // ---- Payment mechanics ----
  /** Day of month the application/valuation is due (1-28), or null for interval-based. */
  applicationDayOfMonth: number | null;
  /** Days from application/valuation date to the payment due date. */
  dueDateOffsetDays: number;
  dueDateBasis: DayBasis;
  /** Days from due date to the final date for payment. */
  finalDateOffsetDays: number;
  finalDateBasis: DayBasis;
  /** Days after the due date within which the payer must serve a payment notice. s110A(2): 5 days. */
  paymentNoticeDays: number;
  paymentNoticeBasis: DayBasis;
  /** "Prescribed period" — pay less notice must land this many days BEFORE the final date. s111(5). */
  payLessNoticeDays: number;
  payLessNoticeBasis: DayBasis;
  /** Notice of intention to suspend performance. s112(2): 7 days. */
  suspensionNoticeDays: number;

  // ---- Commercials ----
  retentionPercent: number; // e.g. 5 => 5%
  /** Days added to a notice period to account for deemed service by post. */
  deemedServiceDays: number;
}

export interface Project {
  id: string;
  name: string;
  siteAddress: string;
  mainContractor: string;
  subcontractorName: string;
  contractSumPence: Pence;
  startDate: ISODate;
  contract: ContractProfile;
  /** Free text the agent reads: onerous clauses, agreed rates, named contacts. */
  contractNotes: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Evidence — the raw material from site
// ---------------------------------------------------------------------------

export type EvidenceSource =
  | 'voice_note'
  | 'photo'
  | 'whatsapp'
  | 'email'
  | 'site_instruction'
  | 'drawing_revision'
  | 'day_sheet'
  | 'note';

export interface Evidence {
  id: string;
  projectId: string;
  source: EvidenceSource;
  /** Transcript, message body, OCR text, or a description of the photo. */
  content: string;
  /** Who said/sent it — matters for authority to instruct. */
  author: string | null;
  /** When the event actually happened on site (not when it was uploaded). */
  occurredAt: ISODate;
  /** Legacy single-file reference. New code writes `attachments`. */
  attachmentPath: string | null;
  /** Photos, voice notes and PDFs that arrived with this record. */
  attachments: EvidenceAttachment[];
  /** Provider message id, where this came in over a webhook. Makes intake idempotent. */
  externalId: string | null;
  /** Who sent it, where the sender is a registered contact. */
  contactId: string | null;
  variationId: string | null;
  triaged: 0 | 1;
  createdAt: string;
}

export interface EvidenceAttachment {
  path: string;
  mediaType: string;
  sourceUrl?: string;
  /** Transcribed speech, for audio. */
  transcript?: string;
  /** What the vision pass saw, for images. */
  description?: string;
}

// ---------------------------------------------------------------------------
// Variations
// ---------------------------------------------------------------------------

export type VariationStatus =
  | 'detected' // agent thinks this is a variation; subbie hasn't confirmed
  | 'notified' // notice served on the payer
  | 'quoted' // quotation submitted
  | 'agreed' // payer accepted a value
  | 'disputed' // payer rejected or under-valued
  | 'included' // rolled into a payment application
  | 'paid'
  | 'abandoned';

/** How the variation is valued — mirrors JCT Valuation Rules. */
export type ValuationBasis =
  | 'contract_rates' // rates in the contract bills apply directly
  | 'pro_rata' // contract rates form the basis, fairly adjusted
  | 'fair_rates' // no comparable rates — fair valuation
  | 'daywork' // time + materials + agreed percentages
  | 'lump_sum'; // agreed quotation

export interface VariationLine {
  description: string;
  quantity: number;
  unit: string;
  ratePence: Pence;
  basis: ValuationBasis;
}

export interface Variation {
  id: string;
  projectId: string;
  ref: string; // e.g. "VO-014"
  title: string;
  description: string;
  status: VariationStatus;

  /** Date the instruction was given (verbal or written). */
  instructedAt: ISODate | null;
  /** Date the subcontractor first became aware of the change. Drives NEC4 time bars. */
  awareOfAt: ISODate;
  /** Was the instruction verbal only? Triggers the CVI workflow. */
  wasVerbal: 0 | 1;
  instructedBy: string | null;
  /** Whether the instructor actually had authority under the contract. */
  authorityConfirmed: 0 | 1;

  /** Date we served the variation/CE notice. Null = clock still running. */
  notifiedAt: ISODate | null;
  quotedAt: ISODate | null;

  lines: VariationLine[];
  /** Direct cost before overhead/profit. */
  netValuePence: Pence;
  ohpPercent: number;
  /** Total claimed including OHP. Computed — see valuation.ts. */
  claimedValuePence: Pence;
  /** What the payer has actually agreed, if anything. */
  agreedValuePence: Pence | null;

  /** Delay to the programme, in days. Feeds EOT/prolongation, priced separately. */
  delayDays: number;

  /** Agent's confidence that this genuinely sits outside the original scope, 0-1. */
  scopeConfidence: number;
  /** Agent's reasoning, shown to the user — never auto-serve without a human read. */
  agentRationale: string;

  createdAt: string;
}

// ---------------------------------------------------------------------------
// Payment cycle
// ---------------------------------------------------------------------------

export type PaymentNoticeKind =
  | 'payment_notice' // s110A — payer states the sum it considers due
  | 'pay_less_notice' // s111 — payer states it will pay less, with the basis
  | 'default_payment_notice'; // s110B — payee's own notice when the payer went silent

export interface PayerNotice {
  id: string;
  applicationId: string;
  kind: PaymentNoticeKind;
  receivedAt: ISODate;
  statedSumPence: Pence;
  /** Full text as received, for the agent to assess validity against. */
  body: string;
  /**
   * A notice is only effective if it states the sum due AND the basis on which
   * it was calculated (s111(4)). Bare numbers with no calculation are routinely
   * invalid — and an invalid pay less notice means the full notified sum falls due.
   */
  isValid: 0 | 1;
  validityRationale: string;
  createdAt: string;
}

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'notice_received'
  | 'payless_received'
  | 'paid'
  | 'part_paid'
  | 'overdue'
  | 'suspended'
  | 'adjudication';

export interface PaymentApplication {
  id: string;
  projectId: string;
  ref: string; // e.g. "App 07"
  /** The valuation date the application is assessed to. */
  valuationDate: ISODate;
  submittedAt: ISODate | null;

  grossValuationPence: Pence; // cumulative measured works + variations
  previouslyCertifiedPence: Pence;
  retentionPence: Pence;
  /** Gross - previous - retention. The sum applied for this cycle. */
  netAppliedPence: Pence;

  /** Variation ids rolled into this application. */
  variationIds: string[];

  status: ApplicationStatus;
  paidPence: Pence;
  paidAt: ISODate | null;
  createdAt: string;
}

/** Everything computed about where an application sits in the statutory cycle. */
export interface PaymentPosition {
  dueDate: ISODate;
  finalDateForPayment: ISODate;
  paymentNoticeDeadline: ISODate;
  payLessNoticeDeadline: ISODate;

  paymentNotice: PayerNotice | null;
  payLessNotice: PayerNotice | null;

  /** The sum the payer is obliged to pay by the final date (s111(1)). */
  notifiedSumPence: Pence;
  /** Where that number came from, in plain English. */
  notifiedSumBasis: string;

  /**
   * True when the payer served neither a valid payment notice nor a valid pay
   * less notice. The full application sum then becomes payable regardless of
   * the true value of the work — the "smash and grab".
   */
  smashAndGrabAvailable: boolean;
  /** Sum still unpaid after the final date has passed. */
  shortfallPence: Pence;
  /** True once the final date has passed and the notified sum is unpaid. */
  suspensionRightAccrued: boolean;
  earliestSuspensionDate: ISODate | null;
  statutoryInterestPence: Pence;
  fixedCompensationPence: Pence;
}

// ---------------------------------------------------------------------------
// Deadlines
// ---------------------------------------------------------------------------

export type DeadlineKind =
  | 'variation_notice'
  | 'verbal_confirmation'
  | 'quotation'
  | 'application_submission'
  | 'check_payment_notice'
  | 'check_pay_less_notice'
  | 'payment_due'
  | 'serve_default_notice'
  | 'suspension_notice'
  | 'adjudication_window';

export type Severity = 'critical' | 'urgent' | 'soon' | 'ok' | 'missed';

export interface Deadline {
  kind: DeadlineKind;
  projectId: string;
  subjectId: string; // variation or application id
  subjectRef: string;
  title: string;
  /** What happens if this date passes. Written for a human, not a lawyer. */
  consequence: string;
  dueDate: ISODate;
  daysRemaining: number;
  severity: Severity;
  /** Money that walks out the door if this is missed. */
  amountAtRiskPence: Pence;
  /** Contract clause and/or statute this comes from. */
  authority: string;
  /** The single next action, phrased as an instruction. */
  action: string;
}
