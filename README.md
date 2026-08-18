# SiteCase

**An AI variation-and-payment agent for construction subcontractors.**

Subcontractors lose money in two places, and neither is about the quality of
their work:

1. **Variations they never formally notified.** Someone says "while you're
   there, can you also..." on a Tuesday. The work gets done. Nobody papers it.
   Under NEC4 the subcontractor had 8 weeks from *becoming aware* to notify a
   compensation event — and once that passes, entitlement to the money is gone
   as a matter of contract, not negotiation.

2. **Payment applications that get quietly under-certified.** UK payment is
   driven by *notices*, not by what the work was worth. If the payer fails to
   serve a payment notice and a valid pay less notice, it must pay the sum
   applied for **in full**, whatever it thinks the work was worth. Main
   contractors miss those deadlines constantly. Subcontractors almost never
   notice, because nobody is watching a calendar for them.

SiteCase watches both.

---

## What it does

**Reads what comes off site.** Forwarded WhatsApp messages, transcribed voice
notes, photos, day sheets, drawing revisions. It works out what is a variation,
what is just ordinary contract work, when the subcontractor first became *aware*
of the change, and whether the instruction was verbal.

**Runs the clock.** Every variation and every application generates deadlines
computed from the contract's own periods, in working days where the contract
says working days, with England & Wales bank holidays baked in. Ranked by money
at risk, worst first.

**Drafts the paperwork.** Confirmations of verbal instruction, variation and
compensation event notices, priced quotations with a defensible build-up,
payment applications, demands for the notified sum, and s112 notices of
intention to suspend.

**Reads what the payer sends back.** Paste in whatever arrived — email, letter,
certificate. It classifies it, checks whether it landed in time, and assesses
whether it actually states a *basis of calculation* as s111(4) requires. Where
it doesn't, the full applied sum stays payable.

---

## Quick start

```bash
npm install
cp .env.example .env        # add your ANTHROPIC_API_KEY
npm run seed                # loads a realistic demo project
npm run dev                 # http://localhost:3000
```

The demo project is built to tell a story in about sixty seconds:

| | |
|---|---|
| **VO-001** | £18.9k of extra dig, 4 days from a hard NEC4 time bar |
| **VO-002** | A verbal instruction from 5 days ago, never confirmed in writing |
| **App 06** | £86,400 where the contractor served **nothing** — payable in full |
| **App 07** | A pay less notice knocking off £31k with no calculation shown |
| 5 records | Awaiting triage, including one red herring a good QS would reject |

Every date is computed relative to today, so the demo never goes stale.

Without an API key the deadline engine, the payment position, and every payment
document still work — only triage, pricing, and narrative drafting need the model.

---

## How it's put together

The split that matters: **the model never touches the money or the dates.**

```
src/domain/      Pure, deterministic, no I/O. Tested hard.
  calendar.ts      Working days, bank holidays, notice-period arithmetic
  contractForms.ts JCT / NEC4 / FIDIC default periods + UK statutory floors
  variation.ts     Valuation arithmetic and time-bar assessment
  payment.ts       The statutory payment cycle and the notified sum
  deadlines.ts     The sweep that ranks everything by money at risk

src/agent/       Claude Opus 5, structured outputs only
  triage.ts        Site records -> candidate variations
  valuation.ts     Produces priced LINES; totals are computed in domain/
  noticeAnalysis.ts Classifies and assesses an incoming payer notice
  drafting.ts      Narrative paragraphs only — never dates, sums, or clauses

src/documents/   Templates own structure, dates, sums and clause references
src/api/         Express + SQLite
src/jobs/sweep.ts Daily cron -> one SMS per project, leading with the money
public/          Vanilla JS front end, no build step
```

A drafted letter that misstates the final date for payment is worse than no
letter at all — it hands the other side a free point. So every date, sum and
statutory reference is computed in `src/domain` and injected into the template.
The model writes the description of what happened on site, which is the part a
QS would actually spend time on.

### Deliberate conservatism on notice validity

Telling a subcontractor a pay less notice is invalid when it is actually fine
sends them into an adjudication they lose, with costs. Telling them it's valid
when it's arguable costs them a negotiation. Those errors are not symmetric.

So when the model's confidence that a notice is invalid falls below 75%, the
notice is recorded as **valid**, flagged as *arguable*, and the UI says plainly
that it is worth twenty minutes of a solicitor's time before pushing it. See
`VALIDITY_CONFIDENCE_FLOOR` in `src/agent/noticeAnalysis.ts`.

### Nothing is served automatically

Every notice and letter is generated as a draft the subcontractor reads and
sends themselves. Auto-serving contractual notices on a main contractor without
a human read would be a product-ending mistake, and the audit trail of *what was
sent, when* is worth more in a dispute than the letters.

---

## Tests

```bash
npm test          # 48 tests
npm run typecheck
npm run sweep     # prints the SMS each project would receive this morning
```

The payment tests are the ones to read first — they encode the s110A/s110B/s111
notice chain case by case, including the one-day-late notice, the invalid
notice, and the pay less notice that arrives after its deadline.

---

## Jurisdiction

UK-first: the Housing Grants, Construction and Regeneration Act 1996 as amended
by the LDEDC Act 2009. `ContractProfile` and the `Jurisdiction` type are the
extension points — the Australian Security of Payment regimes work the same way
(payment claim, payment schedule within 10 business days, adjudication) and
mainly need different default periods and notice names.

Bank holidays are hardcoded through 2028 in `src/domain/calendar.ts` and need
extending yearly. They are deliberately not fetched at runtime: a failed HTTP
call must never silently shift a deadline.

---

## Not legal advice

This is a tool for tracking contractual deadlines and drafting correspondence.
It is not a substitute for a construction solicitor, and the standard-form
periods in `contractForms.ts` are defaults, not a reading of any executed
subcontract — main contractors amend them constantly, usually in their own
favour. Check every period against the contract you actually signed.

---

## Where this goes next

Roughly in the order that a paying customer would ask for them:

- **WhatsApp intake.** The single highest-leverage thing here. A subbie will
  never open an app to file evidence, but they will forward a message to a
  number. Twilio WhatsApp Business API in, evidence rows out.
- **Voice note transcription** on the same path, so a two-minute ramble walking
  back to the van becomes a variation record.
- **Photo understanding** — the schema already carries attachments, and the
  Messages API takes images directly.
- **Outbound email** with delivery receipts, so service is provable.
- **PDF output** rather than print-to-PDF from the browser.
- **Multi-user**: contracts manager sees every project, each site lead sees theirs.
