/* test-brief-list.js: listFiles returns every file of a big tree, whole (no truncation marker, no stderr, no cut paths) */
import { getenv, setenv } from 'std';
import { runCommand } from '../lib/run-command.js';

const base = `${getenv('TMPDIR') || '/tmp'}/test-brief-list-${Date.now()}`;
setenv('XDG_CONFIG_HOME', `${base}/cfg`);
const { listFiles } = await import('../lib/project/project-brief.js');

const check = (what, ok) => {
  if(!ok) throw new Error(`test-brief-list: ${what}`);
};

const root = `${base}/tree`;
await runCommand(`mkdir -p '${root}' && cd '${root}' && for d in 0 1 2 3 4 5 6 7 8 9; do mkdir -p long-directory-name-$d/sub; for i in $(seq 1 150); do : > long-directory-name-$d/sub/file-with-a-long-name-$i.txt; done; done`);

const paths = await listFiles(root);
check('all 1500 files, not a 32 KB cut', paths.length === 1500);
check('no junk lines', paths.every(p => /^long-directory-name-\d\/sub\/file-with-a-long-name-\d+\.txt$/.test(p)));

await runCommand(`rm -rf '${base}'`);
console.log('test-brief-list: ok');
