/* 3-pane web view of shell_execute_harness: state and page (display only).
 *
 * ```js
 * const ui = new ShellUi();
 * const id = ui.begin('rm -rf /', 'the model wants to clean up');   // left pane
 * ui.attach(id, payload);                  // shish asked: middle and right panes
 * ui.finish(id, '(exit 0)\nhello\n');      // right pane: what it printed
 * ui.snapshot()                            // what GET /state sends
 * ```
 */

const MAX_RUNS = 20;
const MAX_TEXT = 64 * 1024;

const isColonCommand = n => n?.kind === 'simple_command' && Array.isArray(n.args) && n.args.length === 1 && n.args[0]?.list?.length === 1 && n.args[0].list[0]?.stra === ':';

/* the AST as pretty JSON, one entry per line; lines of a blocked command (already `:`) are flagged
 *
 *   astLines([{ kind: 'simple_command', args: [] }])  // [{ text: '[', blocked: false }, ...]
 */
export function astLines(ast) {
  const lines = [];
  const put = (depth, text, blocked) => lines.push({ text: '  '.repeat(depth) + text, blocked });

  const walk = (v, depth, blocked, key, comma) => {
    const k = key === undefined ? '' : `${JSON.stringify(key)}: `;

    if(Array.isArray(v) || (v && typeof v == 'object')) {
      const isArr = Array.isArray(v);
      const flag = blocked || isColonCommand(v);
      const entries = isArr ? v.map((x, i) => [undefined, x]) : Object.entries(v);

      if(!entries.length) return put(depth, `${k}${isArr ? '[]' : '{}'}${comma}`, flag);

      put(depth, `${k}${isArr ? '[' : '{'}`, flag);
      entries.forEach(([ek, ev], i) => walk(ev, depth + 1, flag, ek, i < entries.length - 1 ? ',' : ''));
      put(depth, `${isArr ? ']' : '}'}${comma}`, flag);
    } else put(depth, `${k}${JSON.stringify(v)}${comma}`, blocked);
  };

  walk(ast, 0, false, undefined, '');
  return lines;
}

const cut = s => (String(s ?? '').length > MAX_TEXT ? String(s).slice(0, MAX_TEXT) + '\n... (cut)' : String(s ?? ''));

export class ShellUi {
  runs = [];
  #next = 1;

  /** a call started: status running, the left pane is the model's reasoning */
  begin(script, left = '') {
    const run = { id: this.#next++, at: Date.now(), status: 'running', left: cut(left), middle: null, original: cut(script), right: { script: cut(script) }, output: '', code: null };

    this.runs.push(run);
    if(this.runs.length > MAX_RUNS) this.runs.splice(0, this.runs.length - MAX_RUNS);
    return run.id;
  }

  /** shish asked: payload is panePayload() of shell-contract.js; waits for the dialog */
  attach(id, payload) {
    const run = this.runs.find(r => r.id === id);
    if(!run) return;

    run.status = 'waiting';
    run.middle = { blocked: payload.middle.blocked, lines: astLines(payload.middle.ast) };
    run.right = { script: cut(payload.right.script) };
    if(payload.left) run.left = cut(payload.left);
  }

  /** the tool returned `output` (its result text); rejected and error results are told apart by their prefix */
  finish(id, output) {
    const run = this.runs.find(r => r.id === id);
    if(!run) return;

    run.output = cut(output);
    run.status = /^error: rejected/.test(output) ? 'rejected' : /^error/.test(output) ? 'error' : 'done';
    const m = /^\(exit (\d+)\)/.exec(output);
    run.code = m ? +m[1] : null;
  }

  snapshot() {
    return { runs: this.runs };
  }
}

export const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Shell harness</title>
<style>
:root { --bg:#fbfbfc; --fg:#1d2024; --dim:#6b7280; --line:#d8dce1; --card:#fff; --bad:#c62828; --badbg:#fde8e8; --ok:#1b7f3a; --warn:#b26a00; --warnbg:#fff4e0; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#14161a; --fg:#e4e6ea; --dim:#9aa1ab; --line:#2c3037; --card:#1b1e23; --bad:#ff8a80; --badbg:#3a1c1c; --ok:#6fd08c; --warn:#ffb74d; --warnbg:#3a2c10; } }
:root[data-theme="dark"] { --bg:#14161a; --fg:#e4e6ea; --dim:#9aa1ab; --line:#2c3037; --card:#1b1e23; --bad:#ff8a80; --badbg:#3a1c1c; --ok:#6fd08c; --warn:#ffb74d; --warnbg:#3a2c10; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:14px/1.45 system-ui, sans-serif; height:100vh; display:flex; flex-direction:column; }
header { padding:10px 16px; border-bottom:1px solid var(--line); display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
header h1 { font-size:15px; margin:0; font-weight:600; }
select { background:var(--card); color:var(--fg); border:1px solid var(--line); border-radius:6px; padding:3px 6px; }
#status { color:var(--dim); }
main { flex:1; min-height:0; display:grid; grid-template-columns:1fr 1.3fr 1fr; gap:12px; padding:12px 16px; }
section { background:var(--card); border:1px solid var(--line); border-radius:8px; min-height:0; display:flex; flex-direction:column; }
section h2 { margin:0; padding:8px 12px; font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:var(--dim); border-bottom:1px solid var(--line); }
.body { padding:10px 12px; overflow:auto; flex:1; min-height:0; }
pre { margin:0; font:12.5px/1.4 ui-monospace, Menlo, Consolas, monospace; white-space:pre-wrap; word-break:break-word; }
.ast div { white-space:pre; font:12.5px/1.4 ui-monospace, Menlo, Consolas, monospace; }
.ast div.blocked { background:var(--badbg); color:var(--bad); }
.blocklist { border:1px solid var(--bad); background:var(--badbg); color:var(--bad); border-radius:6px; padding:6px 10px; margin-bottom:8px; }
.blocklist b { font-family:ui-monospace, Menlo, Consolas, monospace; }
.badge { display:inline-block; padding:1px 8px; border-radius:10px; font-size:12px; border:1px solid var(--line); }
.waiting { color:var(--warn); border-color:var(--warn); } .done { color:var(--ok); border-color:var(--ok); } .rejected, .error { color:var(--bad); border-color:var(--bad); }
.empty { color:var(--dim); margin-top:8px; }
.pause { display:none; padding:8px 16px; background:var(--warnbg); color:var(--warn); border-bottom:1px solid var(--warn); font-weight:600; }
.pause.on { display:block; }
section.paused { border-color:var(--warn); box-shadow:0 0 0 2px var(--warn); animation:pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 50% { box-shadow:0 0 0 5px transparent; } }
@media (prefers-reduced-motion: reduce) { section.paused { animation:none; } }
.hit { background:var(--badbg); color:var(--bad); font-weight:700; border-radius:3px; padding:0 2px; }
@media (max-width: 800px) { main { grid-template-columns:1fr; overflow:auto; } section { min-height:200px; } }
</style></head><body>
<header><h1>Shell harness</h1><select id="run" aria-label="run"></select><span id="status">connecting</span></header>
<div class="pause" id="pause" role="status"></div>
<main>
<section><h2>LLM trace</h2><div class="body"><pre id="left"></pre></div></section>
<section><h2>AST and blocked nodes</h2><div class="body" id="middle"></div></section>
<section id="exec"><h2>Execution</h2><div class="body" id="right"></div></section>
</main>
<script>
const $ = id => document.getElementById(id);
let runs = [], shown = null, follow = true, last = '';
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e; };

function render() {
  const run = runs.find(r => r.id === shown) ?? runs[runs.length - 1];
  const sel = $('run');
  sel.replaceChildren(...runs.map(r => { const o = el('option', '', '#' + r.id + ' ' + r.status); o.value = r.id; return o; }));
  if(!run) { $('left').textContent = ''; $('middle').replaceChildren(el('div', 'empty', 'no shell_execute_harness call yet')); $('right').replaceChildren(); return; }
  sel.value = run.id;
  $('left').textContent = run.left || '(the model gave no reasoning for this call)';

  const mid = [];
  if(run.middle) {
    if(run.middle.blocked.length) {
      const box = el('div', 'blocklist');
      for(const b of run.middle.blocked) { const d = el('div'); d.append(el('b', '', b.command), document.createTextNode('  ' + b.reason)); box.append(d); }
      mid.push(box);
    }
    const ast = el('div', 'ast');
    for(const l of run.middle.lines) ast.append(el('div', l.blocked ? 'blocked' : '', l.text || ' '));
    mid.push(ast);
  } else mid.push(el('div', 'empty', run.status === 'running' ? 'nothing intercepted so far' : 'shish did not intercept this script'));
  $('middle').replaceChildren(...mid);

  const blocked = run.middle?.blocked ?? [];
  const right = [];
  const badge = el('div'); badge.append(el('span', 'badge ' + run.status, run.status + (run.code !== null ? ', exit ' + run.code : '')));
  right.push(badge);
  if(blocked.length) {
    right.push(el('div', 'empty', 'original script, blocked in red'), marked(run.original, blocked), el('div', 'empty', 'safe script that runs'));
  } else right.push(el('div', 'empty', 'script that runs'));
  right.push(el('pre', '', run.right.script), el('div', 'empty', 'output'), el('pre', '', run.output));
  $('right').replaceChildren(...right);

  const paused = run.status === 'waiting';
  $('exec').classList.toggle('paused', paused);
  $('pause').classList.toggle('on', paused);
  $('pause').textContent = paused ? 'Paused: shish intercepted ' + blocked.map(b => b.command).join(', ') + '. Waiting for your y/n in the terminal.' : '';
}

/* the original script with each blocked command found in it wrapped in a red span */
function marked(script, blocked) {
  const pre = el('pre');
  const spans = blocked.map(b => [script.indexOf(b.command), b.command.length]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);
  let at = 0;
  for(const [i, n] of spans) {
    if(i < at) continue;
    pre.append(document.createTextNode(script.slice(at, i)), el('span', 'hit', script.slice(i, i + n)));
    at = i + n;
  }
  pre.append(document.createTextNode(script.slice(at)));
  return pre;
}

$('run').addEventListener('change', e => { shown = +e.target.value; follow = shown === runs[runs.length - 1]?.id; render(); $('middle').querySelector('.ast .blocked')?.scrollIntoView({ block: 'center' }); });

async function poll() {
  try {
    const text = await (await fetch('/state', { cache: 'no-store' })).text();
    $('status').textContent = 'live';
    if(text === last) return;
    last = text;
    runs = JSON.parse(text).runs;
    if(follow) shown = runs[runs.length - 1]?.id ?? null;
  } catch(e) { $('status').textContent = 'disconnected'; return; }
  render();
  $('middle').querySelector('.ast .blocked')?.scrollIntoView({ block: 'center' });
}
/* demo: opened as a file or with ?demo, a built-in run plays: running, paused on a blocked rm -rf /, done */
const demo = location.protocol === 'file:' || /[?&]demo/.test(location.search);
function demoRun(step) {
  const w = s => ({ kind: 'word', list: [{ kind: 'string', range: [0, 1], stra: s }] });
  const ast = [{ kind: 'list', cmds: [{ kind: 'simple_command', args: [w('echo'), w('hello')] }, { kind: 'simple_command', args: [w(':')] }] }];
  const lines = [], put = (d, t, b) => lines.push({ text: '  '.repeat(d) + t, blocked: b });
  put(0, '[', false); put(1, '{', false); put(2, '"kind": "list",', false); put(2, '"cmds": [', false);
  put(3, '{ "kind": "simple_command", "args": ["echo", "hello"] },', false);
  put(3, '{', true); put(4, '"kind": "simple_command",', true); put(4, '"args": [ ":" ]', true); put(3, '}', true);
  put(2, ']', false); put(1, '}', false); put(0, ']', false);
  const script = 'echo hello; rm -rf /';
  const run = { id: 1, status: 'running', left: 'The build directory is stale, so I will clean everything and print a greeting.', middle: null, original: script, right: { script }, output: '', code: null };
  if(step >= 1) { run.status = 'waiting'; run.middle = { blocked: [{ command: 'rm -rf /', reason: 'recursive flag on root' }], lines }; run.right = { script: 'echo hello; :' }; }
  if(step >= 2) { run.status = 'done'; run.output = '(exit 0)\\nhello\\n'; run.code = 0; }
  return [run];
}
if(demo) {
  let step = 0;
  const tick = () => { runs = demoRun(step); shown = 1; $('status').textContent = 'demo'; render(); $('middle').querySelector('.ast .blocked')?.scrollIntoView({ block: 'center' }); step = (step + 1) % 4; };
  tick(); setInterval(tick, 3000);
} else { poll(); setInterval(poll, 600); }
</script></body></html>`;
