/* test-tui-activity.js: the activity line (spinner) is redrawn at most ~15 times a second; a burst of frames draws the
   first, a clear is always drawn, and the last text is drawn by the next frame after the pause */
import { loadFile, open } from 'std';
import { Tui } from '../lib/tui/tui.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-tui-activity: ${what}`);
};

const path = `${process.env.TMPDIR ?? '/tmp'}/phalanx-test-activity-${Date.now()}.out`;
const out = open(path, 'w');
const tui = new Tui({ status: () => 'status', out, mouse: false });
tui.start();

const count = word => {
  out.flush();
  return (loadFile(path).match(new RegExp(word, 'g')) ?? []).length;
};
const wait = ms => {
  const end = Date.now() + ms;
  while(Date.now() < end);
};

for(let i = 0; i < 20; i++) tui.setActivity(`frame-${i}-x`);
check('a burst of 20 frames draws only the first', count('frame-0-x') === 1 && count('frame-1\\d?-x') === 0 && count('frame-[1-9]-x') === 0);

wait(80);
tui.setActivity('later-x');
check('a frame after the pause is drawn', count('later-x') === 1);

tui.setActivity('');
tui.setActivity('again-x');
wait(80);
tui.setActivity('');
check('a clear is drawn at once, never dropped', count('again-x') === 0);

tui.close();
console.log('test-tui-activity: ok');
