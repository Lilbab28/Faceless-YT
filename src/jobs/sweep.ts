/**
 * Daily deadline sweep.
 *
 * Run from cron at 06:00. This is what actually makes the product sticky —
 * the subcontractor never opens the app; the app opens them. In production the
 * output becomes an SMS, because that is what gets read on site.
 *
 *   0 6 * * * cd /srv/sitecase && npm run sweep
 */

import 'dotenv/config';
import { today } from '../domain/calendar.js';
import { formatPence } from '../domain/money.js';
import { listProjects } from '../db/repo.js';
import { buildDashboard } from '../api/service.js';
import type { Deadline } from '../domain/types.js';

/** Only these bands are worth interrupting someone's morning for. */
const ALERT_SEVERITIES = new Set(['missed', 'critical', 'urgent']);

export interface Alert {
  projectId: string;
  projectName: string;
  deadlines: Deadline[];
  totalAtRiskPence: number;
  message: string;
}

/**
 * One SMS, under 320 characters, leading with the money.
 * "You have 3 things to do" gets ignored. "£18,927 walks on Friday" does not.
 */
function composeMessage(projectName: string, deadlines: Deadline[]): string {
  const worst = deadlines[0]!;
  const total = deadlines.reduce((sum, d) => sum + d.amountAtRiskPence, 0);
  const when =
    worst.daysRemaining < 0
      ? `${Math.abs(worst.daysRemaining)} days overdue`
      : worst.daysRemaining === 0
        ? 'today'
        : `${worst.daysRemaining} days`;

  const lines = [
    `${projectName}: ${formatPence(total, { decimals: false })} at risk.`,
    `${worst.title} — ${when}.`,
    worst.action,
  ];
  if (deadlines.length > 1) {
    lines.push(`Plus ${deadlines.length - 1} other item(s).`);
  }
  return lines.join(' ');
}

export function sweepAll(asOf = today()): Alert[] {
  const alerts: Alert[] = [];

  for (const project of listProjects()) {
    const dash = buildDashboard(project.id, asOf);
    const urgent = dash.deadlines.filter((d) => ALERT_SEVERITIES.has(d.severity));
    if (!urgent.length) continue;

    alerts.push({
      projectId: project.id,
      projectName: project.name,
      deadlines: urgent,
      totalAtRiskPence: urgent.reduce((sum, d) => sum + d.amountAtRiskPence, 0),
      message: composeMessage(project.name, urgent),
    });
  }

  return alerts;
}

// Run directly: print what would be sent.
if (import.meta.url === `file://${process.argv[1]}`) {
  const alerts = sweepAll();
  if (!alerts.length) {
    console.log('\n  Nothing urgent across any project.\n');
  }
  for (const alert of alerts) {
    console.log(`\n  ── ${alert.projectName} ─────────────────────────`);
    console.log(`  SMS: ${alert.message}\n`);
    for (const d of alert.deadlines) {
      const when = d.daysRemaining < 0
        ? `${Math.abs(d.daysRemaining)}d LATE`
        : `${d.daysRemaining}d left`;
      console.log(`  [${d.severity.toUpperCase().padEnd(8)}] ${when.padEnd(10)} ${formatPence(d.amountAtRiskPence).padStart(12)}  ${d.title}`);
    }
  }
  console.log('');
}
