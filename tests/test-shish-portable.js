/* one script for qjsm and Bun: `shish -c 'echo hello'` and shish's confirm round trip.
 *
 *   qjsm tests/test-shish-portable.js     shish subprocess (native build)
 *   bun tests/test-shish-portable.js      shish.wasm in-process (lib/wasm-bridge.js)
 *
 * Why two paths: shish.wasm needs WebAssembly exception handling, which
 * the wasm module of qjsm (wasm3, WAMR) does not have; Bun runs it.
 * Binaries: OLLAMA_REPL_SHISH_WASM (default ~/Sources/shish/build/wasi/shish.wasm)
 * for Bun, OLLAMA_REPL_SHISH (default ~/Sources/shish/build/harness-on/shish,
 * built with BUILD_AST_HARNESS=ON) for qjsm. A missing binary is a skip, exit 0.
 * qjsm also defines a Bun global (qjs-lws), so the engine is told by a native WebAssembly.
 * The blocked script is `rm -rf /`: the wasm has no filesystem; the subprocess runs
 * under bwrap with the root read-only, and without bwrap only `echo hello` is run.
 */
const native = typeof WebAssembly !== 'undefined';
const env = globalThis.process?.env ?? {};
const fs = await import('fs');
const { parseConfirm } = await import('../lib/agent/shell-contract.js');

const fail = msg => {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
};
const skip = what => {
  console.log(`skipped: no ${what} (set OLLAMA_REPL_SHISH_WASM / OLLAMA_REPL_SHISH)`);
  process.exit(0);
};

/* run(script, confirm) -> { output, rejected }, one implementation per engine */
let run;
let blockedTest = true;

if(native) {
  const path = env.OLLAMA_REPL_SHISH_WASM || `${env.HOME}/Sources/shish/build/wasi/shish.wasm`;
  if(!fs.existsSync(path)) skip(`shish.wasm at ${path}`);

  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  const { runHarnessWasm } = await import('../lib/wasm-bridge.js');

  run = (script, confirm) => runHarnessWasm(WebAssembly, bytes, script, confirm, parseConfirm);
} else {
  const path = env.OLLAMA_REPL_SHISH || `${env.HOME}/Sources/shish/build/harness-on/shish`;
  if(!fs.existsSync(path)) skip(`shish at ${path}`);

  const { runHarness, setHarnessCommand } = await import('../lib/agent/shell-ast.js');
  let command = path;

  if(fs.existsSync('/usr/bin/bwrap')) {
    command = `${env.TMPDIR || '/tmp'}/test-shish-portable-${Date.now()}.sh`;
    fs.writeFileSync(command, `#!/bin/sh\nexec bwrap --ro-bind / / --dev /dev ${path} "$@"\n`);
    fs.chmodSync(command, 0o755);
  } else blockedTest = false;

  setHarnessCommand(command);
  run = (script, confirm) => runHarness(script, { confirm });
}

const r = await run('echo hello', async () => fail('asked about an unblocked script'));

console.log(r.output.trimEnd());
if(r.output !== 'hello\n') fail(`echo hello gave ${JSON.stringify(r.output)}`);

/* a blocked script: n must run nothing (y is covered by test-shell-ast.js) */
if(blockedTest) {
  let seen;
  const n = await run('echo hello; rm -rf /', async info => ((seen = info), false));

  if(!n.rejected || n.output.includes('hello')) fail(`n: ${JSON.stringify(n)}`);
  if(seen?.script !== 'echo hello; :' || seen.blocked[0].command !== 'rm -rf /') fail(`contract: ${JSON.stringify(seen)}`);
}
