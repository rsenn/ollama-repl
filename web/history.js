/* history: the saved conversation of a session (the session cache, lib/session/session-cache.js), for the web console.
 * Pure file reading, so tests can import it (tests/test-web-history.js). */
import fs from 'fs';

export const HISTORY_KEEP = 200;   // messages sent on attach; the page says how many are older
export const LOG_KEEP = 400;       // panel and note lines of transcript.jsonl (lib/session/transcript.js)
const cacheDirs = () => ['phalanx', 'ollama-repl'].map(n => `${process.env.XDG_CACHE_HOME || `${process.env.HOME}/.cache`}/${n}`);
const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

const real = p => { try { return fs.realpathSync(p); } catch { return p; } };

/* a session.json with a conversation in it (a fresh session holds only its system message) */
const hasChat = d => readJson(`${d}/session.json`)?.messages?.some(m => m.role != 'system');

/*
 * the cache directory of a session: the one named like it (--name), else the project's own (key <basename>-<hash>,
 * its state.json holds the real root), newest first. A session called by its model or a git branch name has no
 * directory of that name.
 */
export function historyDir(info) {
  const key = String(info.name).replace(/[^\w.@+-]/g, '_');   // sessionKey({ name })
  const named = cacheDirs().map(c => `${c}/sessions/${key}`).find(hasChat);
  if(named) return named;

  const dir = info.root && info.cwd && !info.root.startsWith('/') ? `${info.cwd}/${info.root}` : info.root ?? info.cwd ?? '';   // root is often '.'
  const root = dir ? real(dir) : '';
  const base = root.replace(/\/+$/, '').split('/').pop().replace(/[^\w.@+-]/g, '_');
  if(!root || !base) return '';

  const found = [];
  for(const c of cacheDirs()) {
    let names = [];
    try { names = fs.readdirSync(`${c}/sessions`); } catch {}
    for(const n of names) {
      const d = `${c}/sessions/${n}`;
      if(!n.startsWith(`${base}-`) || !hasChat(d)) continue;
      if(readJson(`${d}/state.json`)?.root !== root) continue;
      found.push({ d, at: fs.statSync(`${d}/session.json`).mtimeMs });
    }
  }

  return found.sort((a, b) => b.at - a.at)[0]?.d ?? '';
}

/* the TUI log besides the conversation (panels, notes, reasoning): the last LOG_KEEP lines of transcript.jsonl, a later line with the same id replaces the earlier one */
export function loadLog(d) {
  let text = '';
  try { text = fs.readFileSync(`${d}/transcript.jsonl`, 'utf8'); } catch { return []; }

  const byId = new Map();
  const out = [];

  for(const line of text.split('\n').slice(-LOG_KEEP * 3)) {
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }

    if(ev.id && byId.has(ev.id)) out[byId.get(ev.id)] = ev;
    else {
      if(ev.id) byId.set(ev.id, out.length);
      out.push(ev);
    }
  }

  return out.slice(-LOG_KEEP);
}

/*
 * the saved conversation (system messages and full prompts included, `i` = its index), the TUI log lines (`n` = the
 * message count when printed: it belongs before message n) and the saved verbose setting of a session, or null
 */
export function loadHistory(info) {
  const d = historyDir(info);
  const conv = d && readJson(`${d}/session.json`);

  if(!conv?.messages) return null;

  const all = conv.messages.map(({ role, content, name, toolCalls }, i) => ({ i, role, content, name, toolCalls }));
  const data = all.slice(-HISTORY_KEEP);
  const from = data[0]?.i ?? 0;

  return {
    total: all.length,
    data,
    log: loadLog(d).filter(e => (e.n ?? 0) >= from),
    verbose: readJson(`${d}/state.json`)?.settings?.verbose ?? null,
  };
}
