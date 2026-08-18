import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  computeTwilioSignature, extensionFor, normalisePhone, twiml, verifyTwilioSignature,
} from '../src/intake/twilio.js';
import { classifySource } from '../src/intake/types.js';
import twilioPkg from 'twilio';
import type { InboundMessage } from '../src/intake/types.js';

/** twilio ships CJS; pull the validator off the default export. */
const { validateRequest } = twilioPkg as unknown as {
  validateRequest: (token: string, sig: string, url: string, params: Record<string, string>) => boolean;
};

const TEST_DB = './test-intake.db';
process.env.DB_PATH = TEST_DB;

// Imported after DB_PATH is set so the connection opens against the test file.
const { getDb, closeDb } = await import('../src/db/index.js');
const repo = await import('../src/db/repo.js');
const { handleInbound } = await import('../src/intake/router.js');
const { CONTRACT_FORM_DEFAULTS } = await import('../src/domain/contractForms.js');

function freshDb() {
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.unlinkSync(TEST_DB + suffix); } catch { /* not there */ }
  }
  getDb(TEST_DB);
}

function seedProject(name = 'Test Site') {
  return repo.insertProject({
    name, siteAddress: '1 Test Road', mainContractor: 'Acme Construction',
    subcontractorName: 'Test Groundworks', contractSumPence: 10_000_000,
    startDate: '2026-01-01', contract: CONTRACT_FORM_DEFAULTS.NEC4_Sub,
    contractNotes: '',
  });
}

function message(overrides: Partial<InboundMessage> = {}): InboundMessage {
  return {
    externalId: `SM${Math.random().toString(36).slice(2, 12)}`,
    from: '+447700900123', to: '+447700900999',
    text: 'They want the drainage moved 4m south, doing it now',
    attachments: [], receivedAt: new Date('2026-08-18T09:00:00Z'),
    provider: 'twilio_whatsapp', ...overrides,
  };
}

beforeEach(freshDb);

// ---------------------------------------------------------------- signature

/**
 * Cross-check against Twilio's own library.
 *
 * This is the test that matters most in the file. Signature verification is
 * what stops anyone who learns the webhook URL from injecting fabricated site
 * records into a live claim, and hand-rolled crypto that is subtly wrong looks
 * exactly like hand-rolled crypto that is right. `twilio` is a devDependency
 * only — it is used to check our implementation, never shipped.
 */
test('our signature agrees with the official Twilio library', () => {
  const cases: { token: string; url: string; params: Record<string, string> }[] = [
    // Twilio's documented worked example.
    { token: '12345', url: 'https://mycompany.com/myapp.php?foo=1&bar=2',
      params: { Caller: '+14158675309', Digits: '1234', From: '+14158675309', To: '+18005551212' } },
    // A realistic WhatsApp delivery.
    { token: 'sekrit', url: 'https://sitecase.example.com/webhooks/twilio/whatsapp',
      params: { MessageSid: 'SM123', From: 'whatsapp:+447700900123', To: 'whatsapp:+447700900999',
                Body: 'They moved the drainage 4m south', NumMedia: '0' } },
    // Edge cases: no params, empty values, mixed-case keys.
    { token: 'tok', url: 'https://e.com/h', params: {} },
    { token: 'tok', url: 'https://e.com/h', params: { Zebra: 'z', alpha: 'a', Middle: '' } },
    // Non-ASCII and characters with meaning in URLs — a site message will
    // contain pound signs, quotes and emoji sooner or later.
    { token: 'tok', url: 'https://e.com/h',
      params: { Body: 'unicode £ € — "quotes" and emoji 🚧', NumMedia: '2',
                MediaUrl0: 'https://api.twilio.com/x/Media/ME1', MediaContentType0: 'image/jpeg' } },
    { token: 'tok', url: 'https://e.com/h?a=1&a=2', params: { B: 'x&y=z', A: 'plus+space value' } },
  ];

  for (const [i, c] of cases.entries()) {
    const ours = computeTwilioSignature(c.token, c.url, c.params);
    assert.equal(
      validateRequest(c.token, ours, c.url, c.params), true,
      `case ${i}: Twilio's library rejected a signature we produced`,
    );
    assert.equal(verifyTwilioSignature(c.token, c.url, c.params, ours), true);
  }

  // And the known-good vector, now that it is confirmed against the library.
  assert.equal(
    computeTwilioSignature('12345', 'https://mycompany.com/myapp.php?foo=1&bar=2',
      { Caller: '+14158675309', Digits: '1234', From: '+14158675309', To: '+18005551212' }),
    'V4AdhXOYoGGDl714zmEWoHCrr0A=',
  );
});

test('both implementations reject a tampered body', () => {
  const token = 'sekrit';
  const url = 'https://sitecase.example.com/webhooks/twilio/whatsapp';
  const params = { MessageSid: 'SM1', From: 'whatsapp:+447700900123', Body: 'real message' };
  const signature = computeTwilioSignature(token, url, params);
  const tampered = { ...params, Body: 'fabricated instruction to move the drainage' };

  assert.equal(validateRequest(token, signature, url, tampered), false);
  assert.equal(verifyTwilioSignature(token, url, tampered, signature), false);
});

test('parameter order does not change the signature', () => {
  const url = 'https://example.com/hook';
  const a = computeTwilioSignature('tok', url, { Zebra: 'z', Alpha: 'a', Middle: 'm' });
  const b = computeTwilioSignature('tok', url, { Middle: 'm', Alpha: 'a', Zebra: 'z' });
  assert.equal(a, b);
});

test('verification accepts a good signature and rejects tampering', () => {
  const url = 'https://example.com/hook';
  const params = { Body: 'hello', From: 'whatsapp:+447700900123' };
  const sig = computeTwilioSignature('secret', url, params);

  assert.equal(verifyTwilioSignature('secret', url, params, sig), true);
  // Body changed after signing.
  assert.equal(verifyTwilioSignature('secret', url, { ...params, Body: 'evil' }, sig), false);
  // Wrong token.
  assert.equal(verifyTwilioSignature('wrong', url, params, sig), false);
  // Wrong URL.
  assert.equal(verifyTwilioSignature('secret', 'https://evil.com/hook', params, sig), false);
});

test('a missing or malformed signature is rejected, not thrown on', () => {
  const params = { Body: 'hi' };
  assert.equal(verifyTwilioSignature('secret', 'https://e.com', params, undefined), false);
  assert.equal(verifyTwilioSignature('secret', 'https://e.com', params, ''), false);
  // Different length must not blow up timingSafeEqual.
  assert.equal(verifyTwilioSignature('secret', 'https://e.com', params, 'short'), false);
});

// ------------------------------------------------------------------ parsing

test('whatsapp: prefix is stripped from addresses', () => {
  assert.equal(normalisePhone('whatsapp:+447700900123'), '+447700900123');
  assert.equal(normalisePhone('+447700900123'), '+447700900123');
});

test('media extensions map from content type, defaulting safely', () => {
  assert.equal(extensionFor('image/jpeg'), '.jpg');
  assert.equal(extensionFor('audio/ogg; codecs=opus'), '.ogg');
  assert.equal(extensionFor('application/x-unknown'), '.bin');
});

test('TwiML escapes its payload', () => {
  const xml = twiml('Owed £5 & "more" <now>');
  assert.match(xml, /&amp;/);
  assert.match(xml, /&lt;now&gt;/);
  assert.match(xml, /&quot;/);
  assert.doesNotMatch(xml, /<now>/);
});

test('an empty reply produces a silent TwiML response', () => {
  assert.match(twiml(''), /<Response><\/Response>/);
});

test('source is classified from what actually arrived', () => {
  assert.equal(classifySource(message()), 'whatsapp');
  assert.equal(classifySource(message({
    attachments: [{ path: 'a.jpg', mediaType: 'image/jpeg' }],
  })), 'photo');
  // Audio wins over image: a voice note with a photo is still a voice note.
  assert.equal(classifySource(message({
    attachments: [
      { path: 'a.jpg', mediaType: 'image/jpeg' },
      { path: 'b.ogg', mediaType: 'audio/ogg' },
    ],
  })), 'voice_note');
});

// ------------------------------------------------------------------ routing

test('an unknown number is rejected and nothing is stored', () => {
  const project = seedProject();
  const result = handleInbound(message());
  assert.equal(result.outcome, 'rejected');
  assert.match(result.reply, /not set up/);
  assert.equal(repo.listEvidence(project.id).length, 0);
});

test('a registered number creates evidence and gets a receipt', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim Mahoney',
    role: 'foreman', canInstruct: 0, party: 'subcontractor',
  });

  const result = handleInbound(message());
  assert.equal(result.outcome, 'evidence');
  assert.match(result.reply, /Got your message/);

  const stored = repo.listEvidence(project.id);
  assert.equal(stored.length, 1);
  assert.match(stored[0]!.content, /drainage moved 4m south/);
  assert.match(stored[0]!.author!, /Jim Mahoney/);
  assert.equal(stored[0]!.triaged, 0);
  assert.equal(stored[0]!.occurredAt, '2026-08-18');
});

test('a contractor who can instruct is attributed as such', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'D. Fletcher',
    role: 'site agent', canInstruct: 1, party: 'contractor',
  });
  handleInbound(message());
  const stored = repo.listEvidence(project.id)[0]!;
  assert.match(stored.author!, /can instruct/);
});

test('redelivery of the same message does not duplicate evidence', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });

  const msg = message({ externalId: 'SM_RETRY_1' });
  const first = handleInbound(msg);
  const second = handleInbound(msg);

  assert.equal(first.outcome, 'evidence');
  assert.equal(second.outcome, 'duplicate');
  assert.equal(second.reply, '');
  assert.equal(repo.listEvidence(project.id).length, 1);
});

test('a number on two sites is asked which one, rather than guessed', () => {
  const a = seedProject('Brookfield Gardens');
  const b = seedProject('Kingsway Depot');
  for (const project of [a, b]) {
    repo.insertContact({
      projectId: project.id, phone: '+447700900123', name: 'Jim',
      role: '', canInstruct: 0, party: 'subcontractor',
    });
  }

  const result = handleInbound(message());
  assert.equal(result.outcome, 'rejected');
  assert.match(result.reply, /two sites|2 sites/i);
  assert.equal(repo.listEvidence(a.id).length, 0);
  assert.equal(repo.listEvidence(b.id).length, 0);
});

test('naming the site in the message resolves the ambiguity', () => {
  const a = seedProject('Brookfield Gardens');
  const b = seedProject('Kingsway Depot');
  for (const project of [a, b]) {
    repo.insertContact({
      projectId: project.id, phone: '+447700900123', name: 'Jim',
      role: '', canInstruct: 0, party: 'subcontractor',
    });
  }

  const result = handleInbound(message({ text: 'Kingsway — they moved the kerb line again' }));
  assert.equal(result.outcome, 'evidence');
  assert.equal(repo.listEvidence(b.id).length, 1);
  assert.equal(repo.listEvidence(a.id).length, 0);
});

test('photos are stored as attachments and noted in the body', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });

  const result = handleInbound(message({
    text: 'Obstruction in the trench',
    attachments: [
      { path: '/media/a.jpg', mediaType: 'image/jpeg' },
      { path: '/media/b.jpg', mediaType: 'image/jpeg' },
    ],
  }));

  assert.equal(result.outcome, 'evidence');
  assert.match(result.reply, /2 photos/);
  const stored = repo.listEvidence(project.id)[0]!;
  assert.equal(stored.attachments.length, 2);
  assert.equal(stored.source, 'photo');
  assert.match(stored.content, /\[photo attached\]/);
});

test('a voice note is stored and the reply says it is not transcribed', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });

  const result = handleInbound(message({
    text: '', attachments: [{ path: '/media/v.ogg', mediaType: 'audio/ogg' }],
  }));

  assert.equal(result.outcome, 'evidence');
  assert.match(result.reply, /transcription/i);
  const stored = repo.listEvidence(project.id)[0]!;
  assert.equal(stored.source, 'voice_note');
  assert.match(stored.content, /not yet transcribed/);
});

// ----------------------------------------------------------------- commands

test('HELP is answered without storing evidence', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });

  const result = handleInbound(message({ text: 'help' }));
  assert.equal(result.outcome, 'command');
  assert.match(result.reply, /STATUS/);
  assert.equal(repo.listEvidence(project.id).length, 0);
});

test('STATUS reports money at risk', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });
  // An application the payer ignored, past its final date.
  repo.insertApplication({
    projectId: project.id, ref: 'App 01', valuationDate: '2026-06-01',
    submittedAt: '2026-06-01', grossValuationPence: 5_000_000,
    previouslyCertifiedPence: 0, retentionPence: 250_000,
    netAppliedPence: 4_750_000, variationIds: [], status: 'submitted',
    paidPence: 0, paidAt: null,
  });

  const result = handleInbound(message({ text: 'STATUS' }));
  assert.equal(result.outcome, 'command');
  assert.match(result.reply, /Test Site/);
  assert.match(result.reply, /£47,500/);
  assert.equal(repo.listEvidence(project.id).length, 0);
});

test('a message that merely contains the word status is still evidence', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });
  const result = handleInbound(message({
    text: 'whats the status on that drainage variation they instructed',
  }));
  assert.equal(result.outcome, 'evidence');
  assert.equal(repo.listEvidence(project.id).length, 1);
});

test('an empty message is ignored silently', () => {
  const project = seedProject();
  repo.insertContact({
    projectId: project.id, phone: '+447700900123', name: 'Jim',
    role: '', canInstruct: 0, party: 'subcontractor',
  });
  const result = handleInbound(message({ text: '', attachments: [] }));
  assert.equal(result.outcome, 'rejected');
  assert.equal(result.reply, '');
  assert.equal(repo.listEvidence(project.id).length, 0);
});
