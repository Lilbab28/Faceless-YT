import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessTimeBar, claimedValue, netValue, amountAtRisk, quotationDeadline, verbalConfirmationDeadline } from '../src/domain/variation.js';
import { CONTRACT_FORM_DEFAULTS } from '../src/domain/contractForms.js';
import type { Variation } from '../src/domain/types.js';

const jct = CONTRACT_FORM_DEFAULTS.JCT_SBCSub;
const nec = CONTRACT_FORM_DEFAULTS.NEC4_Sub;

function variation(overrides: Partial<Variation> = {}): Variation {
  return {
    id: 'var_1', projectId: 'prj_1', ref: 'VO-001', title: 'Extra drainage',
    description: '', status: 'detected',
    instructedAt: '2026-06-01', awareOfAt: '2026-05-20',
    wasVerbal: 0, instructedBy: 'Site manager', authorityConfirmed: 1,
    notifiedAt: null, quotedAt: null,
    lines: [], netValuePence: 0, ohpPercent: 0, claimedValuePence: 1_000_000,
    agreedValuePence: null, delayDays: 0, scopeConfidence: 0.9,
    agentRationale: '', createdAt: '', ...overrides,
  };
}

test('valuation arithmetic: net and claimed with OHP', () => {
  const lines = [
    { description: 'Excavation', quantity: 40, unit: 'm3', ratePence: 4_500, basis: 'contract_rates' as const },
    { description: 'Pipe', quantity: 25, unit: 'm', ratePence: 12_000, basis: 'pro_rata' as const },
  ];
  assert.equal(netValue(lines), 180_000 + 300_000);
  assert.equal(claimedValue(lines, 15), 480_000 + 72_000);
});

test('JCT time bar runs from the instruction date', () => {
  const bar = assessTimeBar(variation(), jct, '2026-06-05');
  assert.equal(bar.deadline, '2026-06-15'); // 1 Jun + 14 calendar days
  assert.equal(bar.daysRemaining, 10);
  assert.equal(bar.isConditionPrecedent, false);
});

test('NEC4 time bar runs from AWARENESS, not the instruction', () => {
  const bar = assessTimeBar(variation(), nec, '2026-06-05');
  // Aware 20 May + 8 weeks = 15 July, NOT 1 June + 8 weeks
  assert.equal(bar.deadline, '2026-07-15');
  assert.equal(bar.isConditionPrecedent, true);
});

test('a blown condition-precedent deadline is flagged as missed with the right consequence', () => {
  const bar = assessTimeBar(variation(), nec, '2026-07-20');
  assert.equal(bar.severity, 'missed');
  assert.ok(bar.daysRemaining < 0);
  assert.match(bar.consequence, /TIME BARRED/);
});

test('condition-precedent deadlines go critical earlier than ordinary ones', () => {
  // 4 days out
  const necBar = assessTimeBar(variation(), nec, '2026-07-11');
  assert.equal(necBar.daysRemaining, 4);
  assert.equal(necBar.severity, 'urgent');
  // 2 days out is critical under both
  assert.equal(assessTimeBar(variation(), nec, '2026-07-13').severity, 'critical');
});

test('serving the notice satisfies the time bar', () => {
  const bar = assessTimeBar(variation({ notifiedAt: '2026-06-10' }), jct, '2026-06-20');
  assert.equal(bar.satisfied, true);
  assert.equal(bar.servedLate, false);
  assert.equal(bar.severity, 'ok');
});

test('a notice served after the deadline is flagged as served late', () => {
  const bar = assessTimeBar(variation({ notifiedAt: '2026-06-20' }), jct, '2026-06-25');
  assert.equal(bar.satisfied, true);
  assert.equal(bar.servedLate, true);
  assert.equal(bar.severity, 'urgent');
});

test('deemed service pulls the deadline forward', () => {
  const withPost = { ...jct, deemedServiceDays: 2 };
  const bar = assessTimeBar(variation(), withPost, '2026-06-05');
  assert.equal(bar.deadline, '2026-06-13');
});

test('with no instruction date the clock falls back to awareness', () => {
  const bar = assessTimeBar(variation({ instructedAt: null }), jct, '2026-06-01');
  assert.equal(bar.deadline, '2026-06-03'); // 20 May + 14 days
});

test('verbal confirmation deadline only applies to verbal instructions', () => {
  assert.equal(verbalConfirmationDeadline(variation(), jct), null);
  assert.equal(verbalConfirmationDeadline(variation({ wasVerbal: 1 }), jct), '2026-06-08');
});

test('quotation deadline only exists once notified', () => {
  assert.equal(quotationDeadline(variation(), jct), null);
  assert.equal(quotationDeadline(variation({ notifiedAt: '2026-06-10' }), jct), '2026-07-01');
});

test('amount at risk drops to the disputed balance once part-agreed', () => {
  assert.equal(amountAtRisk(variation()), 1_000_000);
  assert.equal(amountAtRisk(variation({ agreedValuePence: 400_000 })), 600_000);
  assert.equal(amountAtRisk(variation({ agreedValuePence: 1_200_000 })), 0);
});
