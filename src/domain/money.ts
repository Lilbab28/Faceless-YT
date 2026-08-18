/** Integer-pence money helpers. No floats anywhere near a valuation. */

import type { Pence } from './types.js';

export function poundsToPence(pounds: number): Pence {
  return Math.round(pounds * 100);
}

export function formatPence(p: Pence, opts: { decimals?: boolean } = {}): string {
  const decimals = opts.decimals ?? true;
  const value = p / 100;
  return value.toLocaleString('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

/** Compact form for dashboard tiles: £42.5k, £1.2m. */
export function formatPenceShort(p: Pence): string {
  const v = Math.abs(p) / 100;
  const sign = p < 0 ? '-' : '';
  if (v >= 1_000_000) return `${sign}£${(v / 1_000_000).toFixed(1)}m`;
  if (v >= 1_000) return `${sign}£${(v / 1_000).toFixed(1)}k`;
  return `${sign}£${v.toFixed(0)}`;
}

/** Apply a percentage to a pence amount, rounding half-up to the nearest penny. */
export function applyPercent(p: Pence, percent: number): Pence {
  return Math.round(p * (percent / 100));
}

export function sum(values: Pence[]): Pence {
  return values.reduce((a, b) => a + b, 0);
}
