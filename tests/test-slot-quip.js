/* test-slot-quip.js: a quip stays for its 4 s slot, whatever the phase does */
import { slotQuip, quip } from '../lib/tui/quips.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-slot-quip: ${what}`);
};

const next = slotQuip(7);
const first = next('sending', 0);
check('the phase of the slot start picks the line', first === quip('sending', 7));
for(const [p, t] of [['waiting', 300], ['headers', 700], ['streaming', 1500], ['tool-call', 3999]]) check(`stable in phase ${p}`, next(p, t) === first);
check('a new slot, a new line', next('streaming', 4000) === quip('streaming', 8));
check('stays again', next('tool-call', 5000) === quip('streaming', 8));
console.log('test-slot-quip: ok');
