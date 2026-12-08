# The Sovereign AI Stack

*A C-native, dependency-free execution layer for agent actions: a reviewable shell that runs
inside your own process.*

Status date: 2026-12-08. The status table at the end says which parts exist today and which
are specified but not built. The technical detail is in `SPEC.md`.

## The problem

Agents that act through a shell today get one of two things: a raw shell that trusts the model, or a
container or microVM that someone else operates. Teams that cannot send data or commands to a
third party, or that need a record of exactly what an agent was allowed to do, have neither a gate they
control nor a boundary they can read in an afternoon.

## What this is

A shell, a gate, and a sandbox, in one small artifact you own:

1. **shish**: a POSIX-ish shell written in C. Its own parser and evaluator, roughly ninety builtins
   (grep, sed, awk, find, sort, wc, compressors, digests), no `stdio`, no `printf`. The same source builds
   natively (782 KB installed) and to WebAssembly.
2. **The gate**: before anything runs, the script is parsed into a tree. The tree is checked against a policy,
   shown to a reviewer, and only then evaluated. The check and the execution use the **same parse tree**,
   so there is no second parser whose reading of the script can differ.
3. **The sandbox**: `shish.wasm`, 1.2 MB, loads into your JavaScript runtime (Bun, JavaScriptCore) and runs
   **in the same process**. Its only imports are 28 WASI preview1 functions. No JS glue, no child process,
   no container, no network. Files exist only if the host hands them over.

A three-pane telemetry view shows the model's trace, the gate's tree with the blocked nodes marked, and the
shell's output.

## Why the security model is the allowlist plus the sandbox, not the review

The review step is the user-facing feature: a person sees what will run, as a tree and as the transformed
script, before it runs. It is not the security boundary, because people approve things.

The boundary is two mechanical layers:

- **Default-deny allowlist over the AST.** A script runs only if every node is permitted: command names must be
  literal and listed; command substitution, `eval`, `source`, `exec`, `trap`, function definitions and
  background jobs are denied; output redirection goes only to listed paths. A command name built by an
  expansion is denied because it cannot be known statically.
- **WebAssembly capability sandbox.** If the allowlist has a hole, the module still can only touch what the
  host preopened. No sockets exist in WASI preview1. Dropping the instance ends the run.

A third layer, host limits (timeout, output and memory caps), lives in the host.

## Control at the C level

- One codebase, one language, no runtime dependencies in the WASM module beyond the host's WASI imports.
  Reading the entire trust base is feasible.
- The gate is not a regex over a string. It walks the parser's own nodes, with byte offsets into the original
  script, so a blocked command can be marked exactly in the UI and spliced out surgically (`sh_splice`).
- Policy decisions are data (`blocked: [{command, reason}]`) in a versioned JSON line, so audit logs and
  dashboards consume the same record the reviewer saw.

## One process

The WASM build runs inside the agent's own process. There is no daemon to deploy and no socket to
secure between the agent and its shell. Today a Bun process instantiates the module, supplies fds 0-2 and
arguments, and collects the result; a reactor build with a direct confirm callback is specified.

## What this is not

- Not a replacement for containers or VMs, and not proof that arbitrary shell text is safe. The allowlist
  denies what it cannot analyse; it does not analyse everything.
- Not a drop-in for `bash`: it is a small shell with its own builtins. In the WASM build there is no `fork`, so
  external programs do not run; whatever an agent needs must be a builtin.
- Not engine-agnostic yet. The module uses WebAssembly exception handling (the legacy form), so it runs on Bun,
  Node and Chromium; wasm3, WAMR and Wasmer reject it. Removing that dependency was estimated at 30 to 35
  files and is not planned.
- Not a data-engineering toolkit. The builtins cover text and file work; there is no DataFrame tool in here.

## Status

| Piece | State |
|---|---|
| shell, parser, builtins, native and WASI builds | works |
| gate with JSON contract v1, review round trip (y/n) | works; 14 + 7 + 9 automated checks; used end to end by the 3-pane harness under Bun |
| `shish.wasm` in-process under Bun / Node 23 | works |
| blocklist rule (`rm` recursive on `/`) | works, and not a security boundary |
| **allowlist mode** | **specified (SPEC.md section 6), not built** |
| bypass corpus (60+ evasion scripts as a CI test) | specified, not built |
| contract v2 (versioned, rule ids, original ranges), reactor build, confirm callback | specified, not built |
| host limits (timeout, output and memory caps) | specified, host side |
| 3-pane telemetry UI | in progress in the phalanx session, not in this repo |

## Delivery

Five milestones, each with a check that can fail (SPEC.md section 9): the allowlist engine with unit tests,
the bypass corpus as a CI test, contract v2 with the in-process ABI, host limits, and a scripted five-minute
demo from a clean `git clone`. The demo is fixed in advance: a script with a command off the list, an
expansion in command position and an allowed pipeline; two nodes are neutralised, the reviewer approves, and
only the allowed part runs.

## Who built it

The shell is a long-running project: a from-scratch POSIX shell in C (an in-tree libowfat instead of stdio),
builds for native, musl, dietlibc, MinGW, Emscripten, WASI and WASIX, and 120 POSIX conformance test files
plus yash's own suite. The
agent-facing parts (gate, contract, WASM host integration) are recent and are what this pitch is about.

<!-- Add before sending: name, contact, rate and availability, and a link to the repo
     (github.com/rsenn/shish) and the demo recording once M5 exists. -->
