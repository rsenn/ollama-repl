/* test-panel-wheel.js: panelAt maps a screen row to the live panel under it, and the registered handler scrolls it */
import { open } from 'std';
import { Tui } from '../lib/tui/tui.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-panel-wheel: ${what}`);
};

const out = open('/tmp/phalanx-test-panel-wheel.out', 'w');
const tui = new Tui({ status: () => 'status', out, mouse: false });
tui.start();

tui.write('before\n');
const id = tui.openPanel('╭ one\n│ a\n│ b\n╰', 0);
tui.write('after\n');

const height = tui.top - 1;
const rowOf = text => { /* screen row of the transcript line `text`, from the end of the history */
  const lines = tui.transcript.map(l => l.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''));
  const total = lines.length + 1;
  const start = Math.max(0, total - tui.scrollOff - height);
  return lines.indexOf(text) - start + 1;
};

check('a panel row maps to the panel', tui.panelAt(rowOf('│ a')) === id && tui.panelAt(rowOf('╰')) === id);
check('other rows map to none', tui.panelAt(rowOf('before')) === 0 && tui.panelAt(rowOf('after')) === 0);

let got = null;
tui.onPanelScroll(id, n => (got = n, n < 0));
check('the wheel reaches the panel', tui.scrollPanelAt(rowOf('│ a'), -3) === true && got === -3);
check('false from the panel: the transcript scrolls', tui.scrollPanelAt(rowOf('│ a'), 3) === false);
check('no panel there', tui.scrollPanelAt(rowOf('after'), -3) === false);

tui.close();
console.log('test-panel-wheel: ok');
