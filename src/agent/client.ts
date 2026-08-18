import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-opus-5';

/** Effort tuning. Triage runs on every inbound message, so it gets a lower setting. */
export type Effort = 'low' | 'medium' | 'high';

export const DEFAULT_EFFORT = (process.env.AGENT_EFFORT ?? 'high') as Effort;

let client: Anthropic | null = null;

/**
 * Resolves credentials from the environment (ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN,
 * or an `ant auth login` profile). Never hardcode a key.
 */
export function getClient(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}

export class AgentError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'AgentError';
  }
}

/**
 * Wrap an SDK call with error handling that distinguishes retryable from
 * terminal failures. A subcontractor uploading a voice note from a site with
 * one bar of signal will hit these, so the messages are written for them.
 */
export async function callClaude<T>(fn: () => Promise<T>, context: string): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    // Thrown before any request is made when no credential can be resolved.
    // Worth its own branch: it is the first wall every new install hits.
    if ((err as Error).message?.includes('Could not resolve authentication')) {
      throw new AgentError(
        `${context}: no API key configured. Copy .env.example to .env and set ANTHROPIC_API_KEY. `
        + `Deadline tracking and the payment documents work without it; drafting and triage do not.`,
        err,
      );
    }
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AgentError(
        `${context}: API key rejected. Check ANTHROPIC_API_KEY in your .env file.`, err,
      );
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AgentError(`${context}: rate limited — try again in a moment.`, err);
    }
    if (err instanceof Anthropic.APIConnectionError) {
      throw new AgentError(`${context}: could not reach the API. Check your connection.`, err);
    }
    if (err instanceof Anthropic.APIError) {
      throw new AgentError(`${context}: API returned ${err.status}. ${err.message}`, err);
    }
    throw new AgentError(`${context}: ${(err as Error).message}`, err);
  }
}
