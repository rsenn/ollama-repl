# One browser WASI host for shish, QuickJS and phalanx

Collected 2026-12-09 from the shish session (`~/Sources/shish/doc/wasm.md`, `TODO.md` section 22) and the
quickjs session (`~/Sources/quickjs/WASI.md`), each asked directly, plus `JS-API.md` 8.6 of this repository.
Status of everything below: **nothing is built**. Sections 1-3 are what the sessions said; section 4 is a
proposal of the phalanx session, **agreed by the shish and quickjs sessions on 2026-12-09** (section 6); the
user's decisions are still open (section 5).

## 1. Status

| Item | Owner | State |
|---|---|---|
| `wasi-host.js` (browser WASI host, VFS, line discipline) | undecided: shish repo planned (`web/wasi-host.js`), quickjs plan says "copy or depend" | not started, no file exists anywhere |
| `shish-web.wasm` (`-DWASI_TTY=ON`) | shish | designed; needs `build/wasi` (`cfg-wasi`) first |
| `qjs-web.wasm` (`-DWASI_TTY=ON`) | quickjs | planned; `build/wasm32-unknown-wasi/qjs.wasm` (2.7 MB, Debug, wasi-sdk) exists and starts the real `repl.js` under `node:wasi`, spins at stdin EOF |
| harness in `quickjs.wasm` + `shish.wasm` in one Worker | phalanx | `JS-API.md` 8.6, no code |
| `phalanx.host_call` import, shell API on the QuickJS side | phalanx | not designed beyond 8.6 |

**The two sessions converged without talking.** Both wrote the same plan on 2026-12-09 (quickjs modelled its
plan on shish's text). Each says it has had no contact with the other and no agreement exists. What is
"common" is the same design written twice, plus an open question each: who owns the file.

## 2. What both sessions decided (identical)

| Topic | Decision |
|---|---|
| toolchain | clang/wasi-sdk to WASI; **no Emscripten glue, no xterm-pty** |
| host | hand-written ESM `wasi-host.js`, no DOM, no build step, no run-time npm dependency, well under 1000 lines, implements only the imports the module uses |
| tty flavour | separate build (`-DWASI_TTY=ON`): a wasm import cannot be optional, so the default `*.wasm` keeps "preview1 only" and runs on wasmtime, Node, Wasmer |
| termios | `tcgetattr`/`tcsetattr` are imports; struct = iflag, oflag, cflag, lflag, `cc[]`; the host needs the real flags for its line discipline |
| line discipline | in the host (about 100 lines): `ICANON`, `ECHO`, `ISIG`, `ICRNL`, `OPOST`; raw mode passes bytes through |
| blocking | module in a Worker; `fd_read` and `poll_oneoff` (fd 0, clocks) block in `Atomics.wait` on a SharedArrayBuffer ring that xterm.js `onData` fills; no asyncify |
| isolation | page must be cross-origin isolated; GitHub Pages cannot set COOP/COEP, so a `coi-serviceworker` shim; the page says so and stops otherwise |
| interrupt | main thread sets a shared flag; the program polls an import `*.interrupted() -> i32` |
| VFS | in memory, in the host; one preopen `/`; `HOME`, `PWD`, `COLUMNS`, `LINES` through `environ`; persistence (IndexedDB/OPFS) postponed |
| fd 0-2 | `fd_fdstat_get` = character device (filetype 2); `fd_filestat_get` one common `dev` for 0-2 (shish's `term_init` needs it) |
| page | `web/term.html`, `term.js`, a worker file, `wasi-host.js`; published through the `rsenn` site generator, never edited on `gh-pages` |

## 3. Where they differ or are open

| # | Point | shish | quickjs | phalanx (JS-API.md 8.6) |
|---|---|---|---|---|
| 1 | owner and location of `wasi-host.js` | shish `web/`, "shared with phalanx" | undecided: copy here or use shish's | undecided |
| 2 | import namespace | `shish_tty.*` | `qjs_tty.*` | `phalanx.host_call` (not tty) |
| 3 | resize | in-band `ESC [ 8 ; R ; C t` (decided) | in-band or `qjs_tty.winsize` import (undecided) | in-band assumed |
| 4 | interrupt hook | `shish_tty.interrupted()` polled at command and loop boundaries (location in `src/eval/` open) | `qjs_tty.interrupted()` from a `JS_SetInterruptHandler` hook | not specified |
| 5 | instances per Worker | one (`shish-web.wasm`) | one (`qjs-web.wasm`) | **two** (QuickJS + shish) sharing one VFS, synchronous calls |
| 6 | host test runtime | **Bun** (no Node-only API such as `node:wasi`; Bun 1.4.2 installed) | **Node** (`tests/web-run.mjs` on `node:wasi`, `tests/web-tty.js`) | not specified |
| 7 | fallback without cross-origin isolation | none (no-SAB fallback not planned) | Emscripten line-eval `qjs.html` stays (no editing, no history) | not specified |
| 8 | exception-handling form | unchecked (`wasm-objdump`); Bun's JavaScriptCore acceptance unchecked | unchecked | shish needs it; QuickJS probably not (unverified) |
| 9 | host API (exports, instantiate, shared VFS, streaming) | not decided | not decided; "tell me yours and I will adapt" | sketch in 8.6 only |
| 10 | termios struct byte layout, import signatures | open | open | open |
| 11 | ring layout | not designed | not designed | not designed |

Facts about the QuickJS side that matter to the host (from the quickjs session):

- Build: `~/Sources/quickjs`, `source cfg.sh; cfg-wasi; cmake --build build/wasm32-unknown-wasi`; toolchain
  `/opt/cmake-toolchains/wasi-sdk.cmake`, CFLAGS `-w -D_WASI_EMULATED_SIGNAL`, GLFW/IMGUI/NANOVG/NET/FFI off;
  `WASI`, `CONFIG_WORKER` and `CONFIG_DLFCN` default off. Imports of `qjs.wasm` not listed yet.
- No qjs-modules piece is linked into `qjs.wasm`; "qjsm in the browser, all statically linked" is an
  investigation entry only (`qjs-modules/TODO.md`). The harness uses `lws.so`, `sockets`, `textcode`,
  so a harness-in-QuickJS build needs the Bun-port work first (`doc/port-to-bun.md`).
- Terminal use in `quickjs-libc.c`: `isatty`, `ioctl(TIOCGWINSZ)` (line 1930), `tcgetattr`/`tcsetattr` in
  `os.ttySetRaw` (1947-1973), `poll()` in `js_os_poll` (2700), `JS_SetInterruptHandler` (937).
- Expected missing under WASI (read from source, not run): `popen`, `fork`, `exec`, sockets, `dlfcn`, `Worker`,
  signals.
- Emscripten could not carry the real REPL: asyncify cannot unwind `JS_CallInternal()`'s `alloca()`; that is why
  the line-eval page exists and why the WASI route was chosen.
- Known fault: the real `repl.js` spins at stdin EOF when stdin is not a tty (their task 1).

Facts about the shish side (from the shish session): the tty imports are `shish_tty.tcgetattr`,
`shish_tty.tcsetattr`, `shish_tty.interrupted() -> i32`, belong only to `shish-web.wasm`
(`src/wasi/wasi_tty.c`); `term_init()` needs char-device fds, one `dev`, a working `tcgetattr`; the host
writes the resize report into fd 0 before the first read and on every resize and `term_escape` parses it.
The tasks are `TODO.md` section 22 "Web demo", 1-9; task 9 is the phalanx switch.

## 4. Proposal (phalanx session; agreed by shish and quickjs, see section 6)

Three consumers (shish demo, QuickJS REPL demo, phalanx harness) want one host. Needed to make that work:

### 4.1 One tty import module

Use one name, `wasi_tty`, for every flavour, so the host has one implementation (no `shish_tty`, `qjs_tty`):

| Import | Signature | Meaning |
|---|---|---|
| `wasi_tty.tcgetattr` | `(fd:i32, ptr:i32) -> errno:i32` | writes the 48-byte struct below; `ENOTTY` (WASI errno 59) if fd is not fd 0-2 |
| `wasi_tty.tcsetattr` | `(fd:i32, action:i32, ptr:i32) -> errno:i32` | reads it; `action` 0 now, 1 drain, 2 flush as in `wasi_compat.h` |
| `wasi_tty.interrupted` | `() -> i32` | 1 and clears the flag when an interrupt is pending, else 0 |

```
termios (little endian, 48 bytes):  u32 iflag, u32 oflag, u32 cflag, u32 lflag, u8 cc[32]
flag bit values = Linux values, as the stubs in shish's src/wasi/wasi_compat.h (ICANON 2, ECHO 8, ISIG 1, ICRNL 0x100, OPOST 1;
VMIN 6, VTIME 5, VINTR 0, VEOF 4)
```

Resize stays in-band (`ESC [ 8 ; ROWS ; COLS t` into fd 0, before the first read and on each resize): it
wakes a blocked `poll`, needs no import, and is what shish already decided; QuickJS then needs no
`winsize` import. The phalanx-only import `phalanx.host_call` (JS-API.md 8.6) is a second, separate namespace
that a harness build adds; the groups compose (a build declares only the groups it uses).

### 4.2 Interrupt, one rule for both

A program that sits in raw mode (the QuickJS REPL, shish's editor) sees Ctrl-C as byte 0x03, and while it
computes it cannot read it. So the main thread does: push every byte into the ring; if the Worker is not
waiting (a `waiting` word in the shared buffer, set by the host around each `Atomics.wait`) and the byte is 0x03,
also set the `interrupt` word. `wasi_tty.interrupted()` reads and clears it. With `ISIG` set (cooked mode)
the host turns 0x03 into the flag and drops the byte, like a real tty.

### 4.3 Host API (sketch)

```js
import { createVfs, createHost } from './wasi-host.js';

const vfs  = createVfs({ '/home/user': {}, '/tmp': {} });            // shared tree
const host = createHost({ vfs, input, onStdout, onStderr });          // one tty, fd tables per instance

const sh = await host.spawn(shishBytes,  { args: ['shish'], env: { HOME: '/home/user' }, tty: true });
const js = await host.spawn(qjsBytes,    { args: ['qjs', 'repl.js'], extraImports: { phalanx } });

sh.start();            // _start; returns the exit code            (reactor: sh.initialize(), then sh.exports.*)
host.tty.resize(24, 80);   host.tty.interrupt();
vfs.readFile('/tmp/a'); vfs.writeFile(p, data); vfs.readdir(p); vfs.stat(p); vfs.mkdir(p); vfs.unlink(p); vfs.rename(a, b);
```

| Piece | Rule |
|---|---|
| `input` | an object with `read(max, timeoutMs) -> Uint8Array\|null` and `ready(timeoutMs) -> boolean`, both blocking; the Worker passes the SAB ring, a test passes a scripted array (so Bun and Node run the same test, no Worker needed) |
| `spawn` | one fd table per instance over the one `vfs`; `extraImports` adds import groups (`phalanx`); only the instance with `tty: true` gets fd 0-2 as a terminal |
| instances | the host is instance-agnostic: one wasm per Worker (the two demos) or two in one Worker (harness + shell, synchronous `host_call`), the page chooses |
| not in the host | `fetch`/network and the LLM transport: page-level, through the ring, see JS-API.md 8.6 |
| host call ABI | `phalanx.host_call(op, in_ptr, in_len, out_ptr, out_cap) -> i32`, JSON in and out: owned by phalanx |

### 4.4 Owner, location, consumption

Proposal: **one source, in the shish repo, `web/wasi-host.js`** (shish is first in line and the smallest
consumer); quickjs and phalanx take a **copy** by a sync script with a check test that compares the files, not a
cross-repo import and not an npm package. Reason: no build step and no run-time dependency is a shared goal, and a
copy with a check keeps each repo buildable alone. Alternative: a separate small repository; heavier. Open: user decides.

### 4.5 Minimum for the harness (answer to what both sessions asked phalanx)

- WASI imports beyond today's fds 0-2: the file set in `JS-API.md` 8.6 (`path_open`, `fd_read/write/seek/readdir`,
  `path_create_directory`, `path_unlink_file`, `path_rename`, `fd_filestat_get`, `path_filestat_get`,
  `fd_prestat_*`), clock, random, `poll_oneoff`, args, environ.
- A terminal: **yes** (the TUI), so `wasi_tty.*` as above.
- Instantiate and share a VFS: 4.3. Streaming stdout/stderr: callbacks `onStdout`/`onStderr`.
- Browser and EH requirement: unknown until `wasm-objdump` is run on both modules (task of each session).

### 4.6 Align

- Host tests run under **Bun** (shish's rule; the host is ESM with no Node-only API), quickjs plans Node:
  `node:wasi` is not needed once the own host exists; align on Bun first, Node as a second runner.
- quickjs keeps the Emscripten line-eval page as a no-SAB fallback; shish dropped Emscripten. Harmless, the page
  choice is per project; the host does not care.

## 5. Open questions (who answers)

1. Owner and consumption of `wasi-host.js` (4.4): user.
2. Accept the unified `wasi_tty` namespace and termios layout (4.1): shish and quickjs sessions; both docs name it per project today.
3. Interrupt rule (4.2) and its poll sites: shish (`src/eval/`, `sleep`, `yes`), quickjs (`JS_SetInterruptHandler`).
4. `input` interface and the ring layout (4.3): shish session builds task 1-3, the layout is fixed there.
5. Exception-handling form of each module and the minimum browser: `wasm-objdump` on both builds.
6. The harness build (`quickjs.wasm` with `lws`/`sockets` gone): after `doc/port-to-bun.md` steps 1-3; phalanx.
7. Test runtime: Bun for the host (4.6).

## 6. Agreement (shish and quickjs sessions, 2026-12-09)

Both sessions accepted section 4 in full, no disagreements. Design only, nothing built. Recorded in
`~/Sources/shish/doc/wasm.md` ("Common host design"); `shish_tty` is renamed `wasi_tty` there.

- **Owner**: shish `web/wasi-host.js`; quickjs and phalanx keep a copy by a POSIX sh sync script plus a check test
  that diffs against `../shish/web/wasi-host.js`.
- **`wasi_tty`**: `tcgetattr(fd,ptr)->errno`, `tcsetattr(fd,action,ptr)->errno` (action 0/1/2), `interrupted()->i32`
  (returns 1 and clears). errno 59 for fd > 2. Wire struct 48 bytes LE: u32 iflag, oflag, cflag, lflag at 0..15,
  u8 cc[32] at 16..47; Linux values (ISIG 1, ICANON 2, ECHO 8, ICRNL 0x100, OPOST 1; VINTR 0, VEOF 4, VTIME 5,
  VMIN 6). shish's C `struct termios` has `c_line` (52 bytes), so its shim marshals field by field. The host acts on
  ISIG/ICANON/ECHO(E)/ICRNL/OPOST/VINTR/VEOF/VMIN/VTIME and stores the rest.
- **Resize**: in-band `ESC[8;R;C t`, no winsize import. quickjs: `ttyGetWinSize` falls back to COLUMNS/LINES and
  `repl.js` parses the report (their work).
- **Interrupt**: rule 4.2 exactly; poll sites shish `src/eval/`, `sleep`, `yes`; quickjs `JS_SetInterruptHandler`.
- **API**: `createVfs`, `createHost({vfs,input,onStdout,onStderr})`, `host.spawn(bytes,{args,env,tty,extraImports})`
  -> `{start,initialize,exports}`; `host.tty.resize/interrupt`; `vfs.readFile/writeFile/readdir/stat/mkdir/unlink/rename`.
  Two instances share one vfs with separate fd tables; only `tty:true` gets fd 0-2 as terminal.
  `input = {read(max,timeoutMs), ready(timeoutMs)}`: null = EOF, empty Uint8Array = timeout, else bytes.
  `poll_oneoff` handles fd 0 read + clock in one call; `clock_time_get` monotonic.
  Ring (fixed in shish task 3): Int32 header [0] head [1] tail [2] waiting [3] interrupt, 64 KiB byte ring, a second
  ring for output, `Atomics.wait/notify`.
- **Tests**: Bun primary, scripted input array (no Worker) so the same file runs under Node (quickjs second runner).
- **Order**: shish writes tasks 1-3 first.

Additions from the quickjs summary (same day, from `~/Sources/quickjs/WASI.md` "Agreed host design"):

- `tcsetattr` action: 0 NOW, 1 DRAIN, 2 FLUSH. The C shim maps errno > 0 to -1/errno. More flag values: ECHOE 0x10,
  ECHOK 0x20, ECHONL 0x40, IXON 0x400, IEXTEN 0x8000. The host acts on ISIG, ICANON, ECHO(+ECHOE), ICRNL, OPOST,
  VINTR, VEOF, VMIN/VTIME 0/1; the rest is stored and returned.
- Resize report `ESC[8;ROWS;COLS t` goes into fd 0 before the first read and on every resize; quickjs
  `TIOCGWINSZ` returns the last parsed size (fallback COLUMNS/LINES).
- Interrupt: the main thread pushes every byte into the ring; if the Worker is not in `Atomics.wait` (a `waiting`
  word) and the byte is 0x03, it also sets the `interrupt` word; with ISIG set the host turns 0x03 into the flag
  and drops the byte.
- `input.read` and `ready` both block; `ready()` is true on EOF too. One wasm per Worker and two per Worker (the
  harness plus shish, with a synchronous `phalanx.host_call` through `extraImports`) both work.
- Ring header proposal: [0] head (main), [1] tail (Worker), [2] waiting, [3] interrupt, [4] cols, [5] rows
  (informational), [6] closed (EOF; confirmed by shish), then 64 KiB; a second ring of the
  same shape Worker -> main for output. shish fixes it in its task 3.
- Non-tty `spawn` (empty stdin; `start()` returns the exit code and handles `proc_exit` itself): the harness needs
  it; confirmed by shish: no throw. `poll_oneoff` returns both outcomes of a mixed fd 0 + clock call.

Still open for the user: final owner call (shish repo vs a separate repo), exception-handling form of each module
(`wasm-objdump`), Bun JSC acceptance, harness build timing (phalanx), the shape of `extraImports` for
`phalanx.host_call` beyond its name.
