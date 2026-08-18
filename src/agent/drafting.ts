/**
 * Generates the narrative paragraphs that templates slot in.
 *
 * The agent never writes a date, a sum, or a clause reference — those come from
 * the template. It writes the description of what happened on site, which is the
 * part a QS would actually spend time on.
 */

import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { MODEL, callClaude, getClient } from './client.js';
import { DRAFTING_STYLE, projectContext } from './prompts.js';
import type { Evidence, Project, Variation } from '../domain/types.js';

const NarrativeSchema = z.object({
  narrative: z.string().describe('The narrative paragraphs. Markdown, no headings, no dates in prose where the template supplies them.'),
  placeholders: z.array(z.string()).describe('Any [CONFIRM: ...] placeholders used, so the UI can prompt the user'),
});

export type NarrativeKind = 'cvi' | 'variation_notice' | 'quotation';

const INSTRUCTIONS: Record<NarrativeKind, string> = {
  cvi: `Write the body describing the verbal instruction being confirmed.
State precisely what you were told to do, by whom, and in what circumstances,
drawn strictly from the evidence. Describe the work as instructed, not as
completed. Do not include dates in the prose — the template supplies them.
Keep it to 2-4 short paragraphs.`,

  variation_notice: `Write the body describing the event.
Cover: what changed, what caused it (a revised drawing, an instruction, another
trade, a site condition), and how it differs from the original sub-contract
scope. Be factual and specific — reference drawing numbers, locations, and
levels where the evidence gives them. Do not price it and do not argue
entitlement at length; this notice exists to start the clock, not to win the
argument. 2-4 short paragraphs.`,

  quotation: `Write the covering narrative for a priced quotation.
Explain what the work comprises, the basis on which it has been valued, and
anything about the circumstances that affected the cost (out-of-hours working,
restricted access, double handling). Be matter-of-fact. 1-2 paragraphs.`,
};

export async function draftNarrative(
  kind: NarrativeKind,
  project: Project,
  variation: Variation,
  evidence: Evidence[],
  extraContext = '',
): Promise<z.infer<typeof NarrativeSchema>> {
  const response = await callClaude(
    () => getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: 'medium' },
      output_format: betaZodOutputFormat(NarrativeSchema),
      system: [{ type: 'text', text: DRAFTING_STYLE, cache_control: { type: 'ephemeral' } }],
      messages: [{
        role: 'user',
        content: [
          projectContext(project),
          '',
          `VARIATION ${variation.ref}: ${variation.title}`,
          variation.description,
          variation.instructedBy ? `Instructed by: ${variation.instructedBy}` : '',
          variation.wasVerbal ? 'The instruction was VERBAL.' : '',
          '',
          'EVIDENCE:',
          evidence.map((e) => `[${e.occurredAt}] ${e.source}${e.author ? ` from ${e.author}` : ''}: ${e.content}`).join('\n\n') || '(none)',
          extraContext ? `\n${extraContext}` : '',
          '',
          INSTRUCTIONS[kind],
        ].filter(Boolean).join('\n'),
      }],
    }),
    'Drafting narrative',
  );

  return response.parsed_output ?? {
    narrative: '[CONFIRM: describe the work — automatic drafting failed]',
    placeholders: ['description of the work'],
  };
}
