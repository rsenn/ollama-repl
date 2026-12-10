/**
 * explore: a local model explores a project root with read-only tools and
 * writes the brief. Used by `/brief explore` (repl.js).
 *
 * ```js
 * const r = await exploreProject(root, { size: 6000, model: 'qwen3:4b-instruct', onProgress: console.log });
 * // r = { brief, rounds, reads, tokens } or null when the model failed
 * ```
 *
 * A 4B model calls tools well but stops early, so the harness steers it:
 * it lists the root itself, refuses a final answer before MIN_READS files
 * were read (a nudge names unread docs), and caps rounds and result sizes.
 * The tree in the brief is rendered here, never copied by the model.
 */
import { OllamaClient } from '../clients/ollama-client.js';
import { HANDOFF_MODEL } from '../failover/handoff.js';
import { TOOLS, executeTool } from '../agent/tool-requests.js';
import { listFiles, pickDocs, renderTree } from './project-brief.js';

export const MIN_READS = 3;
export const MAX_ROUNDS = 10;
export const MAX_NUDGES = 2;
const RESULT_CHARS = 4000;
const TOOL_NAMES = ['list_directory', 'read_file', 'grep'];

const SYSTEM = `You explore a software project with tools and write a brief for another assistant that has not seen it.
Use list_directory, read_file and grep. Read the README, CLAUDE.md or architecture doc first, then the entry points.
Answer only from what you read; never invent file names. Final answer, plain text, under {chars} characters:
purpose, layout (key directories), entry points, how to build and test.`;

/** the files read so far, from the read_file calls of the conversation */
const readPaths = messages => new Set(messages.flatMap(m => (m.toolCalls ?? []).filter(c => c.name === 'read_file').map(c => String(c.args?.path ?? ''))));

/**
 * @param {string} root
 * @param {object} o
 * @param {number} o.size     characters of brief
 * @param {string} [o.model]
 * @param {string} [o.host]
 * @param {number} [o.port]
 * @param {number} [o.preload]  docs (pickDocs order) the harness reads first, as if the model had asked
 * @param {object} [o.client]  anything with chat(messages, { tools }) -> { content, toolCalls }, instead of an OllamaClient
 * @param {(line: string) => void} [o.onProgress]
 * @param {(ev: object) => void} [o.onStep]  { type: 'begin', text, weight } and { type: 'end' } around each model round (text replaces its onProgress line)
 * @param {(stop: () => void) => void} [o.register]
 * @returns {Promise<{brief: string, rounds: number, reads: number, tokens: number}|null>}
 */
export async function exploreProject(root, { size, model = HANDOFF_MODEL, host = 'localhost', port = 11434, client, preload = 0, onProgress = () => {}, onStep = null, register = () => {}, onClient = () => {} } = {}) {
  const own = !client;
  client ??= new OllamaClient({ host, port, model, think: false, numCtx: 16384, temperature: 0.2, timeoutSecs: 240 });
  let tokens = 0;
  let stopped = false;
  register(() => {
    stopped = true;
    client.abort?.();
  });
  onClient(client);

  const watched = client.onMeta;
  client.onMeta = m => {
    tokens += (m?.usage?.prompt ?? 0) + (m?.usage?.completion ?? 0);
    watched?.(m);
  };

  try {
    const paths = await listFiles(root);
    const docs = pickDocs(paths);
    const tools = TOOLS.filter(t => TOOL_NAMES.includes(t.name));
    const call = (name, args) => executeTool(name, args, root, async () => false, null, null, null, {});
    const first = { id: 'list_directory#0', name: 'list_directory', args: { dir: '.' } };
    const messages = [
      { role: 'system', content: SYSTEM.replace('{chars}', String(Math.round(size * 0.7))) },
      { role: 'user', content: 'Explore the project root and write the brief.' },
      { role: 'assistant', content: '', toolCalls: [first] },
      { role: 'tool', toolCallId: first.id, name: first.name, content: String(await call(first.name, first.args)).slice(0, RESULT_CHARS) },
    ];

    if(preload > 0 && docs.length) {
      const calls = docs.slice(0, preload).map((path, i) => ({ id: `read_file#pre${i}`, name: 'read_file', args: { path } }));
      messages.push({ role: 'assistant', content: '', toolCalls: calls });
      for(const tc of calls) messages.push({ role: 'tool', toolCallId: tc.id, name: tc.name, content: String(await call(tc.name, tc.args)).slice(0, RESULT_CHARS) });
    }

    let nudges = 0;
    let answer = null;

    for(let round = 1; round <= MAX_ROUNDS && !stopped; round++) {
      const line = `explore: round ${round}/${MAX_ROUNDS}`;
      if(onStep) onStep({ type: 'begin', text: line, weight: 1000 });
      else onProgress(line);
      /* the last round has no tools: the model must write the brief from what it read */
      const last = round === MAX_ROUNDS;
      if(last) messages.push({ role: 'user', content: 'Enough exploring. Write the brief now from what you read.' });
      const res = await client.chat(messages, last ? {} : { tools });
      onStep?.({ type: 'end' });

      if(res.toolCalls?.length && !last) {
        messages.push({ role: 'assistant', content: res.content ?? '', toolCalls: res.toolCalls });
        for(const tc of res.toolCalls) {
          if(!TOOL_NAMES.includes(tc.name)) {
            messages.push({ role: 'tool', toolCallId: tc.id, name: tc.name, content: `error: ${tc.name} is not available; use list_directory, read_file or grep` });
            continue;
          }
          onProgress(`explore: ${tc.name} ${JSON.stringify(tc.args)}`);
          messages.push({ role: 'tool', toolCallId: tc.id, name: tc.name, content: String(await call(tc.name, tc.args)).slice(0, RESULT_CHARS) });
        }
        continue;
      }

      const text = (res.content ?? '').trim();
      const read = readPaths(messages);
      if(read.size < MIN_READS && nudges < MAX_NUDGES && !last) {
        nudges++;
        const unread = docs.filter(p => !read.has(p)).slice(0, 4);
        messages.push({ role: 'assistant', content: text });
        messages.push({ role: 'user', content: `You read ${read.size} files; read at least ${MIN_READS} before answering.${unread.length ? ` Unread: ${unread.join(', ')}.` : ''} Call read_file now.` });
        continue;
      }

      answer = text;
      break;
    }

    if(stopped || !answer) return null;

    const tree = renderTree(paths, Math.round(size * 0.3));
    const body = answer.length > size ? `${answer.slice(0, size).trimEnd()}\n...` : answer;
    const reads = readPaths(messages).size;
    const rounds = messages.filter(m => m.role === 'assistant' && m.toolCalls).length;
    return { brief: `Project brief (explored by ${model} with tools, ${reads} files read; read the real files for detail)\n\nLayout:\n${tree}\n\n${body}`, rounds, reads, tokens };
  } catch(e) {
    return null;
  } finally {
    if(own) client.destroy();
  }
}
