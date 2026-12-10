/* test-agent-lines.js: what a sub-agent prints carries its gutter, the main agent's lines do not. Both modes: run it
   piped (the [agent-N] prefix) and under `script -qec "qjsm tests/test-agent-lines.js" /dev/null` (the coloured bar). */
import * as std from 'std';
import { piped } from '../lib/ansi.js';
import { agentColor, agentConsole, agentLines } from '../lib/agent-colors.js';
import { executeTool } from '../lib/agent/tool-requests.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-agent-lines: ${what}`);
};
const strip = s => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');

const lines = agentLines('agent-2', '● read_file a.c\n  ⎿ 3 lines', { tag: true }).split('\n');
check('two lines stay two lines', lines.length === 2);

if(piped) {
  check('piped: the name leads every line', lines.every(l => l.startsWith('[agent-2] ')));
  check('piped: no escape sequences', !/\x1b/.test(lines.join('')));
} else {
  const c = agentColor(2).slice(1).match(/../g).map(h => parseInt(h, 16)).join(';');
  check('the bar is in the agent colour on every line', lines.every(l => l.startsWith(`\x1b[38;2;${c}m▎`)));
  check('the call line carries the name after the bar', strip(lines[0]) === '▎agent-2 ● read_file a.c');
  check('the result line has the bar only', strip(lines[1]) === '▎   ⎿ 3 lines');
  check('a line without tag has no name', strip(agentLines('agent-2', 'x')) === '▎ x');
}

/* the main agent has no gutter, a sub-agent's console adds it */
check('no id: the global console', agentConsole(undefined) === globalThis.console);
const seen = [];
const was = globalThis.console.log;
globalThis.console.log = s => seen.push(s);
agentConsole('agent-3').log('a', 'b');
globalThis.console.log = was;
check('agentConsole joins the arguments and adds the gutter', strip(seen[0]).includes('agent-3') || strip(seen[0]) === '▎ a b' || seen[0] === '[agent-3] a b');
check('the text is kept', strip(seen[0]).endsWith('a b'));

/* a tool warning is tagged with the agent of the call, and only that call */
const dir = `${std.getenv('TMPDIR') || '/tmp'}/phalanx-agent-lines-${Date.now()}`;
std.popen(`mkdir -p '${dir}'`, 'r').close();
const warned = [];
const warnWas = globalThis.console.warn;
globalThis.console.warn = s => warned.push(s);
const run = limits => executeTool('read_file', { path: 'nope.txt' }, dir, async () => true, async () => '', null, async () => true, limits);
await run({ agentId: 'agent-4' });
await run({});
globalThis.console.warn = warnWas;
check('the sub-agent warning is tagged', strip(warned[0]).includes('agent-4') || strip(warned[0]).startsWith('▎') || warned[0].startsWith('[agent-4]'));
check('the warning text is kept', strip(warned[0]).includes('file not found'));
check('the main agent warning is plain', warned[1].startsWith('warning: file not found'));

std.popen(`rm -rf '${dir}'`, 'r').close();
console.log('test-agent-lines: ok');
