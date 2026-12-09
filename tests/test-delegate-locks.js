/* test-delegate-locks.js: two write delegations never own the same file */
import { DelegateLocks, lockPath, overlaps } from '../lib/agent/delegate-locks.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-delegate-locks: ${what}`);
};

check('plain', lockPath('./lib//a.js') === 'lib/a.js');
check('glob owns its directory', lockPath('lib/*.js') === 'lib');
check('empty owns all', lockPath('') === '.');
check('dir owns below', overlaps('lib', 'lib/a.js') && !overlaps('lib', 'libx/a.js'));

const l = new DelegateLocks();
check('first claim', l.claim('a1', ['lib/x.js', 'doc/']) === null);
check('disjoint claim', l.claim('a2', ['tests/t.js']) === null);
const hit = l.claim('a3', ['doc/PLAN.md']);
check('overlap names the holder', hit?.id === 'a1' && hit.path === 'doc');
check('a refused claim holds nothing', l.list().length === 2);
check('no paths conflicts with any lock', l.claim('a4', []) !== null);
l.release('a1');
check('released path is free', l.claim('a3', ['doc/PLAN.md']) === null);
console.log('ok');
