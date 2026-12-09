/* test-rewrap.js: transcript rows wrapped again at another width (lib/tui/rewrap.js) */
import { rewrapRows, wrapLine } from '../lib/tui/rewrap.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-rewrap: ${what}`);
};
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check('wrapLine cuts at the width', same(wrapLine('abcdefgh', 3).map(plain), ['abc', 'def', 'gh']));
check('wrapLine keeps a short line', same(wrapLine('abc', 10), ['abc']));
check('wrapLine carries the SGR to the next row', same(wrapLine('\x1b[1mabcd', 2), ['\x1b[1mab\x1b[0m', '\x1b[1mcd\x1b[0m']));

/* "abcdefgh" was written at width 3: rows abc/def/gh, soft after the first two; then a hard line */
const h = { rows: ['abc', 'def', 'gh', 'next'], soft: [true, true, false, false], kinds: [0, 0, 0, 0], owner: [0, 0, 0, 0] };

const wide = rewrapRows(h, 20);
check('soft rows join at a wider width', same(wide.rows, ['abcdefgh', 'next']) && same(wide.soft, [false, false]));

const narrow = rewrapRows(wide, 4);
check('and wrap again at a narrower one', same(narrow.rows, ['abcd', 'efgh', 'next']) && same(narrow.soft, [true, false, false]));

const sgr = rewrapRows({ rows: ['\x1b[1mab\x1b[0m', '\x1b[1mcd\x1b[0m'], soft: [true, false], kinds: [0, 0], owner: [0, 0] }, 10);
check('the carried SGR and the reset in the middle go', same(sgr.rows, ['\x1b[1mabcd\x1b[0m']));

const kinds = rewrapRows({ rows: ['ab', 'cd'], soft: [true, false], kinds: [0, 1], owner: [0, 0] }, 10);
check('rows of different kinds are not joined', kinds.rows.length === 2 && same(kinds.kinds, [0, 1]));

const panel = rewrapRows({ rows: ['╭──╮', '│ab│'], soft: [false, false], kinds: [0, 0], owner: [7, 7] }, 3);
check('panel rows stay as they are', same(panel.rows, ['╭──╮', '│ab│']) && same(panel.owner, [7, 7]));

console.log('test-rewrap: ok');
