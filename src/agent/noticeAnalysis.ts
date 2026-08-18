/**
 * Assesses a notice received from the payer.
 *
 * The commercial stakes are asymmetric and worth stating plainly: telling a
 * subcontractor a pay less notice is invalid when it is actually fine sends
 * them into an adjudication they lose, with costs. So the prompt pushes for
 * honest calibration, and anything under a high confidence threshold is
 * surfaced as "arguable" rather than "invalid".
 */

import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { MODEL, callClaude, getClient } from './client.js';
import { NOTICE_ANALYSIS_SYSTEM, projectContext } from './prompts.js';
import { poundsToPence } from '../domain/money.js';
import { cycleDates } from '../domain/payment.js';
import type { PaymentApplication, PayerNotice, Project } from '../domain/types.js';

const NoticeAnalysisSchema = z.object({
  kind: z.enum(['payment_notice', 'pay_less_notice', 'neither']),
  stated_sum_gbp: z.number(),
  states_a_sum: z.boolean(),
  states_the_basis: z.boolean(),
  is_valid: z.boolean(),
  /** How sure the model is. Below 0.75 we present the result as arguable. */
  confidence: z.number().min(0).max(1),
  rationale: z.string().describe('Why valid or invalid, citing what the notice does and does not contain'),
  deductions: z.array(z.object({
    description: z.string(),
    amount_gbp: z.number(),
    challengeable: z.boolean(),
    challenge_note: z.string(),
  })).describe('Each deduction the payer has made, and whether it can be challenged'),
  recommended_action: z.string(),
});

export type NoticeAnalysis = z.infer<typeof NoticeAnalysisSchema>;

/** Below this, we tell the user the position is arguable rather than asserting it. */
export const VALIDITY_CONFIDENCE_FLOOR = 0.75;

export interface AnalysedNotice {
  analysis: NoticeAnalysis;
  /** Ready to hand to insertNotice(). */
  notice: Omit<PayerNotice, 'id' | 'createdAt'>;
  /** True when the model was not confident enough to assert invalidity. */
  arguable: boolean;
  /** Timing verdict, computed here rather than by the model. */
  inTime: boolean;
  deadline: string;
}

export async function analyseNotice(
  project: Project,
  app: PaymentApplication,
  body: string,
  receivedAt: string,
): Promise<AnalysedNotice> {
  const dates = cycleDates(app, project.contract);

  const response = await callClaude(
    () => getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'high' },
      output_format: betaZodOutputFormat(NoticeAnalysisSchema),
      system: [{ type: 'text', text: NOTICE_ANALYSIS_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{
        role: 'user',
        content: [
          projectContext(project),
          '',
          `APPLICATION ${app.ref}`,
          `Applied for: £${(app.netAppliedPence / 100).toFixed(2)}`,
          `Valuation date: ${app.valuationDate}`,
          `Submitted: ${app.submittedAt ?? 'not yet submitted'}`,
          `Payment due date: ${dates.dueDate}`,
          `Final date for payment: ${dates.finalDateForPayment}`,
          `Payment notice deadline: ${dates.paymentNoticeDeadline}`,
          `Pay less notice deadline: ${dates.payLessNoticeDeadline}`,
          '',
          `NOTICE RECEIVED ${receivedAt}:`,
          '',
          body,
          '',
          'Assess this notice. Judge validity on content only — I have already',
          'computed the timing deadlines above and will apply them separately.',
        ].join('\n'),
      }],
    }),
    'Notice analysis',
  );

  const analysis = response.parsed_output;
  if (!analysis) throw new Error('Could not assess the notice. Review it manually.');

  const kind: PayerNotice['kind'] =
    analysis.kind === 'pay_less_notice' ? 'pay_less_notice' : 'payment_notice';

  const deadline =
    kind === 'pay_less_notice' ? dates.payLessNoticeDeadline : dates.paymentNoticeDeadline;
  const inTime = receivedAt <= deadline;

  // Where the model is unsure, resolve in favour of the notice being valid.
  // Assuming validity is the safe error: the subcontractor negotiates instead of
  // adjudicating. Assuming invalidity is the expensive one.
  const arguable = !analysis.is_valid && analysis.confidence < VALIDITY_CONFIDENCE_FLOOR;
  const treatAsValid = analysis.is_valid || arguable;

  return {
    analysis,
    arguable,
    inTime,
    deadline,
    notice: {
      applicationId: app.id,
      kind,
      receivedAt,
      statedSumPence: poundsToPence(analysis.stated_sum_gbp),
      body,
      isValid: treatAsValid ? 1 : 0,
      validityRationale: arguable
        ? `Arguably invalid (confidence ${(analysis.confidence * 100).toFixed(0)}%): ${analysis.rationale} — treated as valid pending advice, because acting on a wrong invalidity call is the expensive mistake.`
        : analysis.rationale,
    },
  };
}
