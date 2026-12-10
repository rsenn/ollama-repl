/**
 * context-pane: the lines of the context pane (/split context, Alt-6): where
 * the model's window goes, then the messages in it.
 *
 * ```js
 * contextPaneLines(width, inspectPayload({ messages, ... }).context)
 * // ['6.6k tokens in use of 104.9k', 'system prompt  ▏····  783 · 0.7%', ..., 'messages', '0 system  783  You are ...']
 * ```
 *
 *   number  width  cells of the pane
 *   object  c      the `context` entry of lib/agent/inspect.js inspectPayload
 */
import { shareBar } from '../look.js';

const dim = s => `\x1b[2m${s}\x1b[0m`;
const k = n => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n ?? 0));
const clip = (s, n) => (s.length > n ? `${s.slice(0, Math.max(0, n - 1))}…` : s);

export function contextPaneLines(width, c) {
  if(!c) return ['\x1b[1mcontext\x1b[0m', '', dim('(no data yet)')];

  const label = Math.max(0, ...c.rows.map(r => r.label.length));
  const bar = Math.max(6, Math.min(24, width - label - 14));
  const out = [`${k(c.total)} tokens in use${c.window ? ` of ${k(c.window)}` : ''}`];

  for(const r of c.rows) out.push(`${r.label.padEnd(label)} ${shareBar(Math.min(1, r.percent / 100), bar)} ${k(r.tokens)} ${dim(`${r.percent}%`)}`);

  if(c.lastPrompt) out.push(dim(`last prompt ${k(c.lastPrompt)}: ${k(c.cached)} cached (${Math.round((100 * c.cached) / c.lastPrompt)}%)`));

  out.push('', '\x1b[1mmessages\x1b[0m');

  for(const m of c.messages) {
    const head = `${String(m.i).padStart(3)} ${`${m.role}${m.name ? ` ${m.name}` : ''}`.padEnd(10)} ${k(m.tokens).padStart(5)} `;
    out.push(`${m.base ? dim(head) : head}${dim(clip(m.preview, Math.max(0, width - head.length)))}`);
  }

  return out;
}
