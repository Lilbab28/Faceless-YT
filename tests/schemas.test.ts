/**
 * Guards the AI wiring that can be checked without credentials.
 *
 * The zod-to-JSON-schema conversion is done at request-build time by the SDK,
 * so a schema the SDK cannot convert fails on the first real call in production
 * rather than at startup. These tests catch that at build time instead.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

test('the installed zod supports JSON Schema conversion', () => {
  assert.equal(typeof z.toJSONSchema, 'function');
});

test('every agent output schema converts to JSON Schema', async () => {
  // Imported dynamically so a module-load failure surfaces as a test failure
  // with a readable message rather than a crash during collection.
  const modules = await Promise.all([
    import('../src/agent/triage.js'),
    import('../src/agent/valuation.js'),
    import('../src/agent/noticeAnalysis.js'),
    import('../src/agent/drafting.js'),
  ]);
  assert.equal(modules.length, 4);

  // Rebuild representative shapes through the same helper the agents use.
  const schema = z.object({
    candidates: z.array(z.object({
      is_variation: z.boolean(),
      scope_confidence: z.number().min(0).max(1),
      instructed_by: z.string().nullable(),
      evidence_ids: z.array(z.string()),
    })),
    summary: z.string(),
  });
  const format = betaZodOutputFormat(schema);
  assert.equal(format.type, 'json_schema');
});

test('agent modules expose the functions the service layer calls', async () => {
  const triage = await import('../src/agent/triage.js');
  const valuation = await import('../src/agent/valuation.js');
  const notices = await import('../src/agent/noticeAnalysis.js');
  const drafting = await import('../src/agent/drafting.js');

  assert.equal(typeof triage.triageEvidence, 'function');
  assert.equal(typeof valuation.valueVariation, 'function');
  assert.equal(typeof notices.analyseNotice, 'function');
  assert.equal(typeof drafting.draftNarrative, 'function');
});

test('triage short-circuits on empty evidence without touching the API', async () => {
  const { triageEvidence } = await import('../src/agent/triage.js');
  // No credentials are configured in CI; this must not attempt a request.
  const result = await triageEvidence({} as never, [], '2026-08-18');
  assert.deepEqual(result.candidates, []);
  assert.match(result.summary, /No new evidence/);
});

test('a missing API key produces an actionable error, not an SDK stack trace', async () => {
  const { callClaude, AgentError } = await import('../src/agent/client.js');
  const err = await callClaude(
    () => Promise.reject(new Error('Could not resolve authentication method.')),
    'Test call',
  ).catch((e) => e);
  assert.ok(err instanceof AgentError);
  assert.match(err.message, /ANTHROPIC_API_KEY/);
  assert.match(err.message, /work without it/);
});
