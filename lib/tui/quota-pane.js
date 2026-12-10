/**
 * quota-pane: the lines of the quota pane (/split quota, Alt-5): the month
 * budget, then a card per model with a meter per limit window.
 *
 * ```js
 * quotaPaneLines(width, gateway.quotaData())
 * // ['quota', 'month  ███····· 8% 166.9M/2.2G', '', 'google/gemini-3.5-flash', '  month    ██···· 15% 2.7k/18k', ...]
 * ```
 *
 *   number  width  cells of the pane
 *   object  data   gateway.quotaData(): { total: {used, budget}|null, rows: [{ id, rpm, rpd, tpm, month }] }
 *
 *   returns  lines with SGR colours; a hint when there is no data
 */
import { meter } from '../look.js';
import { fmtNum } from '../session/usage-stats.js';

const dim = s => `\x1b[2m${s}\x1b[0m`;
const clip = (s, n) => (s.length > n ? `${s.slice(0, Math.max(0, n - 1))}…` : s);
const LABEL = 8;

/* one window: "month    ███····  15% 2.7k/18k"; a window without a limit shows the use only */
function windowLine(label, w, width) {
  const bar = Math.max(6, Math.min(24, width - LABEL - 22));
  const p = w.limit > 0 ? w.used / w.limit : null;
  const text = p == null ? fmtNum(w.used) : `${Math.round(100 * p)}% ${dim(`${fmtNum(w.used)}/${fmtNum(w.limit)}`)}`;

  return `  ${dim(label.padEnd(LABEL))}${p == null ? ' '.repeat(bar) : meter(Math.min(1, p), bar)} ${text}`;
}

export function quotaPaneLines(width, data) {
  const head = '\x1b[1mquota\x1b[0m';

  if(!data) return [head, '', dim('(no gateway quota: needs a gateway with a dashboard session)')];

  const out = [head];

  if(data.total) out.push(windowLine('month', { used: data.total.used, limit: data.total.budget }, width), dim('  budgeted tokens used'));

  for(const r of data.rows) {
    const wins = [['month', r.month], ['tok/min', r.tpm], ['req/min', r.rpm], ['req/day', r.rpd]].filter(([, w]) => w);

    out.push('', `\x1b[1m${clip(r.id, width)}\x1b[0m`);
    if(wins.length) for(const [label, w] of wins) out.push(windowLine(label, w, width));
    else out.push(dim('  no limits'));
  }

  return out;
}
