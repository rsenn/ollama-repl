# Project exploration: `/brief` modes, measurements, decisions

How a local instruct model (`qwen3:4b-instruct` on Ollama) obtains a project brief, what it costs, and what to
change. Design of the loop: `doc/ARCHITECTURE.md`, "Project exploration". Code: `lib/project/explore.js`,
`lib/project/project-brief.js`. Re-run the numbers: `qjsm tools/brief-bench.js ROOT...`.

## Modes

| mode | what the model does | harness does |
|---|---|---|
| `/brief` (condense) | condenses the ranked docs (up to 40) one call per long file, then merges | picks docs (`pickDocs`), renders the tree |
| `/brief explore` | explores with `list_directory`, `read_file`, `grep` | lists the root, demands 3 reads, caps rounds, last round without tools |
| explore + preload 3 (`preload: 3` option, not yet in `/brief`) | as explore | also reads the 3 top docs before the first model turn |

## Benchmark 2026-12-09 (phalanx root, size 6000, one run each, temperature 0.2)

| mode | time | rounds | tokens | brief | grounded paths |
|---|---|---|---|---|---|
| condense | 651 s | - | not counted | 7224 chars | 1/1 |
| explore | 53 s | 7 | 47,250 | 4838 chars | 0/1 |
| explore + preload 3 | 8 s | 2 | 4,923 | 3845 chars | 15/17 |

Reading of it:
- condense is by far the slowest (40 docs, sequential calls, merge passes): 11 minutes for a brief that is no better.
- plain explore wasted rounds on `grep` and on listing, and reached the answer after 7 rounds and 47k tokens.
- preloading the top docs gave the best brief in 8 s and a tenth of the tokens: the model starts with the facts and
  needs one tool round at most. Its layout and entry points named real files (`repl.js`, `ctl.js`, `web/app.js`).
- caveats: one run each, a 4B model is not deterministic; "grounded" counts backticked path-like tokens that exist,
  so a brief written with bold names scores 0/1 (explore) and says nothing about those names. Read the briefs too.

Earlier single runs of `/brief explore` (without preload): phalanx 5 rounds / 28k tokens / 17 s; qjs-lws 6 / 31k /
17 s; one-time-pad hit the 10-round cap (the model grepped for 9 rounds), which is why the last round has no tools.

Same benchmark on qjs-lws (size 6000, one run each):

| mode | time | rounds | tokens | brief | grounded paths |
|---|---|---|---|---|---|
| condense | 687 s | - | not counted | 7219 chars | 0/0 |
| explore | 24 s | 6 | 29,717 | 3226 chars | 19/21 |
| explore + preload 3 | 8 s | 2 | 5,714 | 2796 chars | 10/10 |

Same pattern as phalanx: preload is 3x faster and uses 5x fewer tokens than plain explore; condense takes 11 minutes.
Condense scores 0/0, so the grounding check says nothing about it.

## Findings that are not about speed

- **File listing was wrong for big trees** (fixed 2026-12-09, `listFiles`): `runCommand` cuts its output at 32 KB and
  splices a marker in; the marker, cut paths and `find` stderr became "files" in the brief. Any repo over about 600
  files. Now through a temp file (`tests/test-brief-list.js`).
- **Container roots are not handled.** `/mnt/data/Projects/physical-modelling` has 384 subdirectories (368 git repos,
  more than 100,000 files, no `.git` at the root). `listFiles` falls back to `find | head -5000`, which covers only
  the first directories in `find` order, so the brief describes `RF-Tines` (1 of 384 projects) as the project. Explore
  took 64 s for it.

## Recommendations

1. **Make preload the default of `/brief explore`** (3 docs by `pickDocs` order, then the model decides). Costs one
   option change and one test; the measured gain is 6.5x in time and 10x in tokens against plain explore.
2. **Retire condense as the default** once preload is in; keep it as `/brief condense` for a model that cannot call
   tools.
3. **Container mode** for a root with no `.git` and many child repos: skip the recursive `find`, list the children with
   a one-line identity each (README first line, `package.json` name, file count from `git -C child ls-files`), group
   them, and tell the model to explore one child at a time. Harness-only first (no model call per child); a model
   summary per child is the optional second step. Not built.
4. **Judge quality, not only speed**: read 3 briefs by someone who knows the projects before deciding the default.
