/**
 * Prices a variation into a defensible build-up.
 *
 * The agent produces the LINES; the arithmetic is done in domain/variation.ts.
 * Letting the model total its own columns is how you end up serving a notice
 * with a £3 error in it and losing the argument about everything else.
 */

import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { MODEL, callClaude, getClient } from './client.js';
import { VALUATION_SYSTEM, projectContext } from './prompts.js';
import { poundsToPence } from '../domain/money.js';
import type { Evidence, Project, Variation, VariationLine } from '../domain/types.js';

const LineSchema = z.object({
  description: z.string(),
  quantity: z.number(),
  unit: z.string().describe('m2, m3, nr, hr, week, item, etc.'),
  rate_gbp: z.number().describe('Rate per unit in pounds'),
  basis: z.enum(['contract_rates', 'pro_rata', 'fair_rates', 'daywork', 'lump_sum']),
  justification: z.string().describe('Why this rate and this basis — one sentence'),
});

const ValuationSchema = z.object({
  lines: z.array(LineSchema),
  ohp_percent: z.number().describe('Overhead and profit percentage, from the contract if stated'),
  delay_days: z.number(),
  /** Prolongation is priced separately from the direct work — different arguments, different evidence. */
  prolongation_note: z.string(),
  assumptions: z.array(z.string()).describe('Every assumption made, so the subcontractor can correct them'),
  weaknesses: z.array(z.string()).describe('Where the contractor will push back, stated honestly'),
  narrative: z.string().describe('The explanation that goes on the quotation, 1-2 paragraphs'),
});

export type ValuationResult = z.infer<typeof ValuationSchema>;

export async function valueVariation(
  project: Project,
  variation: Variation,
  evidence: Evidence[],
): Promise<{ result: ValuationResult; lines: VariationLine[] }> {
  const response = await callClaude(
    () => getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: 'high' },
      output_format: betaZodOutputFormat(ValuationSchema),
      system: [{ type: 'text', text: VALUATION_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{
        role: 'user',
        content: [
          projectContext(project),
          '',
          `VARIATION ${variation.ref}: ${variation.title}`,
          variation.description,
          '',
          `Instructed: ${variation.instructedAt ?? 'not formally instructed'}`,
          `Aware from: ${variation.awareOfAt}`,
          variation.wasVerbal ? 'Instruction was VERBAL.' : '',
          '',
          'SUPPORTING EVIDENCE:',
          evidence.map((e) => `[${e.occurredAt}] ${e.source}${e.author ? ` from ${e.author}` : ''}: ${e.content}`).join('\n\n') || '(none attached)',
          '',
          'Price this variation. Use the contract rates in the contract notes where',
          'they apply. Be explicit about every assumption — the subcontractor will',
          'correct them before this goes out.',
        ].filter(Boolean).join('\n'),
      }],
    }),
    'Variation valuation',
  );

  const result = response.parsed_output;
  if (!result) throw new Error('Valuation could not be parsed. Try again or price it manually.');

  const lines: VariationLine[] = result.lines.map((l) => ({
    description: l.description,
    quantity: l.quantity,
    unit: l.unit,
    ratePence: poundsToPence(l.rate_gbp),
    basis: l.basis,
  }));

  return { result, lines };
}
