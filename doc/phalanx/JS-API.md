# shish in JS: the host API (draft)

Draft, 2026-12-09. Status: **specified, not built**, except where a row says "today". Extends
`SPEC.md` section 4.1 (the in-process ABI) with the JS side. Open questions are marked **open**.

## 1. Goal and layers

The harness (`repl.js`, `lib/agent/`) talks to the shell through one JS object and never sees
WASI, pointers or argv. The backend underneath is replaceable:

```
 harness (shell-ui, tool-requests, run-command)
        |  Shell API  (section 3)            one interface, same on qjsm / Bun / Node
 +------+------------------------------+
 | backend: 'reactor'  one instance, state persists        (specified)
 | backend: 'oneshot'  one instance per script, WASI argv  (today: lib/wasm-bridge.js)
 | backend: 'util'     stateless parse/format (shutil.wasm, emscripten) (exists in shish)
 | backend: 'process'  native shish subprocess, fd-0 protocol (today: lib/agent/shell-ast.js)
 +---------------------------------------+
```

Rule: the Shell API is the contract; a backend lacking a feature says so in `shell.caps` and the
call throws `ShellUnsupported`, never silently degrades.

## 2. What exists today (the starting point)

| Piece | Where | Shape |
|---|---|---|
| `shutil.wasm` + JS glue | shish `src/sh/sh_util_wasm.c` (`BUILD_SHUTIL_WASM`) | emscripten, `cwrap`-style C exports |
| WASI host, one script per instance | `lib/wasm-bridge.js` `runWasi`, `runHarnessWasm` | argv `--ast-harness -c`, fd-0 `y`/`n` |
| confirm line parser | `lib/agent/shell-contract.js` `parseConfirm` | strict v1 shape |
| subprocess path | `lib/agent/shell-ast.js` `runHarness`, `parseScript`, `spliceScript` | native `shish` |

`shutil.wasm` exports (all take NUL-terminated UTF-8, return malloc'd NUL-terminated or `0`):

| C export | Returns | Failure |
|---|---|---|
| `shutil_format(src)` | reformatted script | `0`; diagnostic text on stderr (`Module.printErr`) |
| `shutil_parse_ast(src, loc_mode)` | AST JSON text; `loc_mode` 0 loc, 1 range, 2 both | `0`, same |
| `shutil_free(p)` | frees a returned pointer | |

Gaps found in it, to fix on the shish side before the JS layer can rely on it:

1. **Syntax error is only a stderr string.** The API needs `{message, line, column}`. Proposal: a
   fourth export `shutil_error() -> char*` (JSON `{"message","line","column"}`, valid until the next
   call), so the JS side never parses stderr.
2. **Not reentrant**: `shutil_parse_ast` goes through the fixed MEMFS file `/tmp/.shutil-ast.json`.
   Fine for one thread; a Worker per instance is the rule (section 7). Writing to a `stralloc`
   directly would remove the file.
3. **No gate**: `shutil` has no `SHHARNESS`; `check()` (section 3.2) needs `sh_harness_scan` exported
   as `shutil_check(src, policy)`. Until then `check()` runs through the oneshot/process backend.
4. **No state, no run**: executing needs the reactor build (SPEC 4.1); `shutil` never calls `main`.
5. `-fwasm-exceptions` (legacy EH) applies to both builds: same engine requirement as SPEC section 4.

## 3. The Shell API

```js
import { openShell } from './lib/shish/index.js';

const sh = await openShell({ backend: 'auto' });   // 'reactor' | 'oneshot' | 'util' | 'process'
const r = await sh.run('ls /work | wc -l', { confirm: async info => ui.ask(info) });
r.stdout; r.code; r.rejected;
await sh.close();
```

### 3.1 openShell

```js
/* opens a shell backend.
 *
 *   string|Uint8Array|URL  opts.wasm     the .wasm (reactor/oneshot) or shutil.wasm (util)
 *   string                 opts.backend  'auto' picks the best one the host can run
 *   object                 opts.env      initial environment
 *   object                 opts.vfs      { '/work': { 'a.txt': 'text' | Uint8Array } }, see 3.5
 *   string                 opts.cwd      initial directory in the VFS, default '/work'
 *   object                 opts.policy   default policy, see 3.3
 *
 *   returns  Promise<Shell>
 */
```

`Shell` members: `caps`, `parse`, `format`, `check`, `run`, `session`, `fs`, `close`. `caps` is an
object `{ persistent, parse, format, check, run, fs, streaming, backend }` of booleans/strings.

### 3.2 parse, format, check (synchronous, pure, no execution)

```js
sh.parse(src, { loc: 'range' })   // -> { ast: Node[] }          throws ShellSyntaxError
sh.format(src, { indent: 2 })     // -> string                    throws ShellSyntaxError
sh.check(src, { policy })         // -> Verdict
```

```js
/* Verdict: what the gate decided about a script, before anything runs.
 *
 *   boolean  ok        true when nothing was blocked (script runs unchanged)
 *   Node[]   ast       top-level commands, same JSON as SPEC 5.1 (`range` = byte offsets)
 *   object[] blocked   { command, reason, rule?, range? } (rule and range from contract v2)
 *   string   script    what runs on approval: blocked commands replaced by `:`
 *   string   mode      'neutralise' | 'reject' (reject: script is null, no approval offered)
 *   number   version   contract version, 1 today
 */
```

`Verdict` is exactly what `parseConfirm` validates, plus `ok`; `parseConfirm` stays the strict
parser for the process backend and is reused by the others.

`ShellSyntaxError` extends `Error`: `{ message, line, column, source }`.

### 3.3 run

```js
const r = await sh.run(script, {
  policy,                     // overrides the default policy for this call
  confirm: async v => true,   // see below; absent = never run anything blocked
  stdin: '',                  // what fd 0 yields, then EOF
  env: {},                    // extra variables for this call
  cwd: '/work',               // reactor: persists, see session
  timeoutMs: 60000,
  signal,                     // AbortSignal
  onStdout: chunk => {},      // streaming, bytes as Uint8Array; omit to just collect
  onStderr: chunk => {},
});
```

```js
/* RunResult
 *
 *   number   code       exit status, 0 ok; 124 timeout, 130 aborted
 *   string   stdout     collected output (utf-8, lossy); '' if streamed via onStdout
 *   string   stderr
 *   boolean  rejected   the gate blocked something and `confirm` said no (nothing ran)
 *   Verdict  verdict    always present: what the gate saw, also when nothing was blocked
 */
```

Flow, identical on every backend:

```
check(script, policy)
  |- syntax error        -> throws ShellSyntaxError (nothing ran)
  |- blocked, mode reject-> RunResult { rejected: true, code: 1 }
  |- blocked             -> await confirm(verdict); false -> { rejected: true, code: 1 }
  '- run verdict.script   -> RunResult
```

How the backends do it:

| Backend | check | confirm | run |
|---|---|---|---|
| reactor | `phalanx_run` in check-only mode | import `phalanx.confirm`, synchronous (see 3.4) | `phalanx_run` |
| oneshot | run 1 with stdin `n\n` | between run 1 and run 2 (`runHarnessWasm`) | run 2 with `y\n`; state is lost |
| process | same two runs, a subprocess each | same | same |
| util | `shutil_check` once it exists | n/a | `ShellUnsupported` |

**Policy shape** is the object form of the policy file of SPEC 6.1:
`{ mode, command: string[], syntax: string[], redirectTo: string[], deny: string[] }`;
`policy: 'default'` is today's one rule (recursive `rm` on root). It is serialised to the file text for
the C side; the JS object is the source of truth.

### 3.4 confirm is async in JS, sync in C

`phalanx.confirm(json_ptr, json_len) -> i32` is called by C in the middle of `phalanx_run`, so it
cannot await. Two ways, **open**:

| Option | How | Cost |
|---|---|---|
| A. two-phase (recommended) | `run` = `check` (pure call), JS awaits `confirm`, then calls `phalanx_run` on the neutralised script. The C callback is never needed | an AST walk twice (cheap); the C import stays a spec item for hosts without async |
| B. real callback | `phalanx.confirm` answers synchronously from a precomputed decision; or JSPI / Asyncify to suspend the instance | needs JSPI (Bun/JSC: unclear) or a link-time cost |

A is what `runHarnessWasm` already does, just without the pipe. The API above is written so that
B can replace A later without a change for callers.

### 3.5 fs: what the shell can reach

The VFS bounds what an allowed command can touch (SPEC L2). The host owns it:

```js
sh.fs.write('/work/a.txt', 'hi');            // string | Uint8Array
sh.fs.read('/work/out.txt');                 // -> Uint8Array, throws ENOENT
sh.fs.readText(path);  sh.fs.list('/work');  // -> [{name, type:'file'|'dir', size}]
sh.fs.mount('/work', { dir: realPath, mode: 'ro' | 'rw' });   // preopen of a host directory (WASI)
```

- `opts.vfs` seeds an in-memory tree; `mount` maps a real directory (WASI preopen, needs the host
  to implement `path_open`/`fd_readdir` etc. beyond today's 28 imports in `wasm-bridge.js`: today
  only fds 0-2 exist). **Open**: memory-only first, mounts after.
- Paths outside any mount do not exist for the shell (`ENOENT`, not `EACCES`).
- After `run`, a harness reads results with `fs.read`; it does not need the shell to `cat` them.

### 3.6 session (persistent state, reactor only)

```js
const s = sh.session();         // one reactor instance = one session
await s.run('FOO=1; cd /work/sub');
await s.run('echo $FOO; pwd');  // -> '1\n/work/sub\n'
s.env;   s.cwd;                 // read-only snapshots (exports: phalanx_getenv, phalanx_cwd)
s.close();
```

`sh.run(...)` is `sh.session().run(...)` on a throwaway session for oneshot/process backends and on
the default session for reactor. A `session` on a non-persistent backend is `ShellUnsupported`
(`caps.persistent === false`).

## 4. Errors

| Class | When | Fields |
|---|---|---|
| `ShellSyntaxError` | parse/format/run on invalid script | `message, line, column, source` |
| `ShellUnsupported` | feature missing in the backend | `feature, backend` |
| `ShellTimeout`, `ShellAborted` | `timeoutMs`, `signal` | `partial: RunResult` (what was collected) |
| `ShellTrap` | the wasm instance trapped (unreachable, OOM) | `message`; the session is dead, `close()` |
| `ShellContractError` | confirm line not v1/v2 shaped | what `parseConfirm` throws today |

A non-zero exit status is **not** an error: it is `RunResult.code`.

## 5. Memory and string convention (C side)

- Strings in: copied into wasm memory as UTF-8 plus NUL (`shutil`) or as `(ptr, len)` (reactor,
  `phalanx_run`): the length form is the rule for new exports, no NUL scanning (diet-coding).
- Strings out: a returned pointer is owned by the caller and released with `shutil_free`; the JS
  wrapper does `decode, free` in one place and never leaks a pointer to callers.
- A `0` return means failure and `shutil_error()` explains (gap 1).
- All JS-visible values are copies: `Verdict`, `RunResult`, `ast` hold no wasm memory.

## 6. Mapping onto today's phalanx code

| Today | Becomes |
|---|---|
| `runHarnessWasm(wa, bytes, script, confirm, parse)` | `openShell({backend:'oneshot'}).run(script, {confirm})` |
| `runHarness(script, {confirm})` of `shell-ast.js` | `openShell({backend:'process'}).run(...)` |
| `parseScript`, `spliceScript` | `sh.parse`, and splice as a helper over `Verdict.ast` ranges (`sh_splice` export, SPEC 4.1) |
| `parseConfirm`, `panePayload`, `astDetail` | unchanged, they take a `Verdict` |
| `harnessAvailable`, `setHarnessCommand` | `openShell({backend:'process', argv0})` and `caps` |
| `run-command.js` subprocess run of non-shish commands | stays; this API is the shish path only |

Step order (each testable alone, tests go in `tests/test-shell-api.js`):

1. `lib/shish/index.js`: `openShell` with the oneshot and process backends behind the interface
   (pure refactor of existing code; the existing tests keep passing).
2. `util` backend: load `shutil.wasm`, `parse`/`format`, `ShellSyntaxError` (needs shish gap 1).
3. `check` as a pure call (shish gap 3), run flow of 3.3 option A.
4. Reactor build (`phalanx_run`, `_initialize`), `session`, `fs` in memory.
5. Mounts, streaming, `phalanx.confirm` (option B) if wanted.

## 7. Runtimes and threading

- One `Shell` = one wasm instance = not thread-safe; use one per Worker. `run` calls on one
  session queue (a `run` while another runs waits), they never interleave.
- `run` is synchronous inside wasm; the `Promise` is there for `confirm`, `signal` and streaming.
  A long script blocks the host's event loop unless the shell lives in a Worker: for the TUI that is
  the rule (**open**: `openShell({worker: true})` hides the Worker behind the same API, results by
  `postMessage`; `onStdout` then streams for real, `timeoutMs`/`signal` can actually interrupt).
- Loading: `opts.wasm` as `Uint8Array` works everywhere; a path or URL is read by the host
  (`fs` on qjsm/Node/Bun, `fetch` in a browser). The WebAssembly API is taken from the global,
  or from `import * as wasm from 'wasm'` on qjsm (the `wa` argument of `runWasi` stays an
  internal detail).
- The legacy-EH requirement of the wasm (SPEC section 4) is checked at `openShell`: a rejected
  `WebAssembly.compile` becomes `ShellUnsupported('legacy-eh')`, not a raw `CompileError`.

## 8. Browser host (draft)

Goal: the harness runs in a web page (own page with xterm.js; not inside webassembly.sh, see the
note at the end). Same Shell API; what changes is the host around it.

### 8.1 What a browser has and lacks

| Need | Browser | Consequence |
|---|---|---|
| terminal | xterm.js | `Terminal` interface below |
| subprocess, `popen`, `std`/`os` | none | only `oneshot`/`reactor`/`util` backends; `process` is `ShellUnsupported` |
| raw TCP/UDP | none | no SOCKS, no lws; only `fetch`/WebSocket |
| filesystem | none | the VFS of 3.5 is the only filesystem; persistence via IndexedDB (**open**) |
| blocking | main thread must not block | the shell lives in a Worker (section 7) |

### 8.2 Terminal interface

The TUI stops touching `std`/`os` for the terminal and takes this object (the Bun port needs the same):

```js
/* Terminal: bytes in, bytes out, size; implemented per host.
 *
 *   (fn) onData(cb)    key bytes as a string, as xterm.js gives them
 *   (fn) onResize(cb)  cb({ cols, rows })
 *   (fn) write(s)      ANSI output
 *   number cols, rows  current size
 *   (fn) dispose()
 */
const term = xtermTerminal(new Terminal());   // browser: wraps xterm.js
const term = ttyTerminal(process.stdin, process.stdout);   // Bun/Node
const term = qjsTerminal(std, os);            // qjsm today
```

- Raw mode is implied: the TUI owns line editing (`LineEditor`); xterm.js sends every key.
- No SIGWINCH: `onResize` replaces it; `Tui#resize` (TODO "TUI resize") is the one consumer.
- The shell's own stdio is not the terminal: `run` collects or streams to the pane, the TUI writes
  to `term`. No PTY is emulated for shish (no `isatty`, no raw mode inside the script).

### 8.3 LLM transport

`fetch`-based `LLMClient` transport (planned in `doc/port-to-bun.md`), plus:

| Case | Needs |
|---|---|
| local Ollama | `OLLAMA_ORIGINS` allows the page origin (CORS) |
| hosted API | a small relay that holds the key; a key in the page is not acceptable |

No SOCKS in the browser; a relay is the only route to a proxy.

### 8.4 Loading and packaging

- `.wasm` fetched with `fetch` and compiled with `WebAssembly.compileStreaming`; cache in the
  Cache API. The legacy-EH check of section 7 reports `ShellUnsupported('legacy-eh')` on engines
  that reject it.
- The harness JS is bundled (no `std`/`os` imports after the Bun port, step 1 of its plan).
- Entry: `index.html` with xterm.js, a Worker that owns the `Shell`, and the TUI on the main thread
  talking to it by `postMessage`.

### 8.5 Not inside webassembly.sh

webassembly.sh (Wasmer SDK) runs wasm commands; it has no hook to run our JS TUI and no
confirmed browser sockets for the LLM call. Running there needs QuickJS as wasm plus the harness
bundle plus a network path that is unconfirmed, and `shish.wasm` as a WASIX or WASI package its
engine accepts (legacy EH unchecked). Out of scope until the Wasmer browser SDK's networking is
confirmed from its source.

### 8.6 Two wasm modules: quickjs.wasm and shish.wasm

Alternative to 8.4: the harness is not page JS but runs unchanged in QuickJS compiled to wasm
(`quickjs.wasm`, wasm32-wasip1), next to `shish.wasm`. Both live in one Worker; the host JS between
them owns one VFS and one terminal bridge. Specified, not built; unchecked parts are marked.

```
 main thread                       Worker
 +-------------+  SAB rings    +----------------------------------------------+
 | xterm.js    |<------------->| host JS: VFS + fd table per instance         |
 | fetch, UI   |  postMessage  |   +- quickjs.wasm  (harness; WASI + phalanx) |
 +-------------+               |   +- shish.wasm    (reactor; WASI)           |
                               +----------------------------------------------+
```

**Linking.** A wasm module cannot call another; the host does.

- `quickjs.wasm` has one import: `phalanx.host_call(op, in_ptr, in_len, out_ptr, out_cap) -> i32`,
  JSON in and out, `(ptr, len)` strings as in section 5.
- A small C module in `quickjs.wasm` exposes it as `import * as shell from 'phalanx'`, with the
  Shell API of section 3 (`parse`, `check`, `run`, `session`, `fs`).
- The host answers `shell.run` by calling the `shish.wasm` export synchronously in the same Worker:
  no async glue. One `shish.wasm` reactor instance per session, one `quickjs.wasm` for the harness.

**One VFS for both.** The host keeps one in-memory tree and implements the WASI file imports once;
each instance gets its own fd table over it.

| Imports to add (today `wasm-bridge.js` has fds 0-2 only) |
|---|
| `path_open`, `fd_read`, `fd_write`, `fd_seek`, `fd_readdir`, `path_create_directory`, `path_unlink_file`, `path_rename`, `fd_filestat_get`, `path_filestat_get`, `fd_prestat_get`, `fd_prestat_dir_name`, clock, random |

- The harness file tools (`std.open`) and shish (`cat`, redirections) see the same files; `sh.fs`
  of 3.5 is a host call on that tree. Preopen `/work` read-write; nothing else exists.
- Persistence later: OPFS sync access handles (Worker only), else IndexedDB. **Open**.

**Terminal.** xterm.js stays on the main thread (DOM). Keys go into a SharedArrayBuffer ring, ANSI
comes out by ring or `postMessage`. No PTY is emulated:

- fd 0 reads the key ring; fd 1 and 2 write the output ring.
- `os.ttyGetWinSize`, `os.ttySetRaw` and the resize event become host calls (WASI has no termios;
  the `quickjs-libc` parts missing under wasi-sdk are **unchecked**, patch list to be made).
- Resize: the main thread writes the size into the shared buffer and wakes the Worker.
- Raw is the default (xterm sends raw bytes, the TUI edits its own line); cooked-mode echo only if
  something other than the TUI reads stdin.

**Event loop and blocking.** The QuickJS loop blocks in `poll`, which suits a Worker.

| Option | How | Cost |
|---|---|---|
| A. Worker + SAB (recommended) | `poll_oneoff` on fd 0 and timers = `Atomics.wait(ring, ..., timeout)` | page must be cross-origin isolated (COOP/COEP); GitHub Pages cannot set the headers, a service-worker shim can |
| B. asyncify or JSPI | imports return promises | asyncify costs size and speed; JSPI support per browser **unchecked** |

**Network.** `fetch` cannot be awaited inside the Worker's wasm: the main thread (or a second Worker)
runs it and pushes chunks into a ring; the harness reads them with `host_call('net.read')` or a
pseudo-fd, so streaming LLM responses work and the read-handler loop stays. Relay rule of 8.3 applies.

**What the harness drops** (steps 1-3 of `doc/port-to-bun.md`): `lws.so`, `sockets`, `textcode`,
`os.exec`/`popen`; terminal through the `Terminal` interface of 8.2, LLM through the `fetch` transport.

**Not reused from Wasmer** (checked in the 0.x branch of wasmer-sdk, 2026-12-09, README and a few
sources only): `@wasmer/wasm-terminal` sends every key to its own shell line editor and gives
processes no raw stdin, so it cannot host our TUI; `@wasmer/wasmfs` is memfs plus device files for
the old `@wasmer/wasi` host, last changed 2020. Use xterm.js directly and our own VFS.

### 8.7 Build order

After steps 1-4 of section 6:

1. Host JS: VFS plus the WASI file imports; a test runs `shish.wasm` against it (extends `wasm-bridge.js`).
2. `Terminal` interface in the TUI, `xtermTerminal` (8.2).
3. `phalanx` C module and `quickjs.wasm` build; a page that boots a bare QuickJS REPL on xterm.js.
   This shows the two unchecked parts (missing `os` pieces, cross-origin isolation) early.
4. `shell.run` through `host_call`, then the harness bundle.
5. `fetch` transport and ring, then OPFS persistence.

Without 8.6 (harness as page JS, 8.4) steps 1-2 and the `fetch` transport are enough.

## 9. Open questions

1. Confirm: two-phase (A) only, or also the callback (B)? Recommendation: A.
2. Worker by default for the TUI? Recommendation: yes once streaming matters.
3. VFS: in-memory only for the demo, mounts later? Recommendation: yes.
4. Contract v2 fields (`rule`, `range`, `mode`) in `Verdict` from the start, so callers do not
   change when shish ships `--contract 2`? Recommendation: yes, optional keys.
5. Where does the `Shell` object live in the harness: `lib/shish/` (new) or `lib/agent/`?
   Recommendation: `lib/shish/`, `lib/agent/shell-*.js` keep the contract helpers.
6. Persistence of the in-browser VFS (IndexedDB) or session-only?
   Recommendation: session-only for the demo.
7. quickjs.wasm (8.6) or harness as page JS (8.4) for the first browser demo?
   Recommendation: page JS first (fewer unchecked parts), quickjs.wasm when the harness must stay unchanged.
