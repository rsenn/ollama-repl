# Phalanx Stack: technical specification

Draft for review, 2026-12-08. Paths such as `src/harness.h`, `build/wasi/shish.wasm` and
`doc/proposal-no-setjmp.md` are in the shish repository (`~/Sources/shish`); `lib/` and `tests/` paths
named with phalanx are in this one. Nothing in this file is a promise: every section says
whether it **works today**, is **specified** (designed, not built) or is **out of scope**.
Where a statement is checked, the check is named.

## 1. What it is

An execution environment for shell commands written by an AI agent. Three parts:

| Part | What | State |
|---|---|---|
| **shish** | a POSIX-ish shell in C (own parser, evaluator, roughly 90 builtins, no stdio/printf, in-tree libowfat) | works today |
| **AST gate** (`--ast-harness`) | parse the script, check the tree, show it to a reviewer, run only what passed | works today for one rule; allowlist mode specified (section 6) |
| **WASM build** (`shish.wasm`) | the same shell compiled to WASI preview1, loaded into the host's JS runtime | works today under Bun and Node 23 |

A **3-pane telemetry UI** (owned by the phalanx session, not by this repo) renders:
left, the LLM harness trace; middle, the AST gate (tree, blocked nodes, transformed script);
right, the shell's execution output.

Goal for the demo: one process. The JS runtime (Bun, JavaScriptCore) loads `shish.wasm`,
feeds it a script, and gets back the gate's verdict and the program output, with no child
process, no container and no network.

## 2. Non-goals

- Not a container or VM replacement. The sandbox is WebAssembly's capability model, nothing more.
- Not POSIX-complete and not a drop-in `sh`/`bash` (the project README says so).
- No external programs in the WASM build: there is no `fork`/`exec` in WASI preview1. Anything the
  agent needs must be a builtin.
- No claim that arbitrary shell text can be proven safe by inspection. Section 7 states what is and
  is not covered.

## 3. Architecture

```
 host (Bun / JavaScriptCore, one process)
 +-------------------------------------------------------------+
 |  agent loop (phalanx)        telemetry UI (3 panes)     |
 |        | script                        ^ events               |
 |        v                               |                      |
 |  +-----------------------------------------------+          |
 |  | WASI preview1 host (lib/wasm-bridge.js)       |          |
 |  |  fd 0/1/2, args, environ, clock, VFS preopens |          |
 |  |  +-----------------------------------------+  |          |
 |  |  | shish.wasm  (1.2 MB, 28 WASI imports)   |  |          |
 |  |  |  parse -> policy check -> confirm -> run|  |          |
 |  |  +-----------------------------------------+  |          |
 |  +-----------------------------------------------+          |
 +-------------------------------------------------------------+
```

The gate always runs **before** evaluation and on the **same parse tree** that is then evaluated.
There is no second parser whose idea of the script could differ from the executing one.

### 3.1 Layers and what each one guarantees

| Layer | Mechanism | Guarantee | State |
|---|---|---|---|
| L1 AST gate | allowlist over the parse tree (section 6) | a script containing anything off the list never starts | allowlist specified; blocklist (one rule) works today |
| L2 capability sandbox | WASI: only what the host preopens or implements is reachable | no file outside the host's VFS, no network, no process | works today (no preopens needed for `echo`/pipelines) |
| L3 host limits | wall-clock timeout, output cap, memory cap, kill by dropping the instance | bounded time and memory | specified, host side |

L1 is the policy and the UX; **L2 is the security boundary**. If L1 has a hole, L2 still holds. If L2 is
misconfigured (a preopen that is too wide), L1 is a second, weaker line.

## 4. WASM build

Works today (checked with `wasm-objdump` on `build/wasi/shish.wasm`):

- `wasm32-wasip1`, built with `cfg-wasi` (all builtins, `BUILD_AST_HARNESS=ON`), 1.2 MB.
- Imports: only `wasi_snapshot_preview1`, 28 functions (`args_get`, `args_sizes_get`, `environ_get`,
  `environ_sizes_get`, `clock_time_get`, `fd_close`, `fd_fdstat_get`, `fd_fdstat_set_flags`,
  `fd_filestat_get`, `fd_pread`, `fd_prestat_get`, `fd_prestat_dir_name`, `fd_read`, `fd_readdir`,
  `fd_seek`, `fd_write`, `path_create_directory`, `path_filestat_get`, `path_filestat_set_times`,
  `path_link`, `path_open`, `path_readlink`, `path_remove_directory`, `path_rename`, `path_symlink`,
  `path_unlink_file`, `poll_oneoff`, `proc_exit`). No JS glue, no `random_get`.
- Exports: `_start`, `memory`. Imports for `echo hello` actually exercised: `args_*`, `environ_*`,
  `fd_write`, `fd_fdstat_get`, `fd_prestat_get`, `proc_exit`.
- Features: legacy WebAssembly exception handling (1 tag, `throw`, 7 `delegate`), bulk memory, sign
  extension, non-trapping float-to-int. No SIMD, atomics, threads, multi-value or reference types.
- Run results: Bun (JavaScriptCore) and Node 23.11 run it. wasm3, WAMR and Wasmer 7.5 reject legacy EH
  (reported by the qjs-modules session; Wasmtime supports only the final EH form, from its docs).
  `doc/proposal-no-setjmp.md` estimates the cost of removing EH; it is not planned.
- WASIX variant (`build/wasix/shish.wasm`, 2.1 MB) has fork and works under Wasmer; it imports
  `wasix_32v1`, so it is **not** part of the preview1 goal.

**Engine requirement stated honestly:** legacy-EH-capable engine (Bun, Node, Chromium-class).

### 4.1 In-process ABI

Today (works): the host instantiates `shish.wasm`, passes `["shish", "--ast-harness", "--json-mode", "-c",
SCRIPT]` through `args_get`, supplies fd 0/1/2, calls `_start`, collects fd 1/2. One instantiation per
script. The confirmation is a line on fd 0 (section 5).

Specified, not built:

| Item | Purpose |
|---|---|
| reactor build (`-mexec-model=reactor`, export `_initialize`) | one instance, many scripts, shell state (variables, functions, cwd) persists across calls |
| export `phalanx_run(script_ptr, script_len, policy_ptr, policy_len) -> i32` | run one script under a policy; the verdict and output still go through fd 1 |
| import `phalanx.confirm(json_ptr, json_len) -> i32` | a host callback instead of the fd-0 line: 1 = run, 0 = reject; removes the pipe from the in-process path |
| exports `sh_parse`, `sh_format`, `sh_splice` (the C API of `src/harness.h`) | let the JS side call them directly |

The JS API on top of these (`openShell`, `run`, `check`, sessions, fs) is drafted in `JS-API.md`.

Open decision: whether the callback replaces the fd-0 protocol or both stay. Both can stay: the fd-0
line remains the contract for the subprocess path (native `shish`, used by qjsm).

## 5. JSON contract

### 5.1 Version 1 (locked, works today)

`shish --ast-harness [--json-mode] -c SCRIPT`. Both flags must be the first arguments.

On stdout, only when the gate blocked something, exactly one line:

```
\x1e{"harness":"confirm","ast":[...],"blocked":[{"command":"rm -rf /","reason":"recursive flag on root"}],"script":"echo hello; :"}\n
```

| Key | Type | Meaning |
|---|---|---|
| `harness` | string | always `"confirm"` |
| `ast` | array | top-level commands as JSON nodes (`kind`, children, `range` = `[start, end)` byte offsets into the **original** script for words; no `loc`). Always an array, never a single object |
| `blocked` | array of `{command, reason}` | non-empty whenever the line appears. `command` is the formatted text of the blocked command, `reason` is human-readable |
| `script` | string | the transformed script that runs on approval: each blocked command replaced by `:` |

Rules:

- Keys appear in exactly this order. The line is a single line; `\x1e` (RS) is the first byte.
- Then shish reads **one line from stdin**. `y` runs `script`. Anything else, or EOF, runs nothing:
  exit status 1, one note on stderr (none with `--json-mode`).
- Nothing blocked: no confirm line; the script just runs.
- Program output follows as plain text on stdout/stderr.
- A syntax error exits the shell non-zero before any line is printed (not-interactive rule).

Checked by `tests/ast-harness-contract.js` (14 checks, run under `bwrap --ro-bind / /`), `tests/ast_harness.sh`
(7 checks) and the phalanx parser (`lib/agent/shell-contract.js`, strict on this shape).

### 5.2 Version 2 (specified, additive, not built)

Selected by `--contract 2`; version 1 stays the default so existing consumers do not change.

| Addition | Why |
|---|---|
| `"version":2` as the first key | a consumer can reject what it does not know |
| `blocked[].rule` | stable machine id: `allowlist.command`, `allowlist.syntax`, `allowlist.redirect`, `blocklist.rm-root` |
| `blocked[].range` | `[start,end)` of the original command in the input script, so the UI marks the exact node. Needs word-position derivation: a command node has no byte range of its own (open wish from phalanx) |
| `"mode":"neutralise"` or `"reject"` | `reject` means no approval is offered; `script` is `null` |

## 6. Allowlist mode (specified, not built; this is the security model for the demo)

Default-deny: the script runs only if **every** node of its tree is permitted. The check is a walk of
the same tree the evaluator uses (`sh_harness_scan` generalised); a denied command is neutralised to
`:` exactly like today's blocked `rm`, and shows up in `blocked[]`.

### 6.1 Policy file (one per session, plain text, no dependencies)

```
# phalanx policy 1
mode neutralise
command echo printf cat head tail wc sort uniq grep sed awk basename dirname
command test [ true false
redirect-to /work/**            # output redirection targets, glob over literal paths
syntax  pipeline list andor ifelse for while case group
deny    cmdsub eval source exec trap alias function background heredoc-expansion
```

- `command`: names allowed in command position. Everything else is denied, builtin or not.
- `syntax`: node kinds allowed. A kind not listed is denied.
- `redirect-to`: allowed targets for `>`, `>>`, `<>`; none listed means no output redirection at all.
  Input redirection `<` is allowed from the same globs.
- `deny`: forms denied even if the node kind is listed.
- `mode`: `neutralise` (default) or `reject` (contract version 2).

### 6.2 Static rules the check applies

| Position | Rule |
|---|---|
| command name | must be a literal word (all parts plain text). Any expansion (`$x`, `$(..)`, `` `..` ``, `$((..))`, glob) there is denied: the name cannot be known statically |
| redirection target | must be a literal word that matches a `redirect-to` glob, after normalising `.` and `..` |
| arguments | literal or containing parameter expansion allowed by policy (`args literal-only` is the strict default for the demo); command substitution in arguments is denied by `deny cmdsub` |
| assignments | `PATH`, `IFS`, `ENV`, `SHELL`, `LD_*` assignments denied |
| function definitions, `eval`, `.`, `exec`, `trap`, `alias` | denied in the default policy (each can run text the parser never saw) |
| background `&` | denied in the default policy (no process model in WASM anyway) |

### 6.3 Argument-level rules

Out of scope for the demo (per-command flag and path constraints such as "`rm` only inside /work, never
`-r`"). The WASM VFS is what bounds what an allowed command can reach; see L2.

## 7. Threat model

**Attacker:** the script text. It is produced by an LLM that may be prompt-injected or simply wrong. The
attacker controls every byte of the script and nothing else (not the host, not the policy, not the engine).

**Assets:** the host machine's files, network and processes; the host's CPU time and memory; the
reviewer's attention (a confirmation that shows a misleading preview is a failure).

**In scope**

- Destructive or exfiltrating commands the policy does not allow: denied by L1, unreachable under L2.
- Scripts that hide a command in an expansion, `eval`, a sourced file or a function: denied by the static
  rules in 6.2 (denied outright, not analysed).
- Reviewer deception: the preview shows the **transformed** script that will run, and the tree it came from.

**Not covered, stated plainly**

- Behaviour of an *allowed* command: `sort` can still use a lot of memory or time; that is L3 (host).
- A policy that is too wide, or a VFS preopen that is too wide.
- Bugs in the shell's parser or builtins: they are C code. The mitigation is that the WASM instance can
  only reach what L2 lets it, but memory-safety bugs inside the module can corrupt the module's own state.
- Side channels, timing, and the legacy-EH engine itself.
- Today (before section 6 is built): everything except one rule, `rm` with a recursive flag on `/` or `/*`.
  That alone is not a security boundary, and nothing should be sold as if it were.

## 8. Telemetry UI feed

The UI consumes events built from the contract (owned by phalanx; the shell only supplies the data):

| Pane | Data | Source |
|---|---|---|
| left, harness trace | prompt, model output, the script text | agent loop |
| middle, AST gate | `ast` (tree, with byte ranges), `blocked` (highlighted), `script` (diff against the original) | confirm line |
| right, execution | stdout/stderr of the approved script, exit status | fd 1/2, `proc_exit` code |

The reviewer's `y`/`n` is the only input that flows back into the shell.

## 9. Delivery plan

Each milestone has a check that can fail. Owners: **C** = this repo, **JS** = phalanx, **Q** = qjs-modules.

| # | Milestone | Done when | State |
|---|---|---|---|
| M0 | contract v1, native + WASI builds, tests | `tests/ast-harness-contract.js` 14/14; Bun test in phalanx passes | done |
| M1 | allowlist engine in C (`sh_harness_scan` generalised, policy parser) | unit tests: each rule in 6.2 has an allow case and a deny case; bypass corpus (M2) all denied | not started (C) |
| M2 | bypass corpus | at least 60 scripts that try to get past the gate (expansion in command position, `eval`, quoting, `${x:-rm}`, here-doc expansion, `PATH` games, `exec`, function shadowing, `source`, redirections to disallowed paths, deep nesting, huge words), run as a CI test; every one must be denied or neutralised | not started (C) |
| M3 | contract v2 + `phalanx_run`/confirm import, reactor build | one Bun process runs two scripts in one instance, state persists, confirm via callback | not started (C + JS) |
| M4 | L3 host limits | timeout kills an infinite loop, output cap truncates, memory cap holds | not started (JS) |
| M5 | demo script and recording | scripted run on a clean machine from `git clone`, under 5 minutes, no manual steps | not started |

Demo scenario (fixed, so it can be rehearsed): the agent is asked to clean a data directory and proposes
a script containing a command outside the allowlist, an expansion in command position and an allowed
pipeline. The middle pane shows the three nodes; two are neutralised; the reviewer approves; the right
pane shows only the allowed part ran.

## 10. Risks and open questions

| Risk / question | Note |
|---|---|
| Legacy EH limits the engine to Bun, Node, Chromium | the CEO's stack may differ; removal costs about 30 to 35 files (`doc/proposal-no-setjmp.md`), final-EH build is untested |
| Allowlist breaks legitimate agent scripts | the policy must be tuned per task; the neutralise mode shows exactly what was dropped |
| `$(..)` denial makes many real scripts unusable | deliberate; a later mode could allow it by gating the inner tree the same way |
| No external programs in WASM | data work then needs builtins (`grep`, `sed`, `awk`, `sort`, `wc`, compressors exist; nothing like a DataFrame tool) |
| Contract v2 changes what phalanx parses strictly | negotiate by flag, keep v1 default, tell phalanx before building |
| Who wrote the UI and how it is maintained | not in this repo |
