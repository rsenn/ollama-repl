# Prompts

Append-only log of the developers' prompts, newest last. Written by Claude at the start of each turn that carries a
requirement or decision (not for "continue" or one-word answers). Entry header: `## YYYY-MM-DD HH:MM - <dev>`.
Prompts are verbatim, secrets replaced by `[redacted]`.

## 2026-12-05 04:42 - roman

> create a /home/roman/Sources/quickjs/qjs-lws/examples/ollama-repl/CLAUDE.md that references /home/roman/Sources/quickjs/qjs-lws/CLAUDE.md ... then add to the former from /home/roman/Sources/glassloom/CLAUDE.md the commenting rules, the track detour rule, and everything under "Conventions" that makes sense for  ollama-repl

## 2026-12-05 04:58 - roman

> [Image #18] [Image #19] [Image #20] kimi, qwen, deepseek chat web interfaces should have renamed their chats to some unique designator/id so chat-bridge/ollama-repl can unambiguously re-identify the, *them

## 2026-12-05 05:28 - roman

> let ollama-repl have a similar /context command [Image #21] (Claude Code /context: grid of tokens plus usage by category)

## 2026-12-05 06:10 - roman

> tool calls should also be shown when "verbose" mode is off... but not in a pane... only an abbreviated and brief line: which tool call (read_file, run_command, etc.) and its arguments (the latter in a darker, shaded grey)

## 2026-12-05 06:25 - roman

> I want the ⎿ 6 lines, 238 chars line as well.

## 2026-12-08 09:00 - roman

> we continue to work on the harness's TODO.md and these tasks (~/Downloads/02_PLAN_HARNESS.md: shell_parse, shell_splice, shell_execute_harness tools, red confirmation box, y/n forwarded to shish) are important too...

## 2026-12-08 12:00 - roman

> TASK: Integrate shish.wasm into the harness and prepare the 3-pane UI bridge: (1) tests/test-shish-wasi.js loads shish.wasm (wasm3/WAMR or Bun WASI) and runs `shish -c 'echo hello'` in-process; (2) shell_execute_harness parses the strict JSON `\x1e{"harness":"confirm","ast":[...],"blocked":[...],"script":"..."}` and prepares the payload for 3 panes (left LLM reasoning, middle AST + blocked, right final script); (3) lib/wasm-bridge.js for the browser, QuickJS to shish.wasm over WASI preview1; (4) coordinate with the shish session, wait for its notification that binary and contract are ready, notify it when done. Done: the non-browser 1-process WASM integration passes its test, the harness parses the contract and prepares the payload, shish notified.

## 2026-12-08 13:00 - roman

> TASK: Integrate shish.wasm into the harness using a single portable script that runs on both qjsm and Bun (the "1-process image"). Coordinate with the "qjs-modules" session (API of the `wasm` module: instantiate, WASI imports like fd_write, read memory) and the "shish" session (binary path, JSON contract `\x1e{"harness":"confirm","ast":[...],"blocked":[...],"script":"..."}`). tests/test-shish-portable.js: detect qjsm vs Bun; qjsm uses the `wasm` module, Bun uses native WebAssembly and Bun.file; minimal in-memory JS VFS for the WASI imports; runs `shish -c 'echo hello'`. Wire it into shell_execute_harness so the LLM runs commands inside the WASM sandbox. Done: `qjsm tests/test-shish-portable.js` and `bun tests/test-shish-portable.js` both print "hello" and exit 0; the shish and qjs-modules sessions confirmed.

## 2026-12-08 14:00 - roman

> Now we need the 3-pane Web UI payload. Build the HTML/JS 3-pane UI (Left: LLM reasoning, Middle: AST JSON with blocked nodes highlighted, Right: Execution). Wire the `shell_execute_harness` parsed JSON directly into this UI. Use OLLAMA_REPL_SHISH=/home/roman/Sources/shish/build/harness-on/shish for testing until shish finishes its install.

## 2026-12-08 15:00 - roman

> The setjmp rewrite is officially deferred; proceed with Bun in-process, qjsm subprocess. Build the 3-pane Web UI PoC: `poc/index.html` (Left: LLM trace, Middle: AST JSON with red blocked nodes, Right: Execution), rendered from the payload wired into shell_execute_harness. When the LLM triggers the harness and a command is blocked, the UI must visually pause, highlight the blocked command in red, and display the transformed safe script.

## 2026-12-08 16:00 - roman

> TASK: Extract the ollama-repl project into its own standalone top-level repository ~/Sources/ollama-repl: copy all files (no .git), fix the relative paths (CMakeLists.txt, smoke.sh, tests/, doc/: references to qjs-lws or ../..), git init and commit (no push), `git rm -r examples/ollama-repl` in qjs-lws and commit, run `qjsm tests/test-shish-portable.js` from the new location, then tell the user to cd ~/Sources/ollama-repl and restart the Claude session.
