/**
 * Provider-neutral shape for anything arriving from site.
 *
 * Twilio is the first adapter, but the domain must not know that. A subbie who
 * switches to a different WhatsApp provider, or who forwards by email, should
 * not require changes below this file.
 */

import type { EvidenceSource } from '../domain/types.js';

export interface InboundAttachment {
  /** Where we stored it locally. */
  path: string;
  mediaType: string;
  /** Provider URL, kept so a lost local file can be re-fetched. */
  sourceUrl?: string;
  /** Filled in later for audio, once transcription runs. */
  transcript?: string;
  /** Filled in by the vision pass at triage time. */
  description?: string;
}

export interface InboundMessage {
  /** Provider's message id. Used to make delivery idempotent — providers retry. */
  externalId: string;
  /** E.164 where available, e.g. +447700900123. */
  from: string;
  /** The number the message was sent TO, which identifies the account. */
  to: string;
  text: string;
  attachments: InboundAttachment[];
  receivedAt: Date;
  provider: 'twilio_whatsapp' | 'twilio_sms' | 'email' | 'manual';
}

/** What the router decided to do, and what to say back to the sender. */
export interface IntakeResult {
  /** 'evidence' stored something; 'command' answered a question; 'rejected' did neither. */
  outcome: 'evidence' | 'command' | 'rejected' | 'duplicate';
  /** Message to send back. Empty string means stay silent. */
  reply: string;
  evidenceId?: string;
  projectId?: string;
}

/**
 * Speech-to-text. Claude does not accept audio, so voice notes need a separate
 * service (Deepgram, AssemblyAI, Whisper). Deliberately an interface with no
 * default implementation rather than a silent no-op: a voice note that vanishes
 * without trace is worse than one that is loudly rejected, because the
 * subcontractor believes their evidence is safe when it is not.
 */
export interface Transcriber {
  transcribe(audio: Buffer, mediaType: string): Promise<string>;
}

export class TranscriptionUnavailable extends Error {
  constructor() {
    super(
      'No transcription service is configured, so this voice note was stored '
      + 'but not transcribed. Set one up in src/intake/transcription.ts, or type '
      + 'what was said into the app.',
    );
    this.name = 'TranscriptionUnavailable';
  }
}

/** Guess an evidence source from what actually arrived. */
export function classifySource(message: InboundMessage): EvidenceSource {
  const hasAudio = message.attachments.some((a) => a.mediaType.startsWith('audio/'));
  if (hasAudio) return 'voice_note';
  const hasImage = message.attachments.some((a) => a.mediaType.startsWith('image/'));
  if (hasImage) return 'photo';
  if (message.provider === 'email') return 'email';
  return 'whatsapp';
}
