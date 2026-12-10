/* test-tui-repaint.js: the transcript is repainted by changed rows only, and a row is never blanked before it is
   written (Tui#drawHistory, ARCHITECTURE "Repaint rule") */
import { loadFile, open } from 'std';
import { Tui } from '../lib/tui/tui.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-tui-repaint: ${what}`);
};

const path = `${process.env.TMPDIR ?? '/tmp'}/phalanx-test-repaint-${Date.now()}.out`;
const out = open(path, 'w');
const tui = new Tui({ status: () => 'status', out, mouse: false });
tui.start();

let seen = 0;
const fresh = () => {
  out.flush();
  const all = loadFile(path);
  const s = all.slice(seen);
  seen = all.length;
  return s;
};

tui.write('alpha\nbeta\n');
tui.writeVerbose('only verbose\n');
tui.write('gamma\n');
fresh();

tui.setVerbose(true);
let s = fresh();
check('after a write the first paint writes every row', s.includes('alpha') && s.includes('only verbose'));

tui.setVerbose(false);
s = fresh();
check('a view change writes the rows that moved', s.includes('gamma'));
check('no row is blanked before it is written', !/\x1b\[2K/.test(s));
check('the rows above the change are not written again', !s.includes('alpha') && !s.includes('beta'));

/* a live panel: only its changed row goes out */
const sleep = ms => new Promise(r => setTimeout(r, ms));
tui.write('before\n');
const id = tui.openPanel('╭ box\n│ one\n│ two\n╰', 0);
tui.write('after\n');
tui.updatePanel(id, '╭ box\n│ one\n│ two\n╰'); /* the panel's own line form, as every later update */
tui.setVerbose(true);
tui.setVerbose(false);
await sleep(150);
fresh();
tui.updatePanel(id, '╭ box\n│ one\n│ TWO\n╰');
await sleep(150);
s = fresh();
check('the changed row is written', s.includes('TWO'));
check('the unchanged rows are not', !/alpha|beta|gamma|before|after|one|box/.test(s));
tui.updatePanel(id, '╭ box\n│ one\n│ TWO\n╰');
await sleep(150);
check('the same panel again writes nothing', fresh() === '');

tui.write('delta\n');
fresh();
tui.setVerbose(true);
s = fresh();
check('a write drops the cache: everything is painted again', s.includes('alpha') && s.includes('delta'));

/* with a pane the terminal never scrolls: the transcript columns are drawn again, the pane's cells stay */
check('the test terminal is wide enough for a pane', tui.cols >= 80);
tui.setPane(() => ['PANE-ONE', 'PANE-TWO']);
fresh();
for(let i = 0; i < tui.rows + 3; i++) tui.write(`line ${i}\n`);
fresh();
tui.write(`line ${tui.rows + 3}\n`); /* at the bottom: this one scrolls */
s = fresh();
check('a scroll with a pane sends no newline for the terminal to scroll', !/\r\n/.test(s));
check('the rows are padded, not erased to their end', !/\x1b\[K/.test(s));
check('the pane is not written again by a scroll', !s.includes('PANE-'));
check('the newest line is on screen', s.includes(`line ${tui.rows + 3}`));

tui.close();
console.log('test-tui-repaint: ok');
