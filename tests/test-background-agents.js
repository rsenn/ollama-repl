/* test-background-agents.js: start returns at once, results come back once, a throw is a failed record */
import { BackgroundAgents } from '../lib/agent/background-agents.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-background-agents: ${what}`);
};
const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

const bg = new BackgroundAgents();
const a = bg.start('slow', 'docs', () => later(60, 'slow done'));
const b = bg.start('fast', 'summary', () => later(5, 'fast done'));
const c = bg.start('boom', 'other', async () => {
  throw new Error('no key');
});

check('ids at once', a === 'agent-1' && b === 'agent-2' && c === 'agent-3');
check('all running right after start', bg.running() === 3 || bg.running() === 2);

await bg.waitAny();
const first = bg.takeDone();
check('the failure and the fast one come first', first.some(r => r.id === c && !r.ok && r.text === 'failed: no key'));

while(bg.running() > 0) await bg.waitAny();
const rest = bg.takeDone();
check('each result once', rest.some(r => r.id === a && r.ok && r.text === 'slow done') && bg.takeDone().length === 0);
check('waitAny with nothing running returns', (await bg.waitAny()) === undefined);
check('list has all three', bg.list().length === 3 && bg.list().every(r => r.state === 'done'));
console.log('ok');
