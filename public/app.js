/* SiteCase front end. No build step, no framework — it has to still work when
   someone opens it on a five-year-old Android in a site cabin. */

const state = { projectId: null, data: null, tab: 'deadlines', busy: false };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = (pence) =>
  (pence / 100).toLocaleString('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

const moneyExact = (pence) =>
  (pence / 100).toLocaleString('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2 });

const shortDate = (iso) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

async function api(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`);
  return json;
}

let toastTimer;
function toast(message, ms = 5000) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = message;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), ms);
}

// --------------------------------------------------------------- rendering

function renderTiles(s) {
  const tiles = [
    {
      label: 'Money at risk',
      value: money(s.totalAtRiskPence),
      note: `${s.criticalCount} critical, ${s.missedCount} already missed`,
      cls: s.criticalCount || s.missedCount ? 'alert' : '',
    },
    {
      label: 'Payable in full',
      value: money(s.smashAndGrabPence),
      note: s.smashAndGrabPence > 0
        ? 'No valid payment or pay less notice was served. This is owed whatever the work was worth.'
        : 'No applications currently qualify.',
      cls: s.smashAndGrabPence > 0 ? 'win' : '',
    },
    {
      label: 'Unnotified variations',
      value: money(s.unnotifiedVariationPence),
      note: 'Work done, notice not yet served',
      cls: s.unnotifiedVariationPence > 0 ? 'alert' : '',
    },
    {
      label: 'Overdue',
      value: money(s.overduePence),
      note: 'Past the final date for payment',
      cls: s.overduePence > 0 ? 'alert' : '',
    },
  ];

  $('tiles').innerHTML = tiles.map((t) => `
    <div class="tile ${t.cls}">
      <div class="label">${esc(t.label)}</div>
      <div class="value">${esc(t.value)}</div>
      <div class="note">${esc(t.note)}</div>
    </div>`).join('');
}

function renderDeadlines(d) {
  const list = d.deadlines.filter((x) => x.severity !== 'ok');
  const quiet = d.deadlines.filter((x) => x.severity === 'ok');

  if (!d.deadlines.length) {
    return `<div class="empty">Nothing outstanding. Everything is notified and on time.</div>`;
  }

  const row = (x) => {
    const overdue = x.daysRemaining < 0;
    return `
    <div class="deadline ${esc(x.severity)}">
      <div class="countdown">
        <div class="num">${overdue ? '+' + Math.abs(x.daysRemaining) : x.daysRemaining}</div>
        <div class="unit">${overdue ? 'days late' : 'days left'}</div>
      </div>
      <div>
        <div class="title">${esc(x.title)}</div>
        <div class="consequence">${esc(x.consequence)}</div>
        <div class="action">→ ${esc(x.action)}</div>
        <div class="authority">${esc(x.authority)} · due ${shortDate(x.dueDate)}</div>
        ${deadlineButtons(x)}
      </div>
      <div class="money">
        <div class="amt">${money(x.amountAtRiskPence)}</div>
        <div class="cap">at risk</div>
      </div>
    </div>`;
  };

  return [
    list.map(row).join(''),
    quiet.length
      ? `<h2>Further ahead — nothing to do today</h2>${quiet.map(row).join('')}`
      : '',
  ].join('');
}

/** The one-click action attached to each deadline. This is the whole product. */
function deadlineButtons(x) {
  const map = {
    verbal_confirmation: ['cvi', 'Draft the confirmation letter', 'variationId'],
    variation_notice: ['variation_notice', 'Draft the notice', 'variationId'],
    quotation: ['quotation', 'Draft the quotation', 'variationId'],
    application_submission: ['payment_application', 'Draft the application', 'applicationId'],
    serve_default_notice: ['notified_sum_demand', 'Draft the demand', 'applicationId'],
    payment_due: ['chaser', 'Draft a chaser', 'applicationId'],
    suspension_notice: ['suspension_notice', 'Draft the suspension notice', 'applicationId'],
  };
  const entry = map[x.kind];
  if (!entry) return '';
  const [kind, label, param] = entry;
  return `<div class="actions">
    <button class="primary" onclick="makeDocument('${kind}','${param}','${x.subjectId}')">${esc(label)}</button>
  </div>`;
}

function renderVariations(d) {
  if (!d.variations.length) return `<div class="empty">No variations yet.</div>`;

  return d.variations.map((v) => {
    const notified = v.notifiedAt
      ? `<span class="badge ok">Notified ${shortDate(v.notifiedAt)}</span>`
      : `<span class="badge critical">Not notified</span>`;
    const verbal = v.wasVerbal ? `<span class="badge urgent">Verbal instruction</span>` : '';
    const confidence = `<span class="badge">${Math.round(v.scopeConfidence * 100)}% confident</span>`;
    const priced = v.lines.length > 1
      ? ''
      : `<span class="badge accent">Estimate only</span>`;

    return `
    <div class="card">
      <div class="head">
        <div>
          <div class="ref">${esc(v.ref)}</div>
          <h3>${esc(v.title)}</h3>
        </div>
        <div style="text-align:right">
          <div style="font-size:18px;font-weight:650">${moneyExact(v.claimedValuePence)}</div>
          ${v.agreedValuePence !== null
            ? `<div class="meta">agreed ${moneyExact(v.agreedValuePence)}</div>` : ''}
        </div>
      </div>
      <div class="meta">${notified} ${verbal} ${confidence} ${priced}
        ${v.delayDays > 0 ? `<span class="badge">${v.delayDays} days delay</span>` : ''}</div>
      <div class="meta" style="margin-top:8px">${esc(v.description)}</div>
      ${v.agentRationale ? `<div class="rationale"><strong>Agent's read:</strong> ${esc(v.agentRationale)}</div>` : ''}
      <div class="actions">
        <button onclick="priceVariation('${v.id}')">Price it properly</button>
        ${v.wasVerbal && !v.notifiedAt
          ? `<button class="primary" onclick="makeDocument('cvi','variationId','${v.id}')">Confirm in writing</button>` : ''}
        ${!v.notifiedAt
          ? `<button class="primary" onclick="makeDocument('variation_notice','variationId','${v.id}')">Draft notice</button>` : ''}
        ${v.notifiedAt && !v.quotedAt
          ? `<button onclick="makeDocument('quotation','variationId','${v.id}')">Draft quotation</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

function renderPayments(d) {
  if (!d.applications.length) return `<div class="empty">No applications yet.</div>`;

  return d.applications.map((a) => {
    const p = a.position;
    return `
    <div class="card">
      <div class="head">
        <div>
          <div class="ref">${esc(a.ref)}</div>
          <h3>Valued to ${shortDate(a.valuationDate)}</h3>
        </div>
        <div style="text-align:right">
          <div style="font-size:18px;font-weight:650">${moneyExact(a.netAppliedPence)}</div>
          <div class="meta">applied for</div>
        </div>
      </div>

      <div class="meta" style="margin-top:6px">
        <span class="badge ${a.status === 'paid' ? 'ok' : ''}">${esc(a.status.replace(/_/g, ' '))}</span>
        ${p.smashAndGrabAvailable ? `<span class="badge win">Payable in full</span>` : ''}
        ${p.suspensionRightAccrued ? `<span class="badge urgent">Can suspend</span>` : ''}
      </div>

      <div class="rationale">
        <strong>Notified sum: ${moneyExact(p.notifiedSumPence)}</strong><br>
        ${esc(p.notifiedSumBasis)}
      </div>

      <div class="meta" style="margin-top:10px;font-family:var(--mono);font-size:11.5px;line-height:1.9">
        Due date ${shortDate(p.dueDate)} &nbsp;·&nbsp;
        their payment notice by ${shortDate(p.paymentNoticeDeadline)} &nbsp;·&nbsp;
        their pay less notice by ${shortDate(p.payLessNoticeDeadline)} &nbsp;·&nbsp;
        <strong>final date ${shortDate(p.finalDateForPayment)}</strong>
      </div>

      ${p.shortfallPence > 0 ? `<div class="meta" style="margin-top:8px">
        Outstanding <strong>${moneyExact(p.shortfallPence)}</strong>
        ${p.statutoryInterestPence > 0
          ? ` · interest to date ${moneyExact(p.statutoryInterestPence)} + ${moneyExact(p.fixedCompensationPence)} compensation` : ''}
      </div>` : ''}

      <div class="actions">
        ${!a.submittedAt ? `<button class="primary" onclick="makeDocument('payment_application','applicationId','${a.id}')">Draft application</button>` : ''}
        <button onclick="logNoticeDialog('${a.id}','${esc(a.ref)}')">Log what they sent</button>
        ${p.shortfallPence > 0 && p.smashAndGrabAvailable
          ? `<button class="primary" onclick="makeDocument('notified_sum_demand','applicationId','${a.id}')">Demand the notified sum</button>` : ''}
        ${p.suspensionRightAccrued
          ? `<button onclick="makeDocument('suspension_notice','applicationId','${a.id}')">Notice to suspend</button>` : ''}
      </div>
    </div>`;
  }).join('');
}

async function renderEvidence() {
  const items = await api(`/api/projects/${state.projectId}/evidence`);
  const untriaged = items.filter((e) => !e.triaged);

  const card = (e) => `
    <div class="card">
      <div class="meta">
        <span class="badge">${esc(e.source.replace(/_/g, ' '))}</span>
        ${e.author ? esc(e.author) + ' · ' : ''}${shortDate(e.occurredAt)}
        ${e.triaged ? '' : ' <span class="badge accent">not reviewed</span>'}
      </div>
      <div style="margin-top:8px;font-size:14px;line-height:1.6">${esc(e.content)}</div>
    </div>`;

  return `
    <div class="card" style="border-color:var(--accent)">
      <div class="head"><h3 style="margin:0">${untriaged.length} record${untriaged.length === 1 ? '' : 's'} not yet reviewed</h3></div>
      <div class="meta" style="margin-top:6px">
        The agent reads everything from site and works out what is a variation,
        when you became aware of it, and how long you have to notify it.
      </div>
      <div class="actions">
        <button class="primary" onclick="runTriage()" ${untriaged.length ? '' : 'disabled'}>Review site records</button>
        <button onclick="addEvidenceDialog()">Add a record</button>
      </div>
    </div>
    ${untriaged.length ? `<h2>Awaiting review</h2>${untriaged.map(card).join('')}` : ''}
    <h2>Reviewed</h2>
    ${items.filter((e) => e.triaged).map(card).join('') || '<div class="empty">Nothing yet.</div>'}`;
}

async function renderDocuments() {
  const docs = await api(`/api/projects/${state.projectId}/documents`);
  if (!docs.length) {
    return `<div class="empty">No letters drafted yet. Every draft you generate is kept here as your audit trail.</div>`;
  }
  return docs.map((doc) => `
    <div class="card">
      <div class="head">
        <div>
          <div class="ref">${esc(doc.kind.replace(/_/g, ' '))}</div>
          <h3>${esc(doc.title)}</h3>
        </div>
        <div>${doc.sentAt
          ? `<span class="badge ok">Sent</span>`
          : `<span class="badge accent">Draft</span>`}</div>
      </div>
      <div class="actions">
        <button class="primary" onclick="viewDocument('${doc.id}')">Open</button>
      </div>
    </div>`).join('');
}

async function renderTeam() {
  const contacts = await api(`/api/projects/${state.projectId}/contacts`);
  const health = await api('/api/health');

  const row = (c) => `
    <div class="card">
      <div class="head">
        <div>
          <div class="ref">${esc(c.phone)}</div>
          <h3>${esc(c.name)}</h3>
        </div>
        <button onclick="removeContact('${c.id}')">Remove</button>
      </div>
      <div class="meta">
        <span class="badge">${esc(c.party)}</span>
        ${c.role ? `<span class="badge">${esc(c.role)}</span>` : ''}
        ${c.canInstruct ? '<span class="badge accent">Can instruct</span>' : ''}
      </div>
    </div>`;

  return `
    <div class="card" style="border-color:var(--accent)">
      <h3 style="margin:0">Who can send records in</h3>
      <div class="meta" style="margin-top:6px">
        Anyone on this list can WhatsApp evidence straight to your SiteCase number
        and it lands against this project. Numbers that are not on the list are
        refused — otherwise anyone who found the number could put fabricated
        records into your claim.
      </div>
      <div class="meta" style="margin-top:8px">
        They can also text <strong>STATUS</strong> to get what they are owed, or
        <strong>HELP</strong> for the rest.
      </div>
      ${health.whatsappConfigured
        ? ''
        : `<div class="rationale" style="border-left:3px solid var(--urgent)">
             WhatsApp intake is not switched on yet — set TWILIO_ACCOUNT_SID,
             TWILIO_AUTH_TOKEN and TWILIO_WEBHOOK_URL. You can still add numbers now.
           </div>`}
      <div class="actions"><button class="primary" onclick="addContactDialog()">Add a number</button></div>
    </div>
    ${contacts.length ? contacts.map(row).join('') : '<div class="empty">No numbers yet.</div>'}`;
}

function addContactDialog() {
  $('modal-title').textContent = 'Add a number';
  $('modal-body').innerHTML = `
    <label>Mobile number (international format)</label>
    <input id="c-phone" placeholder="+447700900123">
    <label>Name</label>
    <input id="c-name" placeholder="Jim Mahoney">
    <label>Role</label>
    <input id="c-role" placeholder="foreman, site agent, contracts manager…">
    <label>Which side are they on</label>
    <select id="c-party">
      <option value="subcontractor">Ours — our own staff</option>
      <option value="contractor">Main contractor</option>
      <option value="client">Client / employer</option>
      <option value="other">Other</option>
    </select>
    <label style="display:flex;align-items:center;gap:8px;margin-top:14px">
      <input type="checkbox" id="c-instruct" style="width:auto">
      <span>They can give instructions that bind the contractor</span>
    </label>
    <div class="meta" style="margin-top:4px">
      Tick this for the main contractor's site agent or PM. It changes how their
      messages are read — a message from them can BE the instruction, rather than
      just a record that one was given.
    </div>
    <div class="actions"><button class="primary" onclick="submitContact()">Add</button></div>`;
  $('modal').showModal();
}

async function submitContact() {
  const phone = $('c-phone').value.trim();
  const name = $('c-name').value.trim();
  if (!phone || !name) return toast('Number and name are both needed.');
  try {
    await api(`/api/projects/${state.projectId}/contacts`, {
      method: 'POST',
      body: JSON.stringify({
        phone, name,
        role: $('c-role').value.trim(),
        party: $('c-party').value,
        canInstruct: $('c-instruct').checked,
      }),
    });
    $('modal').close();
    toast('Added. They can start sending records straight away.');
    await showTab('team');
  } catch (err) {
    toast(esc(err.message), 7000);
  }
}

async function removeContact(id) {
  await api(`/api/contacts/${id}`, { method: 'DELETE' });
  toast('Removed. That number can no longer send records in.');
  await showTab('team');
}

// ----------------------------------------------------------------- actions

async function makeDocument(kind, param, subjectId) {
  if (state.busy) return;
  state.busy = true;
  toast('<span class="spinner"></span> Drafting…', 60000);
  try {
    const doc = await api('/api/documents', {
      method: 'POST',
      body: JSON.stringify({ kind, [param]: subjectId }),
    });
    document.querySelector('.toast')?.remove();
    await viewDocument(doc.id);
  } catch (err) {
    toast(`Could not draft that: ${esc(err.message)}`, 9000);
  } finally {
    state.busy = false;
  }
}

async function viewDocument(id) {
  const doc = await api(`/api/documents/${id}`);
  $('modal-title').textContent = doc.title;
  $('modal-body').innerHTML = `
    <pre class="doc">${esc(doc.body)}</pre>
    <div class="actions">
      <button class="primary" onclick="copyDocument('${doc.id}')">Copy</button>
      <button onclick="window.print()">Print / save as PDF</button>
      ${doc.sentAt
        ? `<span class="badge ok" style="align-self:center">Sent ${shortDate(doc.sentAt.slice(0, 10))}</span>`
        : `<button onclick="markSent('${doc.id}')">Mark as sent</button>`}
    </div>
    <div class="meta" style="margin-top:12px">
      Read it before it goes out. Anything in [square brackets] needs your input.
      Marking it sent records the service date and stops the clock on the dashboard.
    </div>`;
  $('modal').showModal();
}

async function copyDocument(id) {
  const doc = await api(`/api/documents/${id}`);
  await navigator.clipboard.writeText(doc.body);
  toast('Copied. Paste it into your email.');
}

async function markSent(id) {
  await api(`/api/documents/${id}/sent`, { method: 'POST' });
  $('modal').close();
  toast('Recorded as sent. The deadline is now satisfied.');
  await load();
}

async function priceVariation(id) {
  if (state.busy) return;
  state.busy = true;
  toast('<span class="spinner"></span> Pricing — this takes a moment…', 90000);
  try {
    const { valuation, variation } = await api(`/api/variations/${id}/price`, { method: 'POST' });
    document.querySelector('.toast')?.remove();
    $('modal-title').textContent = `${variation.ref} — valuation`;
    $('modal-body').innerHTML = `
      <div style="font-size:22px;font-weight:650;margin-bottom:4px">${moneyExact(variation.claimedValuePence)}</div>
      <div class="meta">${moneyExact(variation.netValuePence)} net plus ${valuation.ohp_percent}% overhead and profit</div>
      <div class="rationale" style="margin-top:14px">${esc(valuation.narrative)}</div>
      <h2>Build-up</h2>
      ${valuation.lines.map((l) => `
        <div class="card" style="margin-bottom:6px">
          <div style="display:flex;justify-content:space-between;gap:12px">
            <div>
              <strong>${esc(l.description)}</strong>
              <div class="meta">${l.quantity} ${esc(l.unit)} @ £${l.rate_gbp.toLocaleString('en-GB')} ·
                <span class="badge">${esc(l.basis.replace(/_/g, ' '))}</span></div>
              <div class="meta" style="margin-top:4px">${esc(l.justification)}</div>
            </div>
            <div style="font-family:var(--mono);font-weight:600;white-space:nowrap">
              ${moneyExact(Math.round(l.quantity * l.rate_gbp * 100))}
            </div>
          </div>
        </div>`).join('')}
      ${valuation.assumptions.length ? `<h2>Assumptions — check these</h2>
        <div class="card"><ul style="margin:0;padding-left:18px">
          ${valuation.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}
        </ul></div>` : ''}
      ${valuation.weaknesses.length ? `<h2>Where they will push back</h2>
        <div class="card"><ul style="margin:0;padding-left:18px">
          ${valuation.weaknesses.map((w) => `<li>${esc(w)}</li>`).join('')}
        </ul></div>` : ''}
      ${valuation.prolongation_note ? `<h2>Delay</h2><div class="card">${esc(valuation.prolongation_note)}</div>` : ''}`;
    $('modal').showModal();
    await load();
  } catch (err) {
    toast(`Pricing failed: ${esc(err.message)}`, 9000);
  } finally {
    state.busy = false;
  }
}

async function runTriage() {
  if (state.busy) return;
  state.busy = true;
  toast('<span class="spinner"></span> Reading your site records…', 120000);
  try {
    const result = await api(`/api/projects/${state.projectId}/triage`, {
      method: 'POST', body: JSON.stringify({}),
    });
    document.querySelector('.toast')?.remove();
    $('modal-title').textContent = 'Review complete';
    $('modal-body').innerHTML = `
      <div class="rationale">${esc(result.summary)}</div>
      ${result.created.length ? `<h2>${result.created.length} variation${result.created.length === 1 ? '' : 's'} found</h2>
        ${result.created.map((v) => `
          <div class="card">
            <div class="ref">${esc(v.ref)}</div>
            <h3>${esc(v.title)}</h3>
            <div class="meta">Aware from ${shortDate(v.awareOfAt)} ·
              ${Math.round(v.scopeConfidence * 100)}% confident ·
              rough value ${money(v.claimedValuePence)}</div>
            <div class="rationale">${esc(v.agentRationale)}</div>
          </div>`).join('')}`
        : '<div class="empty">No new variations found.</div>'}
      <div class="meta" style="margin-top:12px">
        ${result.photosRead ? `${result.photosRead} photo(s) read. ` : ''}${result.discarded ? `${result.discarded} record(s) set aside as ordinary contract work.` : ''}
      </div>`;
    $('modal').showModal();
    await load();
  } catch (err) {
    toast(`Review failed: ${esc(err.message)}`, 9000);
  } finally {
    state.busy = false;
  }
}

function logNoticeDialog(applicationId, ref) {
  $('modal-title').textContent = `Log what they sent — ${ref}`;
  $('modal-body').innerHTML = `
    <div class="meta">
      Paste the whole thing exactly as you received it — email, letter, certificate,
      whatever it was. The agent works out what kind of notice it is, whether it
      arrived in time, and whether it actually says what the Act requires it to say.
    </div>
    <label>Date received</label>
    <input type="date" id="notice-date" value="${new Date().toISOString().slice(0, 10)}">
    <label>What they sent</label>
    <textarea id="notice-body" placeholder="Paste the notice here…"></textarea>
    <div class="actions">
      <button class="primary" onclick="submitNotice('${applicationId}')">Assess it</button>
    </div>`;
  $('modal').showModal();
}

async function submitNotice(applicationId) {
  const body = $('notice-body').value.trim();
  if (!body) return toast('Paste the notice first.');
  toast('<span class="spinner"></span> Assessing…', 60000);
  try {
    const r = await api(`/api/applications/${applicationId}/notices`, {
      method: 'POST',
      body: JSON.stringify({ body, receivedAt: $('notice-date').value }),
    });
    document.querySelector('.toast')?.remove();
    const a = r.analysis;
    const verdictBadge = !r.inTime
      ? '<span class="badge critical">Served late — no effect</span>'
      : a.is_valid
        ? '<span class="badge">Valid</span>'
        : r.arguable
          ? '<span class="badge urgent">Arguably invalid</span>'
          : '<span class="badge win">Invalid</span>';

    $('modal-title').textContent = 'Notice assessed';
    $('modal-body').innerHTML = `
      <div style="margin-bottom:10px">
        <span class="badge accent">${esc(a.kind.replace(/_/g, ' '))}</span> ${verdictBadge}
        <span class="badge">states £${a.stated_sum_gbp.toLocaleString('en-GB')}</span>
      </div>
      <div class="rationale">${esc(a.rationale)}</div>
      ${!r.inTime ? `<div class="rationale" style="border-left:3px solid var(--critical)">
        Received ${shortDate(r.notice.receivedAt)}, after the ${shortDate(r.deadline)} deadline.
        A notice served out of time has no effect whatever it says.</div>` : ''}
      ${r.arguable ? `<div class="rationale" style="border-left:3px solid var(--urgent)">
        The agent is only ${Math.round(a.confidence * 100)}% confident this is invalid, which is not
        enough to bet an adjudication on. It has been recorded as valid so the figures stay
        conservative. Worth twenty minutes of a construction solicitor's time before you push it.</div>` : ''}
      ${a.deductions.length ? `<h2>Their deductions</h2>
        ${a.deductions.map((dd) => `<div class="card">
          <div style="display:flex;justify-content:space-between;gap:12px">
            <strong>${esc(dd.description)}</strong>
            <span style="font-family:var(--mono)">£${dd.amount_gbp.toLocaleString('en-GB')}</span>
          </div>
          <div class="meta" style="margin-top:6px">
            ${dd.challengeable ? '<span class="badge accent">Challengeable</span> ' : ''}${esc(dd.challenge_note)}
          </div>
        </div>`).join('')}` : ''}
      <h2>Where this leaves you</h2>
      <div class="card">
        <div style="font-size:19px;font-weight:650">${moneyExact(r.position.notifiedSumPence)}</div>
        <div class="meta">notified sum, due by ${shortDate(r.position.finalDateForPayment)}</div>
        <div class="rationale">${esc(r.position.notifiedSumBasis)}</div>
        <div class="rationale">${esc(a.recommended_action)}</div>
      </div>`;
    await load();
  } catch (err) {
    toast(`Could not assess it: ${esc(err.message)}`, 9000);
  }
}

function addEvidenceDialog() {
  $('modal-title').textContent = 'Add a site record';
  $('modal-body').innerHTML = `
    <div class="meta">
      In real use this comes in automatically — forwarded WhatsApp messages,
      transcribed voice notes, photos straight off the phone. This form is the
      manual fallback.
    </div>
    <label>What kind of record</label>
    <select id="ev-source">
      <option value="voice_note">Voice note (transcribed)</option>
      <option value="whatsapp">WhatsApp / text</option>
      <option value="email">Email</option>
      <option value="photo">Photo (described)</option>
      <option value="site_instruction">Site instruction</option>
      <option value="drawing_revision">Drawing revision</option>
      <option value="day_sheet">Day sheet</option>
      <option value="note">Note</option>
    </select>
    <label>Who from</label>
    <input id="ev-author" placeholder="e.g. D. Fletcher (site agent)">
    <label>When it happened on site</label>
    <input type="date" id="ev-date" value="${new Date().toISOString().slice(0, 10)}">
    <label>What was said or seen</label>
    <textarea id="ev-content" placeholder="Type or paste it here…"></textarea>
    <div class="actions"><button class="primary" onclick="submitEvidence()">Save</button></div>`;
  $('modal').showModal();
}

async function submitEvidence() {
  const content = $('ev-content').value.trim();
  if (!content) return toast('Nothing to save.');
  await api(`/api/projects/${state.projectId}/evidence`, {
    method: 'POST',
    body: JSON.stringify({
      source: $('ev-source').value,
      author: $('ev-author').value || null,
      occurredAt: $('ev-date').value,
      content,
    }),
  });
  $('modal').close();
  toast('Saved. Hit "Review site records" when you are ready.');
  await load();
}

// ------------------------------------------------------------------- shell

async function showTab(tab) {
  state.tab = tab;
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('active', b.dataset.tab === tab));

  const panel = $('panel');
  if (tab === 'deadlines') panel.innerHTML = renderDeadlines(state.data);
  else if (tab === 'variations') panel.innerHTML = renderVariations(state.data);
  else if (tab === 'payments') panel.innerHTML = renderPayments(state.data);
  else if (tab === 'evidence') panel.innerHTML = await renderEvidence();
  else if (tab === 'documents') panel.innerHTML = await renderDocuments();
  else if (tab === 'team') panel.innerHTML = await renderTeam();
}

async function load() {
  const projects = await api('/api/projects');
  if (!projects.length) {
    $('panel').innerHTML = `<div class="empty">
      No projects yet. Run <code>npm run seed</code> to load the demo project.</div>`;
    return;
  }
  state.projectId = state.projectId ?? projects[0].id;
  state.data = await api(`/api/projects/${state.projectId}`);

  $('project-name').textContent =
    `${state.data.project.name} · ${state.data.project.mainContractor}`;
  renderTiles(state.data.summary);
  await showTab(state.tab);
}

document.addEventListener('click', (e) => {
  const tabButton = e.target.closest('#tabs button');
  if (tabButton) showTab(tabButton.dataset.tab);
});

(async function init() {
  const health = await api('/api/health');
  $('ai-status').innerHTML = health.aiConfigured
    ? '<span class="badge ok">AI ready</span>'
    : '<span class="badge urgent">No API key — tracking works, drafting won\'t</span>';
  await load();
})();
