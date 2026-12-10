/* test-rel-path.js: absolute paths under the session directory are shown relative */
import { setDisplayRoot, relPaths, paintMarks } from '../lib/rel-path.js';

const check = (what, got, want) => {
  if(got !== want) throw new Error(`test-rel-path: ${what}: ${JSON.stringify(got)}`);
};

setDisplayRoot('/work/proj/', '/real/proj');
check('file', relPaths('cat /work/proj/lib/a.js /etc/x'), 'cat lib/a.js /etc/x');
check('root itself', relPaths('cd /work/proj'), 'cd .');
check('root with slash at end', relPaths('ls /work/proj/'), 'ls .');
check('other directory', relPaths('/work/proj2/a /work/projx'), '/work/proj2/a /work/projx');
check('nested in another path', relPaths('/mnt/work/proj/a'), '/mnt/work/proj/a');
check('second spelling', relPaths('at /real/proj/x.c:12'), 'at x.c:12');
check('in text', relPaths('Analyze the project at /work/proj, then (/work/proj/a)'), 'Analyze the project at ., then (a)');
check('marked', relPaths('at /work/proj/lib/a.js and /work/proj, ok', true), 'at \uE000lib/a.js\uE001 and \uE000.\uE001, ok');
check('paint', paintMarks(['at \uE000lib/a\uE001 x'], '<', '>')[0], 'at <lib/a> x');
check('paint, cut path', paintMarks(['at \uE000lib/', 'a.js\uE001 x'], '<', '>').join('|'), 'at <lib/>|<a.js> x');
setDisplayRoot();
check('no root', relPaths('/work/proj/a'), '/work/proj/a');
console.log('ok');
