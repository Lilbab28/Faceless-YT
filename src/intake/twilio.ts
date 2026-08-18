/**
 * Twilio WhatsApp adapter.
 *
 * Two things here are security-critical and easy to get wrong:
 *
 * 1. Signature verification. Without it, anyone who learns the webhook URL can
 *    inject fabricated site records into a live claim. Fabricated evidence in
 *    an adjudication bundle is far worse for the subcontractor than no evidence.
 *
 * 2. Media fetching. Twilio media URLs need HTTP basic auth with the account
 *    credentials, and the fetched bytes must be size-capped — an unbounded
 *    download from a URL supplied in the request body is a denial-of-service
 *    waiting to happen.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { InboundAttachment, InboundMessage } from './types.js';

/** Twilio caps WhatsApp media at 16MB; refuse anything beyond that. */
const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
const MEDIA_FETCH_TIMEOUT_MS = 20_000;

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  /** Where downloaded media is written. */
  mediaDir: string;
  /**
   * Public URL Twilio was configured to call, exactly as Twilio sees it.
   * Signature verification hashes this string, so a proxy that rewrites the
   * host will break verification unless this is set to the external URL.
   */
  webhookUrl: string;
}

export function twilioConfigFromEnv(): TwilioConfig | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const webhookUrl = process.env.TWILIO_WEBHOOK_URL;
  if (!accountSid || !authToken || !webhookUrl) return null;
  return {
    accountSid,
    authToken,
    webhookUrl,
    mediaDir: process.env.MEDIA_DIR ?? './media',
  };
}

/**
 * Verify X-Twilio-Signature.
 *
 * Twilio concatenates the full URL with each POST parameter in *alphabetical
 * order by key* (key immediately followed by value, no separators), then takes
 * HMAC-SHA1 with the auth token and base64-encodes it.
 */
export function computeTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
): string {
  const payload = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return crypto.createHmac('sha1', authToken).update(Buffer.from(payload, 'utf8')).digest('base64');
}

export function verifyTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
  signature: string | undefined,
): boolean {
  if (!signature) return false;
  const expected = computeTwilioSignature(authToken, url, params);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  // Length check first: timingSafeEqual throws on a length mismatch, and the
  // length of a base64 SHA1 is not a secret.
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Strip the `whatsapp:` scheme Twilio prefixes onto WhatsApp addresses. */
export function normalisePhone(raw: string): string {
  return raw.replace(/^whatsapp:/i, '').trim();
}

/**
 * Download one media item to disk.
 * Returns null rather than throwing: one unreadable photo must not discard the
 * text of the message it arrived with.
 */
async function fetchMedia(
  config: TwilioConfig,
  url: string,
  mediaType: string,
  index: number,
  externalId: string,
): Promise<InboundAttachment | null> {
  const auth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Basic ${auth}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[twilio] media fetch ${index} failed: HTTP ${res.status}`);
      return null;
    }

    // Trust the header only as an early reject; the real cap is on the bytes.
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > MAX_MEDIA_BYTES) {
      console.error(`[twilio] media ${index} declared ${declared} bytes, over cap`);
      return null;
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength > MAX_MEDIA_BYTES) {
      console.error(`[twilio] media ${index} was ${buffer.byteLength} bytes, over cap`);
      return null;
    }

    await fs.mkdir(config.mediaDir, { recursive: true });
    // Filename derives from our own ids, never from provider-supplied text —
    // a crafted filename must not be able to escape the media directory.
    const safeId = externalId.replace(/[^A-Za-z0-9_-]/g, '');
    const filePath = path.join(config.mediaDir, `${safeId}-${index}${extensionFor(mediaType)}`);
    await fs.writeFile(filePath, buffer);

    return { path: filePath, mediaType, sourceUrl: url };
  } catch (err) {
    console.error(`[twilio] media fetch ${index} errored:`, (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'audio/ogg': '.ogg', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/amr': '.amr',
  'video/mp4': '.mp4', 'application/pdf': '.pdf',
};

export function extensionFor(mediaType: string): string {
  return EXTENSIONS[mediaType.split(';')[0]!.trim().toLowerCase()] ?? '.bin';
}

/**
 * Turn a verified Twilio webhook body into an InboundMessage, downloading any
 * media as it goes.
 */
export async function parseTwilioWebhook(
  config: TwilioConfig,
  params: Record<string, string>,
): Promise<InboundMessage> {
  const externalId = params.MessageSid ?? params.SmsMessageSid ?? `twilio-${Date.now()}`;
  const numMedia = Number(params.NumMedia ?? '0');

  const attachments: InboundAttachment[] = [];
  for (let i = 0; i < numMedia; i++) {
    const url = params[`MediaUrl${i}`];
    const mediaType = params[`MediaContentType${i}`] ?? 'application/octet-stream';
    if (!url) continue;
    const attachment = await fetchMedia(config, url, mediaType, i, externalId);
    if (attachment) attachments.push(attachment);
  }

  const from = normalisePhone(params.From ?? '');
  return {
    externalId,
    from,
    to: normalisePhone(params.To ?? ''),
    text: (params.Body ?? '').trim(),
    attachments,
    receivedAt: new Date(),
    provider: (params.From ?? '').toLowerCase().startsWith('whatsapp:')
      ? 'twilio_whatsapp'
      : 'twilio_sms',
  };
}

/** Minimal TwiML reply. Escaped, because the body echoes computed figures. */
export function twiml(message: string): string {
  if (!message) return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
  const escaped = message.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escaped}</Message></Response>`;
}
