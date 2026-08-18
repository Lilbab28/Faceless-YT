/**
 * Evidence triage: site noise in, candidate variations out.
 *
 * This is the top of the funnel and the thing that makes the product feel like
 * magic. A subbie forwards a WhatsApp thread and a voice note; the agent comes
 * back with "that's a variation worth about £6,200 and you have 9 days to
 * notify it".
 */

import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { MODEL, callClaude, getClient } from './client.js';
import { TRIAGE_SYSTEM, projectContext } from './prompts.js';
import type { Evidence, Project } from '../domain/types.js';

const CandidateSchema = z.object({
  is_variation: z.boolean(),
  title: z.string().describe('Short title, e.g. "Additional drainage to car park - revised drawing C-104 rev D"'),
  description: z.string().describe('What changed and why it is outside the original scope. 2-4 sentences, factual.'),
  evidence_ids: z.array(z.string()).describe('IDs of the evidence records that belong to this variation'),
  aware_of_date: z.string().describe('YYYY-MM-DD the subcontractor first became aware of the change'),
  instructed_date: z.string().nullable().describe('YYYY-MM-DD the instruction was given, or null if never formally instructed'),
  was_verbal: z.boolean().describe('True if the instruction was given verbally rather than in writing'),
  instructed_by: z.string().nullable().describe('Name or role of the person who gave the instruction'),
  authority_doubt: z.boolean().describe('True if it is unclear whether that person had authority to instruct variations'),
  scope_confidence: z.number().min(0).max(1),
  estimated_value_gbp: z.number().describe('Rough order-of-magnitude value in pounds, for triage only'),
  delay_days: z.number().describe('Estimated delay to the programme in days, 0 if none'),
  rationale: z.string().describe('Why this is or is not a variation, in plain English for the subcontractor'),
  missing_evidence: z.array(z.string()).describe('What else the subcontractor should capture to make this claim stick'),
});

const TriageResultSchema = z.object({
  candidates: z.array(CandidateSchema),
  /** Evidence that is genuinely just ordinary progress — closed off so it stops nagging. */
  discarded_evidence_ids: z.array(z.string()),
  summary: z.string(),
});

export type TriageCandidate = z.infer<typeof CandidateSchema>;
export type TriageResult = z.infer<typeof TriageResultSchema>;

function renderEvidence(items: Evidence[]): string {
  return items
    .map((e) => [
      `--- EVIDENCE ${e.id} ---`,
      `Source: ${e.source}`,
      `Occurred: ${e.occurredAt}`,
      e.author ? `From: ${e.author}` : null,
      e.attachmentPath ? `Attachment: ${e.attachmentPath}` : null,
      '',
      e.content,
    ].filter(Boolean).join('\n'))
    .join('\n\n');
}

/**
 * Review untriaged evidence and propose variations.
 *
 * Nothing here writes to the database or serves anything — the subcontractor
 * confirms every candidate before it becomes a variation. Auto-serving notices
 * on a main contractor without a human read would be a product-ending mistake.
 */
export async function triageEvidence(
  project: Project,
  evidence: Evidence[],
  today: string,
): Promise<TriageResult> {
  if (!evidence.length) {
    return { candidates: [], discarded_evidence_ids: [], summary: 'No new evidence to review.' };
  }

  const response = await callClaude(
    () => getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'high' },
      output_format: betaZodOutputFormat(TriageResultSchema),
      system: [{ type: 'text', text: TRIAGE_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{
        role: 'user',
        content: [
          projectContext(project),
          '',
          `TODAY: ${today}`,
          '',
          'SITE RECORDS TO REVIEW:',
          '',
          renderEvidence(evidence),
          '',
          'Review these records. Group related records into single variations.',
          'Return every candidate you find, including ones you are unsure about —',
          'set scope_confidence to reflect that uncertainty. Put evidence that is',
          'clearly just ordinary contract work into discarded_evidence_ids.',
        ].join('\n'),
      }],
    }),
    'Evidence triage',
  );

  return response.parsed_output ?? {
    candidates: [], discarded_evidence_ids: [],
    summary: 'Triage returned no parseable result. Review the evidence manually.',
  };
}
