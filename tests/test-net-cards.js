/* test-net-cards.js: the cards the web console draws, and the host on a request line */
import { netCards, hostOf, netPaneLines } from '../lib/tui/net-pane.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-net-cards: ${what}`);
};

check('host with port', hostOf('http://127.0.0.1:11434/api/chat') === '127.0.0.1:11434');
check('https default', hostOf('https://example.org/x') === 'example.org:443');
check('no url', hostOf(undefined) === '');

const sock = { kind: 'tcp', state: 'ESTAB', local: '127.0.0.1:49690', peer: '127.0.0.1:11434', sent: 5, received: 0, rtt: 0.02 };
const rec = { label: 'compaction', phase: 'waiting', done: false, t0: 1000, meta: { url: 'http://127.0.0.1:11434/', requested: 'qwen3:4b' } };
const [c] = netCards([sock], [rec], 3000, () => 'direct');

check('kind from the request label', c.kind === 'compact');
check('route and name', c.route === 'direct' && c.name === 'ollama');
check('request host', c.requests[0].host === '127.0.0.1:11434');
check('json', JSON.parse(JSON.stringify(c)).requests.length === 1);

const orphan = netCards([], [{ ...rec, meta: { url: 'https://api.example.org/v1' } }], 3000);
check('orphan card is named by its port', orphan[0].name === 'https');
check('pane shows host on the request line', netPaneLines(60, [sock], [rec], 3000).join('\n').includes('127.0.0.1:11434/'));
console.log('test-net-cards: ok');
