/* test-triage-handoff.js: the repro, the reading and the handoff block of /triage handoff */
import { reproFor, readingPrompt, parseReading, buildTriageHandoff } from '../lib/triage-handoff.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-triage-handoff: ${what}`);
};

const base = { id: 'agnes#1', model: 'agnes-2.5-flash', session: 's', turn: 2, root: '/r', request: 'read it', kinds: { 'not-found': 2 }, rounds: 3, calls: 3, tokens: 100, slice: ['>> #5 tool read_file -> (not found)'], result: '(not found: a.txt)' };
const notFound = { ...base, worst: { kind: 'not-found', note: '', message: 5 }, call: { name: 'read_file', args: { path: 'a.txt' } } };
const cmd = { ...base, worst: { kind: 'timeout', note: '', message: 5 }, call: { name: 'run_command', args: { command: "echo 'x' | sort" } } };
const loop = { ...base, worst: { kind: 'duplicate', note: 'repeated', message: 5 }, call: { name: 'grep', args: { pattern: 'a' } } };

let r = reproFor(notFound);
check('a tool call becomes an executeTool script', r.kind === 'tool' && r.text.includes('executeTool("read_file", {"path":"a.txt"}, "/r")'));
r = reproFor(cmd);
check('a command is run through sh in the root, quotes kept', r.kind === 'command' && r.text === `cd '/r' && sh -c 'echo '\\''x'\\'' | sort'`);
r = reproFor(loop);
check('loop behaviour has no single-call repro', r.kind === 'none' && /replay the request/.test(r.text));
check('no call, no repro', reproFor({ ...base, worst: { kind: 'not-found' }, call: null }).kind === 'none');

check('prompt carries the facts', ['read it', 'not-found', 'read_file', '(not found: a.txt)'].every(s => readingPrompt(notFound).includes(s)));

const good = parseReading('SYMPTOM: it failed\n**CAUSE?**: unknown\nCHECK: lib/agent/tool-requests.js');
check('three lines parse', good?.symptom === 'it failed' && good.cause === 'unknown' && good.check.endsWith('tool-requests.js'));
check('a partial answer is no reading', parseReading('SYMPTOM: only this') === null && parseReading('') === null && parseReading(undefined) === null);

const text = buildTriageHandoff({ scope: '1 sessions', table: 'T', items: [{ incident: notFound, reading: good }, { incident: loop, reading: null }], model: 'qwen3' });
check('block is framed and has the table', text.startsWith('<handoff') && text.endsWith('</handoff>') && text.includes('## Clean vs failed\nT'));
check('reading is labelled unverified, missing one says so', text.includes('local reading (qwen3, unverified)') && text.includes('no usable reading from qwen3'));
check('repro and facts are in', text.includes('save in the project root') && text.includes('repro: no single-call repro'));

console.log('test-triage-handoff: ok');
