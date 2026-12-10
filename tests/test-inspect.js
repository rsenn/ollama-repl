/* test-inspect.js: the payload of the web inspector tabs, and the patch of changed keys */
import { inspectPayload, changedKeys, gitStat, plain } from '../lib/agent/inspect.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-inspect: ${what}`);
};

const messages = [
  { role: 'system', content: 'You are a coding assistant.'.repeat(10) },
  { role: 'user', content: 'hello there' },
  { role: 'assistant', content: 'hi', toolCalls: [{ name: 'read_file', args: { path: 'a.js' } }] },
  { role: 'tool', name: 'read_file', content: 'x'.repeat(700) },
];
const p = inspectPayload({
  messages, baseMessageCount: 1, window: 1000, compactAt: 80, root: '/p',
  last: { usage: { prompt: 321, cached: 100 } },
  changes: [{ title: 'edit_file a.js', at: 1, diff: '\x1b[31m- a\x1b[0m\n+ b' }, { title: 'write_file b.js', at: 2, diff: '+ c' }],
  git: '\x1b[32m a.js | 2 +-\x1b[0m\n 1 file changed, 1 insertion(+), 1 deletion(-)\n',
  status: ['\x1b[1m● idle\x1b[0m'],
});

check('overview', p.overview.root === '/p' && p.overview.ctxPct > 0 && p.overview.gitStat === '1 file changed, 1 insertion(+), 1 deletion(-)');
check('status keeps its colours for the web', p.status[0] === '\x1b[1m● idle\x1b[0m');
check('diff newest first, plain', p.diff[0].title === 'write_file b.js' && p.diff[1].text === '- a\n+ b');
check('context rows have tokens and percent', p.context.rows.some(r => r.key === 'results' && r.tokens > 0 && r.percent > 0));
check('messages with role and size', p.context.messages.length === 4 && p.context.messages[3].role === 'tool' && p.context.messages[3].chars === 700 && p.context.messages[0].base === true);
check('last prompt and cached', p.context.lastPrompt === 321 && p.context.cached === 100);

check('same state, empty patch', Object.keys(changedKeys(p, JSON.parse(JSON.stringify(p)))).length === 0);
const q = { ...p, git: 'x' };
check('only the changed key', Object.keys(changedKeys(p, q)).join() === 'git');
check('first patch is everything', Object.keys(changedKeys(null, p)).length === Object.keys(p).length);
check('gitStat of nothing', gitStat('') === '' && plain(null) === '');
console.log('test-inspect: ok');
