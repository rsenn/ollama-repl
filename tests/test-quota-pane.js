/* test-quota-pane.js: the lines of /split quota */
import { quotaPaneLines } from '../lib/tui/quota-pane.js';

const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const eq = (a, b, m) => { if(a !== b) throw new Error(`${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

const none = quotaPaneLines(40, null).map(strip);
eq(none[0], 'quota', 'head');
eq(/no gateway quota/.test(none[2]), true, 'hint');

const data = { total: { used: 100, budget: 1000 }, rows: [
  { id: 'a/b', month: { used: 50, limit: 100 }, tpm: null, rpm: { used: 1, limit: 10 }, rpd: null },
  { id: 'c/d', month: null, tpm: null, rpm: null, rpd: null },
] };
const lines = quotaPaneLines(60, data).map(strip);

eq(lines.some(l => l == 'a/b'), true, 'model');
eq(lines.some(l => /^\s+month.*50%/.test(l)), true, 'month meter');
eq(lines.some(l => /^\s+req\/min.*10%/.test(l)), true, 'rpm meter');
eq(lines.some(l => /no limits/.test(l)), true, 'no limits');
eq(lines.some(l => /req\/day/.test(l)), false, 'absent window');
console.log('test-quota-pane: ok');
