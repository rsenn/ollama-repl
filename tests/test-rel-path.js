/* test-rel-path.js: absolute paths under the session directory are shown relative */
import { setDisplayRoot, setDisplayHome, relPaths, paintMarks } from '../lib/rel-path.js';

const check = (what, got, want) => {
  if(got !== want) throw new Error(`test-rel-path: ${what}: ${JSON.stringify(got)}`);
};

setDisplayHome('/home/me');
setDisplayRoot('/work/proj/', '/real/proj');
check('file', relPaths('cat /work/proj/lib/a.js /etc/x'), 'cat ./lib/a.js /etc/x');
check('root itself', relPaths('cd /work/proj'), 'cd .');
check('root with slash at end', relPaths('ls /work/proj/'), 'ls .');
check('other directory', relPaths('/work/proj2/a /work/projx'), '/work/proj2/a /work/projx');
check('nested in another path', relPaths('/mnt/work/proj/a'), '/mnt/work/proj/a');
check('second spelling', relPaths('at /real/proj/x.c:12'), 'at ./x.c:12');
check('in text', relPaths('Analyze the project at /work/proj, then (/work/proj/a)'), 'Analyze the project at ., then (./a)');
check('marked', relPaths('at /work/proj/lib/a.js and /work/proj, ok', true), 'at \uE000./lib/a.js\uE001 and \uE000.\uE001, ok');
check('paint', paintMarks(['at \uE000lib/a\uE001 x'], '<', '>')[0], 'at <lib/a> x');
check('paint, cut path', paintMarks(['at \uE000lib/', 'a.js\uE001 x'], '<', '>').join('|'), 'at <lib/>|<a.js> x');
check('home', relPaths('cat /home/me/Desktop/a.txt and /home/me'), 'cat ~/Desktop/a.txt and ~');
check('the cwd wins over home', relPaths('/work/proj/a'), './a');
check('another home', relPaths('/home/meow/a /x/home/me/a'), '/home/meow/a /x/home/me/a');
setDisplayRoot('/home/me/proj');
check('cwd under home', relPaths('/home/me/proj/lib/a.js /home/me/b'), './lib/a.js ~/b');
setDisplayRoot();
check('no root', relPaths('/work/proj/a'), '/work/proj/a');
console.log('ok');
