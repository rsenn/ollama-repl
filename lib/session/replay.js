/**
 * replay: the saved messages of a resumed session as transcript entries, to fill the scrollback.
 *
 * ```js
 * for(const { kind, text } of replayEntries(messages, { max: 200, width: tui.width }))
 *   inKind(kind, () => console.log(text));
 * ```
 *
 *   Array   messages  the session's messages (role, content, toolCalls)
 *   number  max       newest messages shown, older ones are one note (200)
 *   number  width     columns of the transcript (80)
 *   boolean frame     the "earlier in this session" and "now" lines (true)
 *
 *   returns  [{ kind, text }]: kind 0 always shown, 1 verbose view only (the result panel), 2 outside it (the
 *            one-line result); empty when there is nothing to show
 *
 * A prompt is drawn as typed (`request`), not with the files the harness attached to it. What was never saved (panels, slash command output) is not drawn; a result the context trimmer elided shows
 * its stub, compacted turns show one note.
 */
import { panel, replyMark, toolCallLine, toolResult } from '../look.js';
import { MarkdownStream } from '../tui/markdown.js';
import { colorContent } from '../tui/rawcolor.js';

const dim = s => `\x1b[2m${s}\x1b[0m`;
const SCAN = '(automatic project scan';
const SYNTHETIC = /^\((ran \/each|automatic project scan)/;
const SUMMARY = /^\[(compacted|handoff)\]/;

/** messages worth drawing: no system prompt, no project scan pair, no "Understood" ack after a summary */
function visible(messages) {
  const out = [];

  for(let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if(m.role === 'system') continue;

    if(m.role === 'user' && typeof m.content === 'string' && m.content.startsWith(SCAN)) {
      i++; // its "Got it" answer
      continue;
    }

    if(m.role === 'user' && SUMMARY.test(m.content ?? '')) {
      out.push({ ...m, summary: true });
      i++; // "Understood - I will continue ..."
      continue;
    }

    out.push(m);
  }

  return out;
}

export function replayEntries(messages, { max = 200, width = 80, frame = true } = {}) {
  const all = visible(messages ?? []);
  if(!all.length) return [];

  const shown = all.slice(-max);
  const entries = [];
  const add = (kind, text) => entries.push({ kind, text });
  const calls = new Map();

  if(frame) add(0, dim(`── earlier in this session (${all.length} messages${all.length > shown.length ? `, the last ${shown.length} shown` : ''}) ──`));

  for(const m of shown) {
    if(m.summary) {
      add(0, dim('(older turns were summarized here)'));
    } else if(m.role === 'user') {
      if(!SYNTHETIC.test(m.content ?? '')) add(0, `\n\x1b[38;2;45;212;191m❯\x1b[0m \x1b[1;97m${m.request ?? m.content}\x1b[0m\n`);
    } else if(m.role === 'assistant') {
      if(m.content?.trim()) add(0, `\n${replyMark()}${new MarkdownStream().push(`${m.content}\n`)}\n`);

      for(const tc of m.toolCalls ?? m.tool_calls ?? []) {
        calls.set(tc.id, tc);
        add(2, toolCallLine(tc.name, tc.args, width));
      }
    } else if(m.role === 'tool') {
      const output = String(m.content ?? '');
      const user = /^The user ran the shell command: (.*)/.exec(output);

      if(user && m.toolCallId === '!-user') add(2, toolCallLine('run_command', { command: user[1] }, width));
      else if(!calls.has(m.toolCallId)) add(2, toolCallLine(m.name ?? 'tool', {}, width));

      add(2, toolResult(output));
      add(1, panel(`⎿ ${m.name ?? 'tool'} result · ${output.split('\n').length} lines, ${output.length} chars`, output ? colorContent(output, { code: m.name === 'read_file' }) : '(empty)', width, { type: /^error/.test(output) ? 'error' : 'tool', max: 20, more: k => `… ${k} more lines` }));
    }
  }

  if(frame) add(0, dim('── now ──'));
  return entries;
}
