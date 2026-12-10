/* test-note-sink.js: note(), card() and waveNote() copy their plain text to the sink (the web Monitor's 'note' activity) */
import { note, card, waveNote, setNoteSink } from '../lib/look.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-note-sink: ${what}`);
};
const got = [];

setNoteSink((t, k) => got.push([t, k]));
note('hello', 'warn');
waveNote('brief done');
card('x', 'Title', ['a', 'b']);
setNoteSink(null);
note('silent');

check('note', got[0][0] === 'hello' && got[0][1] === 'warn');
check('wave', got[1][0] === 'brief done' && got[1][1] === 'wave');
check('card', got[2][0] === 'Title\n  - a\n  - b' && got[2][1] === 'card');
check('removed sink', got.length === 3);
console.log('test-note-sink: ok');
