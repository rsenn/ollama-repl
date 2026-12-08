# Phalanx Stack: Technical Architecture Spec

Status: draft. Field names in the JSON contract are illustrative until
checked against the code (`lib/agent/shell-ast.js`, `lib/agent/control-socket.js`).

## 1. Components

| Component     | What it is                                                        |
|---------------|-------------------------------------------------------------------|
| `qsh` (shish) | 197 KB C shell, compiled to WASM                                  |
| `qjsm`        | QuickJS host; runs the harness and the WASM shell in-process      |
| `phalanx`     | multi-agent LLM TUI harness                                       |
| `phalanxd`    | web daemon (runit service): WebSocket <-> UNIX socket bridge      |
| `phalanx-ctl` | CLI for remote control of a running session                       |
| Web UI        | 3-pane browser cockpit                                            |

## 2. Data flow

```
Browser --WebSocket--> phalanxd --UNIX socket--> phalanx --> WASM --> qsh
   ^                                                                   |
   +------------------------ results, events ---------------------------+
```

1. The browser (3-pane UI) opens a WebSocket to `phalanxd`.
2. `phalanxd` holds no session logic; it relays frames to the session's
   UNIX socket (the same control socket `phalanx-ctl` uses).
3. `phalanx` owns the agents, the LLM calls and the tool requests.
4. A shell tool request is parsed to an AST, reviewed (section 4), then
   executed by `qsh` inside the WASM sandbox.
5. Output flows back along the same path.

`phalanxd` runs as a runit service: supervised, restarted on exit, no
extra init machinery.

## 3. JSON contract

Messages on the UNIX socket are JSON documents terminated by the record
separator `\x1e` (0x1E). A reader splits the stream on `\x1e` and parses
each chunk; JSON text never contains a raw 0x1E, so framing is unambiguous
and needs no length prefix.

A shell-review message carries (names illustrative):

| Field     | Type     | Meaning                                              |
|-----------|----------|------------------------------------------------------|
| `ast`     | object   | parsed command tree of what the agent asked to run   |
| `blocked` | array    | nodes/commands the policy refuses, with the reason   |
| `script`  | string   | the safe script: the request with blocked parts removed |

```
{"ast":{...},"blocked":[{"cmd":"rm -rf /","reason":"..."}],"script":"..."}\x1e
```

The UI renders `ast` and `blocked` in the review modal; the user approves
or rejects; only the safe `script` can run.

## 4. Security model

Two layers, with different roles. Do not confuse them.

**AST intercept (the "CIWS" step).** Every shell request is parsed, not
pattern-matched on text. Commands such as `rm -rf /` are flagged in the
`blocked` array and shown in a modal before anything runs. This is a
review and safety net: it catches mistakes and obvious damage fast. A
deny-list is never complete, so it is *not* the security boundary.

**Strict Allowlist mode (the boundary).** Only commands and arguments
explicitly listed may execute; anything else is refused by default.
Combined with the WASM sandbox (no host syscalls beyond what the embedder
grants), a request outside the list cannot run regardless of how it is
spelled or obfuscated. Deploy with Allowlist on for anything unattended.

| Mode       | Default | Guarantee                                         |
|------------|---------|---------------------------------------------------|
| Review     | deny-list + human approval | catches known-bad, human in the loop |
| Allowlist  | deny all but listed        | enforced boundary                    |

## 5. One-process goal

Target: one OS process. The QuickJS host (`qjsm`) runs the harness and
instantiates `qsh.wasm` in-process, so there is no fork/exec per command,
no child interpreter and no container. The alternative host, Bun
(JavaScriptCore), is the same shape: JS runtime plus WASM module in one
process. Result: small footprint, fast startup, one thing to supervise.

## 6. Open items

- Confirm exact JSON field names against the code and freeze the schema.
- Document the WASM capability set (files, env, network) per mode.
- Decide how `phalanxd` authenticates browsers (token, TLS termination).
