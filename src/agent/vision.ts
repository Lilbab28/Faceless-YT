/**
 * Reads photos from site.
 *
 * Subcontractors photograph everything and describe nothing. A phone full of
 * pictures of a trench is worthless in a dispute until someone writes down what
 * it shows and when. This turns each photo into a factual description that
 * triage can then reason over, and that can be pasted under an exhibit in a
 * claim.
 *
 * The prompt pushes hard against speculation: an invented dimension in a
 * photo caption is the kind of thing that gets a whole claim disbelieved.
 */

import fs from 'node:fs/promises';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type Anthropic from '@anthropic-ai/sdk';
import { MODEL, callClaude, getClient } from './client.js';

/** Media types the Messages API accepts as images. */
const SUPPORTED = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export function isSupportedImage(mediaType: string): boolean {
  return SUPPORTED.has(mediaType.split(';')[0]!.trim().toLowerCase());
}

const PhotoSchema = z.object({
  description: z.string().describe('What the photo shows, factually. 1-3 sentences.'),
  visible_features: z.array(z.string()).describe('Specific things visible: materials, depths shown on a tape, drawing numbers, plant, defects'),
  measurements_shown: z.array(z.string()).describe('Only measurements actually legible in the photo, e.g. from a tape or staff. Empty if none.'),
  supports_claim: z.boolean().describe('Whether this photo would help evidence a variation claim'),
  what_is_missing: z.string().describe('What the subcontractor should have photographed alongside this to make it stick'),
});

export type PhotoReading = z.infer<typeof PhotoSchema>;

const VISION_SYSTEM = `
You describe construction site photographs so they can be used as evidence.

Rules:
- Describe ONLY what is visible. Never infer a dimension, a depth, a material
  grade or a date that the image does not actually show.
- If a tape measure, staff or level is in shot and legible, report the reading.
  If it is not legible, say so rather than estimating.
- Note anything that fixes the photo in time or place: drawing numbers on a
  print, plot markers, signage, weather, stage of construction.
- Be specific about construction detail. "Excavation" is useless; "open trench
  approximately one excavator bucket wide, exposed mass concrete at the base,
  granular fill stockpiled to the left" is evidence.
- If the photo is unclear, badly framed, or shows nothing useful, say that
  plainly. A photo that proves nothing should not be dressed up as proof.
`.trim();

/**
 * Describe a batch of photos from one message.
 *
 * Sent as a single request with all the images: photos from one message are
 * usually of the same thing from different angles, and describing them together
 * produces a far better reading than one at a time.
 */
export async function readPhotos(
  files: { path: string; mediaType: string }[],
  context: string,
): Promise<PhotoReading[]> {
  const usable = files.filter((f) => isSupportedImage(f.mediaType));
  if (!usable.length) return [];

  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const file of usable) {
    const data = await fs.readFile(file.path);
    blocks.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: file.mediaType.split(';')[0]!.trim() as 'image/jpeg',
        data: data.toString('base64'),
      },
    });
  }

  blocks.push({
    type: 'text',
    text: [
      context ? `Context from the person who sent these: ${context}` : '',
      '',
      `Describe each of the ${usable.length} photo(s) above, in order.`,
      'Return one entry per photo.',
    ].filter(Boolean).join('\n'),
  });

  const response = await callClaude(
    () => getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: 'medium' },
      output_format: betaZodOutputFormat(z.object({ photos: z.array(PhotoSchema) })),
      system: [{ type: 'text', text: VISION_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: blocks }],
    }),
    'Reading photos',
  );

  return response.parsed_output?.photos ?? [];
}
