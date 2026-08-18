/**
 * Routes an inbound message to a project and turns it into evidence.
 *
 * Design rules, learned from how this actually gets used:
 *
 * - ALWAYS reply. A subbie who texts a voice note and hears nothing back
 *   assumes it failed and stops using the product. The reply is the receipt.
 * - NEVER accept from an unknown number. Anyone who learns the webhook URL
 *   could otherwise inject fabricated site records into a live claim.
 * - NEVER silently pick a project when the sender works on several. Filing a
 *   variation against the wrong site is worse than asking a one-word question.
 */

import { toISO } from '../domain/calendar.js';
import { formatPence } from '../domain/money.js';
import * as repo from '../db/repo.js';
import { buildDashboard } from '../api/service.js';
import { classifySource, type InboundMessage, type IntakeResult } from './types.js';

/** Commands a subcontractor can text instead of opening the app. */
type Command = 'status' | 'help' | 'projects';

function parseCommand(text: string): Command | null {
  const word = text.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (!word || word.length > 10) return null;
  if (['status', 'money', 'owed', 'chase'].includes(word)) return 'status';
  if (['help', 'commands', 'info'].includes(word)) return 'help';
  if (['projects', 'jobs', 'sites'].includes(word)) return 'projects';
  return null;
}

const HELP = [
  'SiteCase — just send it and forget it.',
  '',
  'Forward any WhatsApp, voice note or photo from site and I will work out',
  'whether it is a variation and how long you have to notify it.',
  '',
  'Text STATUS for what you are owed and what is running out of time.',
  'Text PROJECTS to see which sites this number is set up on.',
].join('\n');

/**
 * The STATUS reply. Leads with money, because "you have 3 outstanding items"
 * gets ignored and "£18,927 walks on Friday" does not.
 */
function statusReply(projectId: string): string {
  const dash = buildDashboard(projectId);
  const s = dash.summary;
  const urgent = dash.deadlines.filter(
    (d) => d.severity === 'critical' || d.severity === 'missed' || d.severity === 'urgent',
  );

  const lines = [`${dash.project.name}`];

  if (s.smashAndGrabPence > 0) {
    lines.push(`${formatPence(s.smashAndGrabPence, { decimals: false })} payable in full — they served no valid notice.`);
  }
  if (s.overduePence > 0) {
    lines.push(`${formatPence(s.overduePence, { decimals: false })} overdue.`);
  }
  if (s.unnotifiedVariationPence > 0) {
    lines.push(`${formatPence(s.unnotifiedVariationPence, { decimals: false })} of variations not yet notified.`);
  }

  if (!urgent.length) {
    lines.push('Nothing urgent today.');
    return lines.join('\n');
  }

  lines.push('');
  // Three is about what fits in a notification without being scrolled past.
  for (const d of urgent.slice(0, 3)) {
    const when = d.daysRemaining < 0
      ? `${Math.abs(d.daysRemaining)}d LATE`
      : d.daysRemaining === 0 ? 'TODAY' : `${d.daysRemaining}d left`;
    lines.push(`• ${when} — ${d.title}`);
  }
  if (urgent.length > 3) lines.push(`…and ${urgent.length - 3} more.`);

  return lines.join('\n');
}

/** Confirmation that names what was captured, so mistakes are caught same-day. */
function evidenceReply(message: InboundMessage, contactName: string): string {
  const photos = message.attachments.filter((a) => a.mediaType.startsWith('image/')).length;
  const audio = message.attachments.filter((a) => a.mediaType.startsWith('audio/')).length;

  const parts: string[] = [];
  if (message.text) parts.push('your message');
  if (photos) parts.push(`${photos} photo${photos === 1 ? '' : 's'}`);
  if (audio) parts.push(`${audio} voice note${audio === 1 ? '' : 's'}`);

  const what = parts.length ? parts.join(' and ') : 'that';
  const captured = `Got ${what}, logged against today (${contactName}).`;

  return audio && !message.text
    ? `${captured}\n\nNote: voice notes need transcription set up before I can read them. It is saved either way.`
    : `${captured} I will flag it if it looks like a variation.`;
}

export interface RouterOptions {
  /** Overrides the record date. Site messages are about today unless told otherwise. */
  occurredAt?: string;
}

export function handleInbound(
  message: InboundMessage,
  options: RouterOptions = {},
): IntakeResult {
  // Providers retry on timeout. Without this, one slow response becomes two
  // identical variations in the claim.
  if (message.externalId) {
    const existing = repo.evidenceByExternalId(message.externalId);
    if (existing) {
      return { outcome: 'duplicate', reply: '', evidenceId: existing.id, projectId: existing.projectId };
    }
  }

  const contacts = repo.contactsByPhone(message.from);

  if (!contacts.length) {
    return {
      outcome: 'rejected',
      reply:
        'This number is not set up on any SiteCase project, so nothing was saved. '
        + 'Ask whoever runs your account to add it.',
    };
  }

  const command = parseCommand(message.text);
  if (command && !message.attachments.length) {
    if (command === 'help') return { outcome: 'command', reply: HELP };
    if (command === 'projects') {
      const names = contacts
        .map((c) => repo.getProject(c.projectId)?.name)
        .filter((n): n is string => Boolean(n));
      return {
        outcome: 'command',
        reply: `This number is set up on:\n${names.map((n) => `• ${n}`).join('\n')}`,
      };
    }
    // STATUS across every project this number can see.
    return {
      outcome: 'command',
      reply: contacts.map((c) => statusReply(c.projectId)).join('\n\n———\n\n'),
    };
  }

  if (!message.text && !message.attachments.length) {
    return { outcome: 'rejected', reply: '' };
  }

  // Several projects and nothing to disambiguate on: ask rather than guess.
  if (contacts.length > 1) {
    const named = contacts.find((c) => {
      const project = repo.getProject(c.projectId);
      return project ? message.text.toLowerCase().includes(project.name.toLowerCase().split(' ')[0]!.toLowerCase()) : false;
    });
    if (!named) {
      const names = contacts
        .map((c) => repo.getProject(c.projectId)?.name)
        .filter((n): n is string => Boolean(n));
      return {
        outcome: 'rejected',
        reply:
          `This number is on ${names.length} sites and I do not want to file this against the wrong one. `
          + `Send it again starting with the site name:\n${names.map((n) => `• ${n}`).join('\n')}`,
      };
    }
    return storeEvidence(message, named, options);
  }

  return storeEvidence(message, contacts[0]!, options);
}

function storeEvidence(
  message: InboundMessage,
  contact: repo.Contact,
  options: RouterOptions,
): IntakeResult {
  const attachments = message.attachments.map((a) => ({
    path: a.path,
    mediaType: a.mediaType,
    ...(a.sourceUrl ? { sourceUrl: a.sourceUrl } : {}),
    ...(a.transcript ? { transcript: a.transcript } : {}),
    ...(a.description ? { description: a.description } : {}),
  }));

  // Attribution matters commercially, not just for tidiness: a message from
  // the contractor's site agent can BE the instruction, whereas the same words
  // from our own foreman are a record that one was given.
  const attribution = contact.canInstruct
    ? `${contact.name} (${contact.role || 'contractor'} — can instruct)`
    : `${contact.name}${contact.role ? ` (${contact.role})` : ''}`;

  const body = [
    message.text,
    ...message.attachments.map((a) => {
      if (a.transcript) return `[voice note] ${a.transcript}`;
      if (a.description) return `[photo] ${a.description}`;
      if (a.mediaType.startsWith('audio/')) return '[voice note attached — not yet transcribed]';
      if (a.mediaType.startsWith('image/')) return '[photo attached]';
      return `[${a.mediaType} attached]`;
    }),
  ].filter(Boolean).join('\n');

  const evidence = repo.insertEvidence({
    projectId: contact.projectId,
    source: classifySource(message),
    content: body,
    author: attribution,
    occurredAt: options.occurredAt ?? toISO(message.receivedAt),
    attachmentPath: null,
    attachments,
    externalId: message.externalId,
    contactId: contact.id,
    variationId: null,
    triaged: 0,
  });

  return {
    outcome: 'evidence',
    reply: evidenceReply(message, contact.name),
    evidenceId: evidence.id,
    projectId: contact.projectId,
  };
}
