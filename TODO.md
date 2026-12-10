## All pending tasks (cleaned 2026-12-09; done and obsolete entries removed, details are in the sections named)

Now, in order:
A. **H3 -> J1 -> J2 -> J4 spike** (asked 2026-12-09; J3, J5, J6, J7 built). J4 spike DONE (findings in `doc/PLAN.md` J4; next there is a pure-model `ClaudeCodeClient`, undecided). Step 1 DONE (`doc/J1-STATE.md`, decision: pass an explicit `ctx`, not a current-agent pointer; confirm it). Step 2 (H3) started: `aboutRows` is out of `main()`, smoke.sh ok; more pure helpers as they are touched. Step 3 partly DONE (`Agent` with 17 fields, `main()` uses `agent.NAME`; tests + smoke ok; install and check in a real session). IN PROGRESS: step 3 rest (`client` needs a nested redeclaration renamed first, `opts`, module-level hooks, then `ctx` through `runToolLoop`/`chatRound`); steps 4-5 postponed. `main()` is
   3400 lines with ~80 locals: J1 (an `Agent` class) is several sessions, so it goes in steps: (1) `doc/J1-STATE.md` sorts every local of
   `main()` and every module-level global into per-agent or shared, (2) pure parts out of `main()` into `lib/` with tests (H3), (3) the
   `Agent` class around the per-agent state, one agent only, tests green, (4) a second agent + the TUI list, (5) J2 `-a NAME`. Postponed:
   steps 3-5; none is started before step 1 and 2 are checked in a real session.
0. **Token waste**: items 1, 3, 4, 5, 7 are built; what is left is the install and the measurement: section "Token waste".
1. **TUI resize artifacts** (IN PROGRESS, no code yet): `Tui#resize` clears the screen, remembers the pane function (a pane hidden when
   narrow returns when wide), history re-wrapped at the new width (`#soft`/`#carry` rows, `lib/tui/rewrap.js`, a pure tested function);
   verify in tmux. Section "TUI resize" below.
2. **Triage items still open**: section "Triage of the session cache" (2, 6, 11, 12). Built 2026-12-09, committed 35d8765 and the next one, not yet measured in a real run: 5 (near-miss names on not found), 7 (read-only streak hint), 8 (bare `continue`: status line, 12 rounds; `/compact` note at 90k), 9 (transcript read from its tail), 10 (capacity wait takes the stated time); check them in a live session after the install.
3. **Installed 2026-12-09 14:59; no live session runs. Start a new one** and check (new code since b9baa82: hard cancel, force quit, caps, build id, soft reads,
   the sticky-warning routing, the web inspector push, async asks, `/stop`, `/brief explore`); then check one real row has `build`,
   that Ctrl-C x3 works in a real terminal, Ctrl-C with a queue and `/stop` mid-request.
4. **Project exploration** (built): judge the answers on more projects, check `/brief explore` in a real session after `/restart`.
   Judged 2026-12-09 on phalanx (6.3k chars): accurate layout and purpose, entry points right; but only 2 files read, so the build/test
   section is guessed (invented "Bun 1.4.2", no `qjsm tests/test-NAME.js`), `PROMPTS.md` called prompt templates, and the root listing
   cuts at 12 entries so `repl.js` and `ctl.js` are hidden in the tree. Ideas: read `CMakeLists.txt`/`README.md` first, never cut root files.
   Postponed: using the exploration result for sub-agent tasks (`spawn_agent` kind docs); a default switch from condense to explore.
5. **Remote prompts in the TUI**: the long "remote >" line is abbreviated (53f1537); open question: show remote commands in their own
   pane, ruby-red border by default (theme key; needs the theme editor entry). Ask before building the pane.
6. **Port to Bun** (plan written, no code; `doc/port-to-bun.md`): 8 steps from node names for `std`/`os` to the Bun TUI, on the
   common API qjs-modules already has. Decided: own input loop over `LineEditor`, SOCKS stays, `phalanxd` stays on qjsm, common
   backend in qjs-modules, common HTTP client = a generic `LLMClient` base class (transport interface, lws and fetch
   implementations) under `OllamaClient`, `OpenAIClient`, `GeminiClient`. Open: Bun first-class or convenience ("maybe").

Checks and loose ends:
- Side pane, built 2026-12-09 (not yet seen in a real terminal): no terminal scroll with a pane, stable net cards, 250 ms redraw. Install, `/restart`, open `/split net` while a reply streams; if it still flickers, look at the rows written per scrolled line and at the 1 s poll. Open: the panel frame (right border at the pane width) against text wrapped at the transcript width in `/view`-style entry panels (screenshot 2026-12-09 22:36); not investigated further.
- Forced delegation built 2026-12-09 (`DELEGATE_REQUIRED`, prompt rule only): install, `/restart`, then `/delegate add ollama/qwen3:4b-instruct docs summary` and check agnes calls `spawn_agent` for a docs job. Postponed: a harness-side refusal when the primary writes docs itself.
- Re-check the `docs` delegate record for qwen3 after a few real runs (`dsp-scan-delegated` is gone, no live session runs).
- Ctrl-D while a request runs exits with status 0 and without the "force quit" line (the test showed `EXITED-0`): find which path
  takes it (the base REPL's Ctrl-D probably bypasses `handleCmd(null)`), make it `#forceQuit`.
- Agentic delegation (3ffe669): the physical-modelling summary run was never judged by quality (4B model ran 9 tool rounds, ~2.5k
  tokens each); read one real final answer.
- Runit `phalanxd`: `--help` and README do not mention the service; the process is still `qjsm server.js`.
- The `/stop` hint counts queued prompts and sub-agents only, not the turn's remaining tool rounds or delegated peer runs
  (`lib/tui/chat-repl.js:459-465`, `lib/tui/keys-help.js:51`).
- Pending decision for the "Why agnes does not delegate" findings: (b) a pasted `/system ...` replaces the whole system prompt (no
  DELEGATE_NOTES, no tool guidance; `isDefaultSystem` is then false so nothing refreshes it), proposal: append DELEGATE_NOTES and the
  profile notes after a custom system text while delegation is on; (d) `delegates.json` holds junk (ten local models with one failed
  `summary` run and a -1 vote, the old key `freellm:ollama/qwen3:4b-instruct`); check whether both are still true.

## Real-terminal walk-through (started 2026-12-09, with the user, one check at a time)

Order: 1 Ctrl-C and /stop (PASS; open: BUGS `stop-wording-after-slash-stop`), 2 `/brief explore` (PASS with notes, see the exploration
item), 3 token-waste measurement (done 2026-12-09, see below), 4 agentic delegation answer (PASS: `spawn_agent kind=summary`, the
primary verified the sub-agent's 7 bullets against the files and cut them to 5; 4 requests, 46k tokens, 71 s), 5 C6 terminal pass
(driven in tmux: net pane with live card, chips, `/split` on and off, Ctrl-O lamp, `/brief save`, `/model health` pager all fine;
NOT checked by hand: pager filter and multi-select, colours, the long reasoning panel; scripted keys collide with the async takeover
dialog, so do those with real keys), 6 A5 hop-line wording (PASS, the user says the wording is right), 7 the remaining live checks.
Found while walking: the edit task of check 3 did the one comment asked for in `abbreviate.js`, then edited `markdown.js` and ran
~50 requests of `for_each` over invented items (`input`, `clobber`): FIXED, the batch now stops at the first miss (`itemMissed`;
installed, re-check with a real run). Prompt tokens per request stayed flat
(3.4k-6.3k, mean 4.1k, against about 10k per round in the baseline), so the history elision works; the cost was the runaway loop.
Left from 1: whether `/stop` stays in the input line afterwards (asked); whether an interrupt counts as "1 failed" (the one seen was
a real 502).

## Token waste: install and measure (2026-12-09, session shish: 92 requests, 2.15M tokens for ~12 edits)

Built: stale tool results stubbed at a new task plus an absolute history budget, overlapping reads answered "already in context",
batched calls, no read-back after an edit (`multi_edit`), direct-edit mode. After the install, measure on the same kind of task:
`usage.jsonl` prompt tokens per turn (baseline: turn 4 = 478k, turn 0 = 1.12M).

## Triage of the session cache (open items; `qjsm tools/triage.js --all`)

In order of leverage:

2. **`phalanx-ctl` hangs forever on a busy or wedged session.** `cancel`, `restart` and `send /delegate` against
   dsp-scan-delegated never returned (the loop was pinned by a sub-agent stream; fixed in b9baa82 for new runs, but any wedge
   does the same). Change: a timeout with a clear message ("session N does not answer; phalanx-ctl kill N"), a `kill` verb, and
   `list` showing busy/idle and the age of the last event (`ctl.js`, `lib/agent/control-socket.js`).
6. **Timeouts on `grep -r` over big trees (48 timeouts in the cache, 13 in one agnes turn).** The 20 s limit kills the command and
   the hint says "narrow it", which small models do not do. Change: `run_command` gets `timeout_seconds` (max 120) and a
   `background: true` form that returns a log path; the hint names both; a `grep -r` without `-m`/`--include` on a path over
   1000 files is rewritten by the harness with `timeout 15` and `| head -50` and says so (see HANDOVER_DEEPSEEK.md, item 2).
11. **The triage itself:** `--incidents` shows 3 per model and old data first; `/triage handoff` readings from the 4B model are
    weak (a wrong cause for a timeout). Change: `--since`, rank by recency, and let the handoff run the repro and attach its
    result before the local model reads it.
12. **Small data gaps:** `usage.jsonl` has no `kind` for sub-agent rows (they show as the model only): add `label: sub-agent` and
    the delegate kind; the triage cannot yet tell a delegated turn from a direct one.

## TUI resize (2026-12-09)

DONE for the split pane: `lib/tui/rewrap.js` and `#soft` re-wrap the history when `/split` opens or closes (checked in tmux).
Left: `resize()` does not use it yet (it relies on the terminal's reflow), and a pane hidden when narrow must return when wide.
Hard-wrapped rows (boxes, panels written at a fixed width) are clipped, not re-wrapped, by design.

Split pane open, resize duplicates panes / leaves old text. Plan: `Tui#resize` clears the whole screen (`CSI 2J`, home) and redraws
from history; remember the pane function so a pane hidden by a narrow window (under 80 columns) returns when it is wide again;
re-wrap the history to the new width: `#hist` holds rows wrapped at write time, so add a parallel `#soft` (row ended by a wrap, not
by `\n`) and `#carry` (SGR active at the row end), join soft rows back to logical lines and wrap them again (`lib/tui/rewrap.js`,
pure, tested); panels keep their owner ids. Then verify in tmux with `resize-window` and `/split net`.

## Web console and sessions: what is left

- Web inspector (right-pane tabs): live data needs `/restart` of the sessions. Postponed: the Net tab shows sockets only (the TUI
  also lists the requests on them); the Diff tab shows plain text, no syntax colour.
- Async ask prompts: `phalanxd` restarted 2026-12-09. Postponed: a client `note` is only shown in the transcript (not injected as a steer line); concurrent prompts need a queue of
  dialog views (`#dialog` is one slot); the web card is drawn in the Monitor view only (the raw view gets a one-line pointer).
- Web remote-control console (`web/*`): (2) choosing the displayed session (select + left list) IN PROGRESS; (5) the real activity
  stream has only been checked with synthetic events, watch a live turn; the verbose button can be stale (Ctrl-O at the terminal
  sends no event); history older than 200 messages and sessions without `--name` are not covered; no `Bun.listen` under qjsm (no
  demo session there). Do not write to `web/index.html` (older generated page).
- Rename phalanx: sessions started before the install still write the old dirs (none live now).

## Open from the hiccup investigation of the REPL (2026-11-25, stdin unresponsive)

- `/split status|net` spawns `ss` only while the pane is open, every 3 s (1 s with a request in flight, never under 5 times the last
  poll's duration: `pollDelay`); dropping `ss` altogether needs byte counters on LWSSocket (qjs-lws TODO.md; the portable
  `node:net` counters of 73ab8cb may cover it: check).
- After the restart: confirm that `/events lag` no longer names `limitsText` or `modelStatusTable`, and that no `getFilteredModels`
  rows come in bursts.
- Still unexplained: stalls of about 2.27 s every 6.5 s in phase `waiting` with no timed section (real lag.jsonl 00:37:59 to
  00:38:12), and `writeQuota` rows of 300 to 980 ms (25 ms of work measured on the real files). `timed` rows carry `where`; for the
  untimed ones record perf (`perf record -g -p PID`) while it happens. Waiting for the next hiccup: read `/events lag` or
  `~/.cache/phalanx/lag.jsonl` first.

# phalanx TODO (status 2026-11-26)

Every pending task of `doc/PLAN.md`, in the order to do them. The IDs are the plan's: the plan has the steps, files,
checks and details of each, this list has the order and the reasons for it. Size: S under an hour, M a session, L several
sessions. Owner: U the user, H this harness, G the freellmapi gateway, Q the qjs-modules session. Done tasks are
removed from here and from the plan (git history and `README.md` / `doc/ARCHITECTURE.md` have them). Defects are in
`BUGS`; the facts behind the health work are in `doc/HEALTH-EXPERIMENTS.md`, the gateway wishes in
`doc/GATEWAY-PROPOSALS.md`.

Checks before a commit: `for t in tests/test-*.js; do qjsm $t >/dev/null 2>&1 || echo FAIL $t; done` and
`node --expose-internals check-names.cjs repl.js $(find lib -name '*.js')` (undeclared and doubly declared names). `tests/test-theme-sample.js` skips itself when stdout is not a tty (the loop above counts that as a pass): run it
as `script -qec "qjsm tests/test-theme-sample.js" /dev/null`. Tests are in
`tests/` (`qjsm tests/test-x.js`, run from this directory); bare test names in the docs mean those files. After a
change under `lib/` run `cmake -S . -B build` before `cmake --install build`. Experiment rule: scripts that talk to the gateway use
`FREELLMAPI_URL` and `FREELLMAPI_KEY`, never `OPENAI_API_URL` (another service here).

## Priority order (most leverage first, 2026-12-04; done items removed 2026-12-09)

The metric: it helps phalanx get more useful work done, fail over better, or explore providers and models better. This is
a judgement from the task descriptions, not a measurement. The IDs are those of the sections below and of `doc/PLAN.md`, which
have the detail. Re-rank when B1 has data.

Open decisions (the user):
- The last-resort provider fallback still answers a user turn with the local Ollama model (`qwen3:4b-instruct`), although the local models are only meant for summaries (compaction, handoff). Switch it off by default (`--no-failover` is the existing switch) or keep it as a stop-gap? The 429 fix makes it rarer, not gone.
- A load-share term for the rating (a platform that carried most of the recent requests is the one likeliest to be limited next): kilo has no budget or limit in the gateway's tables, so B3's headroom cannot lower its share. Decide after B1.

Gateway policy (A2, decided 2026-12-04): nobody patches freellmapi, the harness mitigates what it can. The gateway-side wishes D4,
D6, D7 (the harness half is done), D8, E3 stay in `doc/GATEWAY-PROPOSALS.md` and are not tracked here.

Tier 1, verify:
1. C1 rest: the give-up panel after 3 backoffs (a fake server that answers 502 to everything shows it without touching the keys), a probe failure with status and code (E7), the `/last` trail on a skip
2. B1 re-run on a full day (after 2026-12-05 14:30), add `--since` to `usage-baseline.js` (first pass: `doc/HEALTH-EXPERIMENTS.md`)
3. L1 + L2 (`lib/agent/edit-check.js`): one live run on the slugify and `lib/path.h` tasks, tune `MAX_INSERT_LINES` (40, a guess) from real item logs

Tier 2, better failover and routing:
4. B2 rest: the rest of the rules from the `attempt` rows once B1 has data
5. B3 rest: kilo has no month budget, so its share needs the load-share term first (decide after B1)
6. D5 live check after a `/restart` (needs a rate_limited provider in `/v1/providers`) and the success measure (fewer probes failing on a listed-usable model)
7. B4 the req/day meter feeds the rating and the exit decision
8. C2, C3 likely routes, `/model health`, key spread; key restriction
9. B5 which tokens `budget.totalUsed` counts
10. F3 queue limited models until their `until`
11. B6 base nemotron rerun

Tier 3, long sessions and work quality:
12. I3 compaction accuracy
13. L3 `think` per round, Gemini thinking level, longer busy retries, several `for_each` items per request
14. Loop control open items: fuzzy rules for `grep`/`list_directory`, an optional `done` tool, `--max-stale` saved
15. I6 tool-use reminder, "already shown" set, cached directory reads, the `.so` project guess
16. I5 `tools: false` in `/v1/models` so the repl switches to `--no-tools` by itself
17. L4 a rename across files
18. I1 attachment limits and the allowance for named files
19. I4 takeover: abort an expensive in-flight request, hold sub-agents
20. L7, M1 the comment task on other providers; the binding demo re-run (gateway model)
21. L6 re-test piped input at `ask_user` and `[y/N]`

Tier 4, exploration and rating:
22. F8 fit the rating weights to `usage.jsonl` (after a week of data)
23. F9 a benchmark table by model family as a strength tie-break
24. F4 decide on the explored identity
25. F10 save `/model a,b,c` and the last sweep with the session
26. F6 rest make the TCP check connect to the model's upstream
27. C5, C4 a tier 0/1 sweep and the diagnosis steps; the Tor and proxy pass
28. E4 rest, E5 tune `ipLimitedPlatforms` from real verdicts; `/proxy keyless fix` per model
29. G1 rest, G2, G4, G6 more events, a `quota.jsonl` trend, config cleanup, panels for local-model calls
30. F12, F11, F1 the `/gateway` details, tables and pagers, probing Ollama and Gemini with tier 0

Tier 5, responsiveness:
31. N1 rest and BUGS `loadavailability-stalls-the-loop`
32. BUGS `stream-dropped-in-long-reasoning`
33. H3 rest move the pure parts of `main()` into `lib/` (prerequisite of H2, H1, J1)
34. C6 one terminal pass (net pane, live panels, pickers)

Tier 6, agents and peers:
35. C7, C8, C9 live checks: Ollama and Gemini token counts, agents, the bridge provider
38. J4 Claude Code as a provider (research spike first)
39. J1, J2 several conversations in one process; `phalanx-ctl -a NAME`

Tier 7, UI polish:
40. Theme editor steps (below)
41. H2 rest, H1, H6, H7 pinned panels, net pane scrolling, verbose colouring, `/context` subcommands
42. H8, H4/H5 move helpers to qjs-modules; kitty keyboard and the line editor
43. Session browser extras, the `--resume` temp file, the first `/sessions prune 7`, the keys-help drift test, the panel-style tests a to c
44. A3 rest: keep or move `harness.mp4` (2.5 MB), decide on `qwen2.5-coder.json`

Tier 8, lowest leverage:
45. K2, K3, K1, K4 bridge
46. M3 keep the docs true (continuous)

## Uncommitted and open right now

- **Modalities** (built 2026-12-10, `doc/MODALITIES.md`): `qjsm tools/modality-probe.js` caches the dashboard's vision/speech lists; `--probe --kind audio` still to run (uses quota; chat-model audio input is not declared anywhere). IN PROGRESS (asked 2026-12-10): paste images/audio into the TUI (Ctrl-V clipboard, path paste, `attachments` on the user message, parts in the three clients; decisions in the doc); the audio probe runs in the background (log in the scratchpad). Postponed: `/model` filter by modality, `/attach`.

- **shish gaps (asked 2026-12-08; analysed 2026-12-09)**: the harness records what the model uses and shish lacks (`lib/shish-gaps.js`,
  `~/.cache/phalanx/shish-gaps.jsonl`, `qjsm lib/shish-gaps.js`). Checked against the current shish build: `grep -A`, `grep --version`,
  `sed -i` work now; the two `unexpected token` records were the model's own quoting errors (dash fails on them too); the 7 records left
  are all `X: write error: Broken pipe` before `| head`. Cause: QuickJS ignores SIGPIPE and the child shell inherits it, so GNU tools and
  bash print the same; plus shish's find/ls -R/grep -r keep walking after the first failed write (about 10 s against 0.05 s). The shish
  half is written as task `pipe-1` in `~/Sources/shish/FIX.md` (for the shish session). OPEN on this side: run the shell as
  `env --default-signal=PIPE SHELL -c CMD` in `lib/run-command.js` (checked by hand: no message, `find | head` back to 0.05 s; needs
  GNU env 8.31+, so probe it once and fall back to the plain call), and correct the comment in `lib/shish-gaps.js` ("a real shell is
  silent" is only true with the default SIGPIPE). Then read `shish-gaps.jsonl` after a few days of use.

- **Extracted from qjs-lws (2026-12-08; open items)**: own repository `~/Sources/phalanx` (no remote yet: create the GitHub
  repo, then push); the qjs-lws side is commit 2ee1ad8 there (not pushed). `CMakeLists.txt` finds or clones+builds qjs-lws
  (`BUILD_QJS_LWS`): NOT run: the full compile of qjs-lws and libwebsockets from the clone, a cross build, a machine without
  quickjs. `CLAUDE.md` imports qjs-lws's CLAUDE.md (a self-contained one is a decision for the user). The saved transcripts
  (`20*-*.txt`) are ignored, not deleted.
- **shish.wasm in-process / shell AST tools (built 2026-12-08; open)**: a live turn with a model calling `shell_execute_harness`
  under `--shell-ui`; answering y/n from the page; the exact blocked range (heuristic: the `:` command); the visitor only blocks
  `rm -r /` and `/*` (nothing in `$(...)`/`eval`); an in-process shish under qjsm later: bind Wasmtime as a third backend and have
  shish ship an exnref or no-EH build (`~/Sources/quickjs/qjs-modules/doc/wasm-runtime-evaluation.md`: the legacy-EH build fails on
  wasm3, WAMR and Wasmer 7.5.0); the in-memory VFS in the wasm bridge (only file builtins need it); a Bun run of
  `shell_execute_harness` (the harness runs on qjsm).
- **Theme editor lag, steps and drag (built)**: open: a real terminal check (the mouse was reported not to work; click mode only
  reports presses, so drag could not work), `sgrLines` of qjs-modules costs 61 ms for 2700 cells (a cache of the parsed cells
  per entry would make the preview instant, postponed).
- **Multi-select in the pager lists (`/model health`)** (IN PROGRESS, spec in `doc/ARCHITECTURE.md` openPager bullet "Selecting
  many rows"). Built in `lib/tui/pager.js`. Open: scroll while dragging past an edge, a "select all" entry in the context menu (it
  does not open in a pager), a click on a header to focus its filter. Also open: the usage recording gaps (platform on failed rows,
  test-traffic flag, exploration history); theme editor: a click on a slider should move the focus to the picker (asked, not
  decided).
- **Keyboard help and context menu**: not tried: a real streaming reply from a model, a terminal that does not report right
  clicks. Postponed: a drift test between the table and the base REPL's own keys (copied by hand from qjs-modules `repl.js`, its
  `commands` map) and the pager, session browser and theme editor key handlers; today only the keys that `chat-repl.js` binds are
  checked.
- **Theme editor** (design in `doc/ARCHITECTURE.md` "Theme editor"). Open, in order:
  0. **Panel styles**: not tried in a real terminal, with the live panels (reasoning, tool call) and the net pane open while
     flipping modes. Postponed: a text colour per type. Open, in order (each S):
     a. `tests/test-net-pane.js`: a net card in border mode keeps its outer width and is one row taller than a filled card
        (checked by hand: 30 columns, 6 rows against 5); `legendChip` is a background in fill mode, a foreground colour in border mode.
     b. `tests/test-panel-type.js` (new, needs a tty like the sample test, skips itself when piped): `look.js` `panel({ type })`
        draws `╭` in border mode, no box and a `48;2;` background in fill mode, and an explicit `border`, `background` or `kind`
        wins over the type; find out what an unknown type draws (`panelStyle` gives `{}`, so `widgets.panel` falls back to its own defaults) and fix it to the `info` look if that is a bare box.
     c. `/theme list` shows the mode of a panel row (`[border]` / `[fill]` after the hex) and marks a changed mode with `*`
        (spec in the doc); the line moves into `themeListLine()` of `theme-editor.js` so a test covers it; README `/theme` line.
  1. Look for a flicker of the prompt in a real terminal when the map is built (the prompt listener now sets the prompt once per turn).
  2. Typing a hex value in the picker.
  3. Named themes and light backgrounds (design in the doc first).
  4. Move the colour literals into `palette.js` so they follow the theme: left: the ten of the strength gradient in `repl.js` (`STRENGTH_COLORS`: ten new entries would be needed, decide first), the
     `net-pane.js` card rows and route chips (`ROUTES`, the colours of the chips), `ip-pane.js` and `look.js` ones if any remain; add them to the sample so the test sees them.
  5. Follow a drag on a slider: the editor asks the TUI for mouse mode `drag` while it is open.
  6. Confirm in a long session that no module still caches a colour.
- **Loop control** (design in `doc/ARCHITECTURE.md` "Loop control"): open: fuzzy rules for `grep` and `list_directory` if such loops
  show up; an optional `done` tool for models that call tools reliably. `--max-stale` is not saved in `session.json` (like `--token-budget`).
- **Session management** (design in `doc/ARCHITECTURE.md` "Sessions"): open: the `--resume` temp file stays (it carries `allowPaid`
  and the `--no-*` switches); not tried in a real terminal with a model; `/sessions prune` never ran against real old sessions
  (147 `auto-*` directories exist: `/sessions prune 7` is the first use, by the user).
- **Session browser**: filter and sort by column done 2026-12-09 (the mouse and sharing the code with the pager's `select` are open); open: delete, rename from the list; loading a session that another process runs is
  refused (a takeover would need that process's consent); a pty test of the screen is not automated (only tmux by hand).
- **Install gotcha**: `cmake --install build` alone installs a STALE copy; the installed files are rewritten at configure time, so
  after any edit under `lib/`, `repl.js` or `ctl.js` run `cmake -S . -B build && cmake --install build` (found 2026-12-09).
- **Install gotcha** (lib/ regrouping): run `cmake . && cmake --install .` in **`qjs-lws/build/x86_64-linux-gnu`** when installing from
  qjs-lws (its `lws.so` links libwebsockets statically); the superbuild tree `../build/x86_64-linux-gnu/qjs-lws` has a `lws.so` that needs
  an uninstalled `libwebsockets.so.22` and breaks every `import 'lws'` once installed (happened 2026-12-04). From this repository use
  `cmake -S . -B build && cmake --install build`.

## The order (details of the open IDs)

### 2. Bugs and enablers

- **N1 rest** (H, S) the availability load is cheaper (shared loads, the chain and routing tables once a minute) but still blocks the loop
  0.3 to 1 s; confirm after a restart with `/events lag` that no section is left (`loadAvailability compute`, `JSON.parse`).
- **H3 rest** (H, S) the rest of the wiring of `repl.js` is only testable inside `main()`: move the pure parts into `lib/` as they
  are touched; prerequisite for H1, H2, J1.

### 4. Live verification (one real session each, before building more on top)

Do the terminal pass first, then the gateway passes. Every failure becomes a `BUGS` entry; every pass removes its bullet.

- **C6** (U/H, M) one sitting in a real terminal and tmux: net pane, `SOCKS`/`DIRECT` chips, split-pane keys, live panels, tool call
  panels, pickers and the chooser filter, `/brief save`, sync frames, the reply colour, the hop line, the long
  reasoning panel, Ctrl-O.
- **C1 rest** (H, M) the give-up panel after 3 backoffs and a probe failure with status/code (E7).
- **C2** (H, M) startup likely-routes list, `/model health` columns, `/gateway usage` key spread, persisted quota stand-in,
  dashboard success path.
- **C3** (H, S) key restriction `/model key:ID,ID`: status mark, `/route` refusal, warning for shared platforms.
- **C5** (H, M) a tier 0/1 sweep, the diagnosis steps, the `12k?` busy display, takeover end to end, the prompt-cache question for the fixed needles.
- **C4** (H, M) Tor: `autoExit`, `/proxy keyless fix`, the proxy policy, the PATCH/DELETE key calls, the chips against real sockets;
  tune the 10 minute gap and the "all exhausted" rule. Feeds E4.
- **C7** (H, M) Ollama and Gemini `onMeta` token counts and failed-request records, `OllamaClient` with `tools` and streaming
  `tool_calls`, `/brief` built by the local model.
- **C8** (H, L) agents: `spawn_agent` with `kind`, read-only switch, a worker waiting for approval, `restart_harness`, self-edit dialog,
  `ask_user`, repeat guard, standby switch-over on a real 429/5xx, `phalanx-ctl monitor`.
- **C9** (H, M) `--provider bridge`: names and context meter, standby switch-over, strength, the "/min" label, the dropped-input report.

### 5. Measured failover work (against the health baseline)

- **B1** (H, S) fill the "after" column of the 4.2 table on a full day: failed turns, failed hops (harness exceptions should be 0),
  time to next success, kilo share, retries, rating ties, transient verdict share, used share of verified models.
- **B2 rest** (H, M) list the runs with `attempt` >= 2 from the new rows, write the rule into `ARCHITECTURE.md` section 10, change
  `chatRound`, put the choice in a testable `lib/` function.
- **B3 rest** (H, M) headroom for platforms without a month budget (kilo); needs the load-share term.
- **B4** (H, S to M) the req/day meter feeds the rating and the automatic exit decision; shares the headroom definition with B3.
- **B5** (H/G, S) which tokens `budget.totalUsed` counts (584M of 2.3G vs 876M); then fix the quota bar text.
- **B6** (H, S) repeat the 400/1500 tier 1 rerun for the base `nemotron-3.5-lightning` when it is usable.

### 7. Proxy and exit address (after C4)

- **E4 rest** (H, S) after a few real address changes, adjust `ipLimitedPlatforms`/`clearCooldowns` to the kinds that really lifted.
- **E5** (H, M) `/proxy keyless fix` tests a second model of a provider and turns its steps into `proxy` events.

### 8. Exploration and rating

- **F3** (H, M) queue limited models until their `until` instead of skipping them, report them as "waiting".
- **F6 rest** (H, S) the TCP check goes to the gateway, make it connect to the model's upstream where the gateway exposes it.
- **F4** (H, M) decide on the explored identity: tier 0/1 no longer collect it; either re-add a cheap identity field and use it for routing, or drop the idea and the stale wording.
- **F10** (H, M) save `/model a,b,c` and the last sweep with the session, show them in `/status`, accept a sweep list split over lines, show the request-rate window in `/model next`.
- **F11** (H, M) one flexible column in `compactTable` tables, more selectable pagers, numeric and regex filters, mouse selection, `test-pager-select.js` under a pty in `smoke.sh`.
- **F12** (H, M) `/gateway` details: exact day reset, IP limits, `/model list FILTER`, narrow-terminal layout of `/gateway limited`, gateway features not exposed (fusion, cache/compress headers, profiles).
- **F9** (H, M) a benchmark table by model family as a tie-break for strength; replace the hard-coded `MODEL_STRENGTH_PATTERNS`.
- **F8** (H, M, after a week of data) fit the rating weights to `usage.jsonl`; add the gateway-usage evidence term; map provider rows to catalog ids.
- **F1** (H, M, after C7) probe Ollama and Gemini with tier 0 when selected.

### 9. Events, statistics, persistence

- **G1 rest** (H, S each) more events: learned cooldowns, rating moves of 10 or more, key quota, quota stand-in replaced, keyless fix steps, provider status changes, standby as sub-agent.
- **G2** (H, M) read `quota.jsonl` back (a trend for `/gateway forecast` and B4); mark the preloaded quota as stale in the status bar.
- **G4** (H, M) config cleanup: briefs to the cache, restore the `/model` cycle position, `/rename` moves the session files, migrate old `<model>.json/.log`, debug logs out of the cwd, tests for `lib/session/session-cache.js` and the env parser.
- **G6** (H, M) verbose panels and net-pane labels for the local-model calls (`/handoff`, `/compact`, `/handoff-model`, `/each`); cap the `/brief` panel.

### 10. Terminal UI

- **H7** (H, S each) `/context` subcommands for `/log`, a quips switch, the "thinking:" label, in-transcript panel scroll, other Alt-PgUp/PgDn sequences, the scrollback push at start, wrapped status line, Ctrl-C while a stream flows, lws connections in `/split status`.
- **H2 rest** (H, M) pin the exploration panels, close every tool panel on a throw (after H3 rest); not yet watched in a real terminal with streaming and live panels open: a row that streams is still repainted whole by `write()`.
- **H1** (H, M) net pane: scrolling, a fixed 90 s bar replaced by the client's timeouts, reply tails, a better request-to-socket pairing, an `explore` filter, naming the key, short subjects for handoff prompts.
- **H6** (H, M) verbose colouring: per-language highlighting, `/last` and plain `--verbose` lines, diff view of edit calls, panel history limit, Ctrl-O in plain mode.
- **H8** (Q, M) move `piped`, `termWidth`, `wrapHanging`, `Pager`, `colorJson`, `MarkdownStream` to qjs-modules `terminal`; check the installed qjsm has the faster width functions. (`lib/tui/shared-spinner.js` stays here.)
- **H4, H5** (H, L each) kitty keyboard and focus events; the line editor (`terminal.LineEditor` vs turning `showColors` on). Decide on the editor first; both need a kitty terminal to check.

### 11. Files, context, compaction

- **I1** (H, S each) attachment limits as an option and command, a 100 KB allowance for named files, absolute paths under an extra root; a `/noattach` or a leading `!` prefix.
- **I3** (H, M) compaction accuracy: real token counts as the trigger, a gateway model as summarizer, pinned skills, gentler cuts of a single long turn.
- **I4** (H, M) takeover: abort an expensive in-flight request, hold sub-agents too.
- **I5** (H, M) a handoff-aware prompt budget for duck (16000 characters); `tools: false` in `/v1/models` so the repl switches to `--no-tools` by itself.
- **I6** (H, M, needs live runs) a periodic tool-use reminder, an "already shown" set, cached directory reads, show the `.so` project guess to the model, verify the shorter system prompt on a gateway model.

### 12. Agents, peers, providers

- **J5 rest** (H, S) Gemini has no delegation; N waiting `qjsm` processes after N restarts are documented only (no `execve`); a session started before the AF_UNIX fix holds the abstract socket name. Done 2026-12-09: cancel of a running peer task, the automatic notes check, `/mode` reaches the worker's info already (`setMode`); decided: the primary is not told the candidates (token cost).
- **J6 rest** (H, S) plugin skills (`~/.claude/plugins`) and a skill's `allowed-tools` / `argument-hint` are still ignored. Done 2026-12-09: `load_skill` and the skills list in the system prompt. Check live: does a small model load the right skill, and is the ~15-line list worth its tokens.
- **J1** (H, L, after H3 and J3) several conversations in one process (an `Agent` class, per-agent state, an agent list in the TUI).
- **J2** (H, M, after J1) `phalanx-ctl -a NAME` and a `multi` NDJSON mode.
- **J4** (H, L, research first) Claude Code as a provider through headless `claude -p` stream-json; verify `--resume` with stream-json and Agent SDK attach first. Proposed 2026-12-03, not agreed or started: a throwaway spike that spawns `claude -p --input-format stream-json --output-format stream-json`, two turns with `--resume`, prints the events; then choose between a pure-model provider (Claude's tools off, phalanx's tool format) and a front-end over Claude's own loop. Never read the subscription's OAuth token out of `~/.claude/`.

### 13. Bridge (when chat-bridge work resumes)

- **K2** (H, S) start the browser or print it clearly, no stray bridge child after a hard kill, a `--new-tabs` option.
- **K3** (H, S) a strength table for the bridge sites; the standby switch-over for a bridge (after C9).
- **K1** (H, L) the backend interface: `lib/gateway.js` with freellmapi and bridge backends, and chat-bridge serving the metadata.
- **K4** (H, S) the bridge names the chats it creates (`cb-xxxxxx <session>`, `GET /v1/chats`): show the designator of the session's
  chat in `/status`, and look the chat up by session after a restart of the bridge (the bridge does not keep a chat's history across
  a restart yet; decide where that history lives first).

### 14. Coding quality of the models (need a model to test against)

Decided 2026-12-04: the local Ollama models (only the small ones: `gemma4:e4b`, `qwen3.5:9b`, `qwen3:4b-instruct`) are used only to write the summaries of compaction and handoff, never as the coding model; coding quality is judged on the gateway models.

- **L6** (H, S) re-test piped input at `ask_user` and `[y/N]` (the 90 s timeout at EOF).
- **L3** (H, S) `think` per round, Gemini `thinkingLevel`, longer retries on a busy 503, several `for_each` items per request.
- **L4** (H, M) a rename across files (grep, `for_each(files)`, build step).
- **L7** (H, S) the comment task on other providers; check the free tiers at the provider.
- **M1** (H, S, needs a model) re-run the binding demo and record the result in the README demo section.

### 15. Continuous

- **M3** keep the docs true: `README.md` and `/help` agree; a new slash command touches the six places of `ARCHITECTURE.md` section 16; update this file and the plan when a task closes.
