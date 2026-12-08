/* shish in-process over WASI preview1 (lib/wasm-bridge.js).
 * A hand-made module always runs; the real shish.wasm only when
 * OLLAMA_REPL_SHISH_WASM names a preview1 build of it. */
import * as wasm from 'wasm';
import { readFileSync } from 'fs';
import { getenv } from 'std';
import { runWasi, runHarnessWasm } from '../lib/wasm-bridge.js';
import { parseConfirm, panePayload } from '../lib/agent/shell-ast.js';

let fails = 0;
const eq = (n, got, want) => JSON.stringify(got) === JSON.stringify(want) || (console.log(`FAIL ${n}: ${JSON.stringify(got)} != ${JSON.stringify(want)}`), fails++);
const hex = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));

/* echoes stdin, prints "hello\n", proc_exit(3) */
const hello = hex('0061736d0100000001100360047f7f7f7f017f60017f0060000002670316776173695f736e617073686f745f70726576696577310866645f7772697465000016776173695f736e617073686f745f70726576696577310766645f72656164000016776173695f736e617073686f745f70726576696577310970726f635f657869740001030201020503010001071302066d656d6f72790200065f737461727400030a5901570041e40041c80136020041e8004110360200410041e400410141f80010011a41e80041f800280200360200410141e400410141fc0010001a410041083602004104410636020041014100410141fc0010001a410310020b0b0c010041080b0668656c6c6f0a');
let r = runWasi(wasm, hello, { args: ['x'], stdin: 'abc' });
eq('bridge', [r.stdout, r.code], ['abchello\n', 3]);

const line = '{"harness":"confirm","ast":[{"kind":"list"}],"blocked":[{"command":"rm -rf /","reason":"recursive flag on root"}],"script":"echo hello; :"}';
const info = parseConfirm(line);
eq('contract', [info.script, info.blocked.length], ['echo hello; :', 1]);
eq('payload', panePayload(info, 'why'), { left: 'why', middle: { ast: [{ kind: 'list' }], blocked: [{ command: 'rm -rf /', reason: 'recursive flag on root' }] }, right: { script: 'echo hello; :' } });
for(const bad of ['nope', '{}', '{"harness":"confirm","ast":{},"blocked":[],"script":""}', '{"harness":"confirm","ast":[],"blocked":["rm"],"script":""}', '{"harness":"confirm","ast":[],"blocked":[]}'])
  eq('reject ' + bad.slice(0, 20), (() => { try { parseConfirm(bad); return 'accepted'; } catch(e) { return e.message.slice(0, 12); } })(), 'invalid conf');

const real = getenv('OLLAMA_REPL_SHISH_WASM');
if(real) {
  const bytes = new Uint8Array(readFileSync(real, null));
  r = runWasi(wasm, bytes, { args: ['shish', '-c', 'echo hello'] });
  eq('shish echo', [r.stdout, r.code], ['hello\n', 0]);

  let seen;
  r = await runHarnessWasm(wasm, bytes, 'echo hello; rm -rf /', async i => ((seen = i), true), parseConfirm);
  eq('shish y', [r.output, r.rejected, seen.script], ['hello\n', false, 'echo hello; :']);
  r = await runHarnessWasm(wasm, bytes, 'echo hello; rm -rf /', async () => false, parseConfirm);
  eq('shish n', [r.output, r.rejected], ['', true]);
} else console.log('skipped the real shish.wasm: set OLLAMA_REPL_SHISH_WASM');

if(fails) throw new Error(`${fails} failed`);
console.log('ok');
