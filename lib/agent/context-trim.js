/**
 * context-trim: what is cut from the history so each round re-sends less (doc/ARCHITECTURE.md, "Context trimming").
 *
 * ```js
 * elideOldTurns(messages);                  // at a new prompt: results of turns before the last one become stubs
 * elideToBudget(messages, windowTokens);    // before every request: oldest results first until it fits
 * isStub(m);                                // a result already cut
 * ```
 *
 * Only `role: 'tool'` results of 200 chars or more are cut; the assistant's text and the user's prompts stay, so the
 * conversation still reads. A stub says how long the result was and that the tool can be run again.
 */

/** tokens the history may take whatever the model's window is; the rest of a big window only costs per round */
export const CONTEXT_BUDGET_TOKENS = 24000;
/** the newest tool results that are never cut by the budget (the model is working with them) */
export const KEEP_RESULTS = 4;
/** chars per token of the estimate (code and logs) */
const CHARS_PER_TOKEN = 2.5;
const MIN_CHARS = 200;
const STUB_START = '(output elided to save context:';

export const isStub = m => typeof m?.content === 'string' && m.content.startsWith(STUB_START);

const stubOf = m => `${STUB_START} ${m.content.length} chars - run the tool again if needed)`;
const totalChars = messages => messages.reduce((n, m) => n + (typeof m.content === 'string' ? m.content.length : 0), 0);

/* a line the user typed, not a nudge, a project scan, a summary or a note of the harness */
const isPrompt = m => m.role === 'user' && typeof m.content === 'string' && !/^(\(|\[(compacted|handoff)\]|You have not changed anything yet)/.test(m.content);

/**
 * A new prompt starts: the tool results of every turn before the last completed one are cut (the last turn's stay,
 * a `continue` needs them), and so is the data of their attachments. Call it before the new prompt is pushed.
 *
 *   Array   messages  the conversation, changed in place
 *
 *   returns  how many results were cut
 */
export function elideOldTurns(messages) {
  let last = -1;
  for(let i = messages.length - 1; i >= 0; i--) if(isPrompt(messages[i])) { last = i; break; }

  let cut = 0;
  for(let i = 0; i < last; i++) {
    const m = messages[i];
    if(m.attachments?.some(a => a.data)) m.attachments = m.attachments.map(({ data, ...rest }) => rest); /* a picture is not resent every round */
    if(m.role !== 'tool' || typeof m.content !== 'string' || m.content.length < MIN_CHARS) continue;

    m.content = stubOf(m);
    cut++;
  }

  return cut;
}

/**
 * Before a request: when the history is over the budget (the smaller of the window's and CONTEXT_BUDGET_TOKENS),
 * the oldest results are cut down to 70% of it, the newest KEEP_RESULTS stay. Cutting to 70% and not to the line
 * means the next cuts come many rounds later: every cut changes the prefix a provider's cache has seen.
 *
 *   Array   messages      the conversation, changed in place
 *   number  windowTokens  the model's context window
 *
 *   returns  how many results were cut
 */
export function elideToBudget(messages, windowTokens, budgetTokens = CONTEXT_BUDGET_TOKENS) {
  const budget = Math.min(windowTokens * CHARS_PER_TOKEN - 8000, budgetTokens * CHARS_PER_TOKEN);
  let total = totalChars(messages);
  if(total <= budget) return 0;

  const results = messages.filter(m => m.role === 'tool' && typeof m.content === 'string' && m.content.length >= MIN_CHARS);
  const candidates = results.slice(0, Math.max(0, results.length - KEEP_RESULTS));
  let cut = 0;

  for(const m of candidates) {
    if(total <= budget * 0.7) break;

    total -= m.content.length - stubOf(m).length;
    m.content = stubOf(m);
    cut++;
  }

  return cut;
}
