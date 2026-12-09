/* test-read-dedupe.js: a read_file range that is already in the conversation is answered with a line, not the text */
import * as std from 'std';
import { executeTool } from '../lib/agent/tool-requests.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-read-dedupe: ${what}`);
};

const dir = `${std.getenv('TMPDIR') || '/tmp'}/phalanx-dedupe-${Date.now()}`;
const sh = cmd => { const p = std.popen(cmd, 'r'); p.readAsString(); p.close(); };
sh(`mkdir -p '${dir}'`);

const file = 'a.txt';
const write = text => { const f = std.open(`${dir}/${file}`, 'w'); f.puts(text); f.close(); };
const lines = n => Array.from({ length: n }, (_, i) => `line number ${i + 1} of the file`).join('\n');
write(lines(40));

/* a conversation: a tool result is pushed after each call, as the loop does */
const conv = [{ role: 'user', content: 'go' }];
const read = async (args, scope = conv) => {
  const out = await executeTool('read_file', { path: file, ...args }, dir, async () => true, async () => '', null, async () => true, { scope });
  scope.push({ role: 'tool', name: 'read_file', toolCallId: 'read_file#0', content: out });
  return out;
};

const first = await read({ start: 5, end: 20 });
check('the first read sends the text', first.includes('line number 5 of') && first.includes('line number 20 of'));

const again = await read({ start: 8, end: 12 });
check('a range inside it is a line', again.includes('already in this conversation') && !again.includes('line number 8 of'));
check('the line names the message', /message 1\)/.test(again));

const exact = await read({ start: 5, end: 20 });
check('the same range too', exact.includes('already in this conversation'));

const more = await read({ start: 15, end: 30 });
check('a range reaching outside is read again, whole', more.includes('line number 15 of') && more.includes('line number 30 of') && more.includes('overlaps a previous read'));

const joined = await read({ start: 10, end: 28 });
check('ranges that touch and join cover it', joined.includes('already in this conversation'));

/* the text is gone from the conversation (cut): read again */
for(const m of conv) if(m.role === 'tool') m.content = '(output elided to save context: 900 chars - run the tool again if needed)';
const afterCut = await read({ start: 8, end: 12 });
check('after the results were cut the text is sent', afterCut.includes('line number 8 of'));

/* the file changed: read again */
const c2 = [{ role: 'user', content: 'go' }];
await read({ start: 1, end: 10 }, c2);
write(lines(41) + '\n');
const changed = await read({ start: 2, end: 4 }, c2);
check('a changed file is read again', changed.includes('line number 2 of'));

/* another conversation (a sub-agent) never gets the line */
const sub = [{ role: 'user', content: 'sub task' }];
const other = await read({ start: 5, end: 20 }, sub);
check('a conversation that has not read it gets the text', other.includes('line number 5 of'));

/* no scope: always the text */
const bare = await executeTool('read_file', { path: file, start: 5, end: 20 }, dir, async () => true, async () => '', null, async () => true, {});
check('without a conversation the text is sent', bare.includes('line number 5 of'));

sh(`rm -rf '${dir}'`);
console.log('test-read-dedupe: ok');
