/**
 * Demo data for sales calls.
 *
 * The story it tells, in the order a subcontractor will see it:
 *   1. £48k of variations that were never notified, one of them 4 days from a
 *      hard NEC4 time bar.
 *   2. A verbal instruction from 5 days ago that has never been confirmed.
 *   3. An application where the contractor served NOTHING — so £86k is payable
 *      in full regardless of what the work was worth.
 *   4. An application where they served a pay less notice with no build-up.
 *
 * Every date is computed relative to today so the demo never goes stale.
 */

import 'dotenv/config';
import { addCalendarDays, today } from '../src/domain/calendar.js';
import { CONTRACT_FORM_DEFAULTS } from '../src/domain/contractForms.js';
import { poundsToPence } from '../src/domain/money.js';
import { claimedValue, netValue } from '../src/domain/variation.js';
import { getDb } from '../src/db/index.js';
import * as repo from '../src/db/repo.js';
import type { VariationLine } from '../src/domain/types.js';

const d = (offset: number) => addCalendarDays(today(), offset);

function priced(lines: VariationLine[], ohp: number) {
  return { lines, netValuePence: netValue(lines), ohpPercent: ohp, claimedValuePence: claimedValue(lines, ohp) };
}

const db = getDb();
db.exec('DELETE FROM documents; DELETE FROM payer_notices; DELETE FROM applications; DELETE FROM evidence; DELETE FROM variations; DELETE FROM projects;');

// --------------------------------------------------------------- project

const project = repo.insertProject({
  name: 'Brookfield Gardens — Phase 2',
  siteAddress: 'Brookfield Road, Manchester M14',
  mainContractor: 'Hartley Construction Ltd',
  subcontractorName: 'J. Mahoney Groundworks Ltd',
  contractSumPence: poundsToPence(842_000),
  startDate: d(-180),
  // NEC4 chosen deliberately: the 8-week condition-precedent time bar is the
  // scariest thing on the demo and the fastest way to make the value land.
  contract: {
    ...CONTRACT_FORM_DEFAULTS.NEC4_Sub,
    applicationDayOfMonth: 25,
    retentionPercent: 5,
  },
  contractNotes: [
    'Agreed rates: excavation £45.00/m3, disposal to tip £38.00/m3, Type 1 fill £52.00/m3,',
    '150mm dia drainage £120.00/m, concrete C30 £165.00/m3, kerb laying £42.00/m.',
    'Dayworks: labourer £28.50/hr, operative £34.00/hr, ganger £41.00/hr.',
    'Plant: 8t excavator £340/day, dumper £180/day.',
    'Overhead and profit on variations: 15%.',
    'Working hours 07:30-17:30 Mon-Fri. Weekend working requires 48hrs notice and is chargeable.',
    'AMENDED CLAUSE: notification period under 61.3 reduced from 8 weeks to 4 weeks. NOTE: this is',
    'onerous and the QS should double-check it against the executed subcontract.',
  ].join('\n'),
});

// ------------------------------------------------------------ variations

// 1. NEC4 time bar about to blow. The headline of the whole demo.
const v1 = repo.insertVariation({
  projectId: project.id, ref: 'VO-001',
  title: 'Additional dig and disposal — obstruction to Plot 14-19 foundations',
  description:
    'Mass concrete obstruction encountered at 1.2m depth across the Plot 14-19 foundation run, not shown on the site investigation report or the setting-out drawings. Required breaking out, additional excavation and disposal to tip as contaminated arisings.',
  status: 'detected',
  instructedAt: d(-48), awareOfAt: d(-52),
  wasVerbal: 0, instructedBy: 'D. Fletcher (Site Agent)', authorityConfirmed: 1,
  notifiedAt: null, quotedAt: null,
  ...priced([
    { description: 'Breaking out mass concrete obstruction', quantity: 62, unit: 'm3', ratePence: poundsToPence(88), basis: 'fair_rates' },
    { description: 'Additional excavation', quantity: 62, unit: 'm3', ratePence: poundsToPence(45), basis: 'contract_rates' },
    { description: 'Disposal to tip — contaminated arisings', quantity: 62, unit: 'm3', ratePence: poundsToPence(64), basis: 'pro_rata' },
    { description: 'Type 1 fill to replace', quantity: 62, unit: 'm3', ratePence: poundsToPence(52), basis: 'contract_rates' },
    { description: '8t excavator standing time whilst awaiting instruction', quantity: 3, unit: 'day', ratePence: poundsToPence(340), basis: 'daywork' },
  ], 15),
  agreedValuePence: null, delayDays: 6, scopeConfidence: 0.94,
  agentRationale:
    'Clear compensation event. The obstruction was not shown on the SI report and the contract places unforeseen ground conditions with the Contractor. The 3 days of excavator standing time whilst awaiting the instruction is recoverable but will be challenged — make sure the day sheets are signed.',
});

// 2. Verbal instruction, never confirmed. The cheap, fast save.
const v2 = repo.insertVariation({
  projectId: project.id, ref: 'VO-002',
  title: 'Relocate surface water drainage run — Plot 22 to 27',
  description:
    'Site agent verbally instructed the drainage run to be moved 4.5m south to clear a revised substation position. Work carried out the same week. No written instruction has ever been issued.',
  status: 'detected',
  instructedAt: d(-5), awareOfAt: d(-5),
  wasVerbal: 1, instructedBy: 'D. Fletcher (Site Agent)', authorityConfirmed: 1,
  notifiedAt: null, quotedAt: null,
  ...priced([
    { description: 'Break out and remove drainage already laid', quantity: 38, unit: 'm', ratePence: poundsToPence(46), basis: 'fair_rates' },
    { description: 'Re-lay 150mm dia drainage on new line', quantity: 44, unit: 'm', ratePence: poundsToPence(120), basis: 'contract_rates' },
    { description: 'Additional excavation and bedding', quantity: 18, unit: 'm3', ratePence: poundsToPence(45), basis: 'contract_rates' },
    { description: 'Re-survey and setting out', quantity: 1, unit: 'item', ratePence: poundsToPence(680), basis: 'fair_rates' },
  ], 15),
  agreedValuePence: null, delayDays: 2, scopeConfidence: 0.88,
  agentRationale:
    'Instructed verbally by the Site Agent, who has authority. The work is plainly outside the original scope — the drawings show the original line. The exposure here is not entitlement, it is proof: with no written record, the Contractor can deny the conversation. Confirm it in writing now.',
});

// 3. Already notified and quoted — shows the "good" state on the dashboard.
repo.insertVariation({
  projectId: project.id, ref: 'VO-003',
  title: 'Out-of-hours concrete pour — Plot 8 raft',
  description:
    'Contractor requested the Plot 8 raft pour be brought forward to a Saturday to suit the following trade. Weekend working attracts premium rates under the subcontract.',
  status: 'quoted',
  instructedAt: d(-30), awareOfAt: d(-32),
  wasVerbal: 0, instructedBy: 'S. Kaur (Project Manager)', authorityConfirmed: 1,
  notifiedAt: d(-28), quotedAt: d(-21),
  ...priced([
    { description: 'Weekend premium — 6 operatives', quantity: 66, unit: 'hr', ratePence: poundsToPence(17), basis: 'daywork' },
    { description: 'Ganger weekend premium', quantity: 11, unit: 'hr', ratePence: poundsToPence(20.5), basis: 'daywork' },
    { description: 'Concrete pump — weekend call-out', quantity: 1, unit: 'item', ratePence: poundsToPence(1_150), basis: 'fair_rates' },
  ], 15),
  // Claimed works out at £2,872.13; the £532.13 gap is exactly the pump
  // call-out plus its OHP, which keeps the rationale below arithmetically true.
  agreedValuePence: poundsToPence(2_340), delayDays: 0, scopeConfidence: 0.97,
  agentRationale:
    'Notified and quoted in time. Contractor has agreed £2,340 against £2,872 claimed — the £532 balance is the weekend pump call-out, which they say was included in the rates. Worth one phone call, not a fight.',
});

// -------------------------------------------------------------- evidence

const evidence = [
  { source: 'whatsapp' as const, author: 'D. Fletcher (Hartley)', occurredAt: d(-52), variationId: v1.id,
    content: 'Mate we\'ve hit something solid on the 14-19 run. Looks like an old foundation, big slab of concrete about 4ft down. Can you get the breaker on it and price it up after? Need to keep moving.' },
  { source: 'photo' as const, author: 'Site foreman', occurredAt: d(-52), variationId: v1.id,
    content: 'Photo: excavation at Plot 16 showing mass concrete obstruction at approx 1.2m depth, tape measure in shot showing 1.2m. Excavator bucket adjacent for scale.' },
  { source: 'day_sheet' as const, author: 'Site foreman', occurredAt: d(-49), variationId: v1.id,
    content: 'Day sheet 3 Nov: 8t excavator + operator standing 07:30-17:30 awaiting instruction on obstruction. Signed by D. Fletcher.' },
  { source: 'voice_note' as const, author: 'J. Mahoney', occurredAt: d(-5), variationId: v2.id,
    content: 'Transcript: "Just had Dave on site, he wants the whole surface water run on 22 to 27 moved four and a half metres south because the electrical lot have moved the substation. We\'ve already laid about 38 metres of it so that\'s all coming back up. He said just crack on and sort the paperwork later. I said fine but I want it in writing, he said he\'ll do it Monday. That was Monday."' },
  { source: 'photo' as const, author: 'J. Mahoney', occurredAt: d(-4), variationId: v2.id,
    content: 'Photo: drainage run at Plots 22-27 broken out and stacked, new line marked in spray paint 4.5m south of original.' },
];
for (const e of evidence) {
  repo.insertEvidence({ ...e, attachmentPath: null, triaged: 1, projectId: project.id });
}

// Untriaged — this is what the agent chews on when you hit "Review site records"
// during a demo. Deliberately mixed: two real variations, one red herring that a
// good QS would reject, and one that is genuinely marginal.
const untriaged = [
  { source: 'whatsapp' as const, author: 'S. Kaur (Hartley)', occurredAt: d(-9),
    content: 'Revised drawing C-104 rev D issued this morning — kerb line on the eastern access road has moved 2m to allow for the wider turning head. Please work to rev D from now on.' },
  { source: 'voice_note' as const, author: 'J. Mahoney', occurredAt: d(-8),
    content: 'Transcript: "Got the new drawing for the access road kerbs. They\'ve shifted the whole eastern line two metres which means the sub-base we put down last week is in the wrong place. That\'s about 40 metres of kerb to lift and re-lay plus the sub-base underneath it. Not our fault, that\'s their design change."' },
  { source: 'email' as const, author: 'S. Kaur (Hartley)', occurredAt: d(-3),
    content: 'Subject: Site access week commencing Monday\n\nAll, the tower crane is being dismantled Mon-Wed next week. The northern compound will be closed and there will be no vehicle access past the site office. Please plan accordingly.' },
  { source: 'voice_note' as const, author: 'J. Mahoney', occurredAt: d(-2),
    content: 'Transcript: "That crane job has completely knocked us. We can\'t get the dumpers through to the north side at all Monday to Wednesday so the lads are double handling everything by barrow. Three days of that with four blokes. And I only found out Friday afternoon."' },
  { source: 'note' as const, author: 'Site foreman', occurredAt: d(-6),
    content: 'Had to re-do the bedding on manhole MH14, our lad had it at the wrong level. Half a day, two operatives. Our error.' },
];
for (const e of untriaged) {
  repo.insertEvidence({ ...e, attachmentPath: null, triaged: 0, variationId: null, projectId: project.id });
}

// ----------------------------------------------------------- applications

/**
 * App 06 — the smash and grab.
 * Submitted 40 days ago. Contractor served nothing at all. Final date has passed.
 * £86,400 is payable in full whatever anyone thinks the work was worth.
 */
const app6Gross = poundsToPence(512_000);
const app6Prev = poundsToPence(400_000);
const app6Ret = Math.round(app6Gross * 0.05);
repo.insertApplication({
  projectId: project.id, ref: 'App 06',
  valuationDate: d(-40), submittedAt: d(-40),
  grossValuationPence: app6Gross,
  previouslyCertifiedPence: app6Prev,
  retentionPence: app6Ret,
  netAppliedPence: app6Gross - app6Prev - app6Ret,
  variationIds: [], status: 'submitted', paidPence: 0, paidAt: null,
});

/**
 * App 07 — a pay less notice with no build-up.
 * The contractor knocked £31k off for "delay and defects" with no calculation.
 * Whether that notice is valid is the whole argument.
 */
const app7Gross = poundsToPence(598_000);
const app7Prev = poundsToPence(512_000);
const app7Ret = Math.round(app7Gross * 0.05);
const app7 = repo.insertApplication({
  projectId: project.id, ref: 'App 07',
  valuationDate: d(-12), submittedAt: d(-12),
  grossValuationPence: app7Gross,
  previouslyCertifiedPence: app7Prev,
  retentionPence: app7Ret,
  netAppliedPence: app7Gross - app7Prev - app7Ret,
  variationIds: [v1.id, v2.id], status: 'submitted', paidPence: 0, paidAt: null,
});

repo.insertNotice({
  applicationId: app7.id,
  kind: 'pay_less_notice',
  receivedAt: d(-2),
  statedSumPence: poundsToPence(25_000),
  body: [
    'PAY LESS NOTICE',
    '',
    `Application: App 07`,
    `Sum considered due: £25,000.00`,
    '',
    'We intend to pay less than the notified sum. Deductions have been made in',
    'respect of delay to the works and defective workmanship identified on site.',
    '',
    'Hartley Construction Ltd',
  ].join('\n'),
  // Flagged invalid: it states a sum but no basis of calculation. This is
  // pre-set so the demo works without an API key.
  isValid: 0,
  validityRationale:
    'States a sum but gives no basis of calculation. "Delay" and "defective workmanship" are conclusions, not a calculation — there is no breakdown between the two heads, no quantification of either, and nothing showing how £25,000 was arrived at from the £56,100 applied for. Arguably invalid under s111(4).',
});

// A draft for the coming cycle, not yet submitted.
const app8Gross = poundsToPence(661_000);
const app8Prev = poundsToPence(598_000);
const app8Ret = Math.round(app8Gross * 0.05);
repo.insertApplication({
  projectId: project.id, ref: 'App 08',
  valuationDate: d(4), submittedAt: null,
  grossValuationPence: app8Gross,
  previouslyCertifiedPence: app8Prev,
  retentionPence: app8Ret,
  netAppliedPence: app8Gross - app8Prev - app8Ret,
  variationIds: [], status: 'draft', paidPence: 0, paidAt: null,
});

console.log(`\n  Seeded: ${project.name}`);
console.log(`  Project id: ${project.id}`);
console.log(`  3 variations, ${evidence.length} linked records, ${untriaged.length} awaiting triage`);
console.log(`  3 applications (one smash-and-grab, one disputed pay less, one draft)\n`);
