# TASK: Optimize `ollama-repl` Harness for Token and Request Efficiency

## CORE OBJECTIVE
Refactor the agent harness (C/QuickJS stack) to drastically reduce the number of LLM requests and token consumption during project maintenance and code patching.

## OBSERVED BOTTLENECKS (To Fix)

### 1. Stateful Shell Execution
- **Problem:** `run_command` spawns a fresh subshell for every tool call. Commands like `source ./cfg-cmake.sh` and `cd build/` do not persist. The LLM wastes massive amounts of tokens wrapping every command in `bash -c 'source ... && cd ... && make'`.
- **Fix:** Implement a persistent PTY or a stateful shell session for `run_command`. Let `cd` and `source` persist across tool calls so the LLM can just send `make` or `./configure`.

### 2. Command Timeouts
- **Problem:** The harness has a hardcoded, short timeout for `run_command`. When the LLM runs `make`, the harness kills it prematurely, returning empty output. The LLM then wastes 3-4 requests retrying with `timeout 300` workarounds before hitting the loop guardrail.
- **Fix:** Add a `timeout_seconds` parameter to the `run_command` tool schema. Allow the LLM to request up to 300+ seconds for compilation tasks in a single request.

### 3. Loop Guardrail Amnesia
- **Problem:** The loop detection (`no new information for 4 rounds - tools withdrawn`) works great to save tokens, but when it trips, the LLM loses its current sub-goal (e.g., "build shutil"). It reverts to older context and wastes requests.
- **Fix:** When the guardrail trips, automatically inject a system message reminding the LLM of its most recent explicit goal: *"Tool use paused. Your last active goal was [X]. State your next step."*

### 4. `read_file` Cache Lock-in
- **Problem:** The `read_file` tool caches results. If the LLM tries to re-read a file (even with a different offset range), the harness rejects it as a `[!] repeated read_file call`. The LLM then wastes tokens pivoting to `run_command` with `cat` or `sed` just to bypass the cache.
- **Fix:** Add a `force=true` boolean parameter to the `read_file` tool schema to explicitly bypass the cache, or stop treating overlapping reads as a loop condition.

### 5. Tool Output Bloat (SOLVED VIA `rtk`)
- **Problem:** Heavy commands like `make` and `grep -r` dump thousands of tokens of compiler noise into the context window, causing the context to hit the limit and triggering unnecessary compaction.
- **Fix:** Integrate `rtk` (a high-performance CLI proxy) directly into the harness's `run_command` pipeline.
  - For C/C++ builds, route commands through `rtk err make` (only show errors/warnings) or `rtk test make check`.
  - For searching, route through `rtk grep` or `rtk rg`.
  - Add a global configuration option in the harness: `USE_RTK_PROXY=true`. When enabled, the harness automatically prepends `rtk` to supported commands before executing them.

## DEFINITION OF DONE
Do not yield control until these 5 bottlenecks are resolved in the harness code. The expected result is that a standard "build and fix" workflow uses 80% fewer tokens and 50% fewer requests.
