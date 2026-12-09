/**
 * ingest: the files a sub-agent model reads without calling tools (doc/ARCHITECTURE.md, "Ingest").
 *
 * ```js
 * const { files, skipped } = collectIngestFiles(['doc/', 'README.md', 'src/*.js'], root);   // [{ path, text, cut }]
 * ingestPrompt('which synthesis methods are named?', files[0])    // the one request for that file
 * foldNotes([{ path: 'a.md', answer: '- modal synthesis' }, { path: 'b.md', answer: 'NOTHING' }])
 *   // { text: 'a.md: - modal synthesis', read: 2, found: 1 }
 * ```
 */
import { loadFile } from 'std';
import { fileMode, globMatch, isGlobPattern, walk } from '../match.js';

const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;

export const MAX_FILES = 40;
const HEAD = 8 * 1024;
const TAIL = 4 * 1024;
export const MAX_NOTES_CHARS = 6000;

const SKIP = /(^|\/)(node_modules|\.git|build[^/]*|dist|out)\/|\.min\.(js|css)$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|xz|so|o|a|wasm|bin|woff2?|ttf|sqlite3?|db)$/i;

/** the path under the root, "./" and a leading root removed */
const rel = (p, root) => p.replace(/^\.\//, '').replace(root === '.' ? /^$/ : new RegExp(`^${root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`), '');

/**
 * The text files named by `paths` (a file, a directory = its text files recursively, or a glob), de-duplicated, at most `max`.
 * A long file is cut to its head and tail (`cut` is true).
 *
 * @param {string[]} paths
 * @param {string} root
 * @param {number} [max]
 * @returns {{files: {path: string, text: string, cut: boolean}[], skipped: string[], more: number}}
 */
export function collectIngestFiles(paths, root = '.', max = MAX_FILES) {
  const names = new Set();
  const skipped = [];
  const at = p => (root === '.' ? p : `${root}/${p}`);

  for(const raw of paths ?? []) {
    const p = String(raw).trim().replace(/^\.\//, '');
    if(!p) continue;

    if(isGlobPattern(p)) for(const f of globMatch(p, root)) names.add(f);
    else {
      const mode = fileMode(at(p));

      if(mode === 0) skipped.push(`${p} (not found)`);
      else if((mode & 0o170000) === S_IFDIR) for(const f of walk(at(p.replace(/\/$/, '') || '.'), root)) names.add(rel(f, root));
      else if((mode & 0o170000) === S_IFREG) names.add(p);
      else skipped.push(`${p} (not a regular file)`);
    }
  }

  const all = [...names].filter(f => !SKIP.test(f)).sort();
  const files = [];

  for(const path of all) {
    if(files.length >= max) break;

    const text = loadFile(at(path));

    if(text == null || text.includes('\0')) {
      skipped.push(`${path} (unreadable or binary)`);
      continue;
    }

    const cut = text.length > HEAD + TAIL;
    files.push({ path, text: cut ? `${text.slice(0, HEAD)}\n... (middle cut) ...\n${text.slice(-TAIL)}` : text, cut });
  }

  return { files, skipped, more: Math.max(0, all.length - files.length - skipped.filter(s => !/not found|not a regular/.test(s)).length) };
}

/** the one request for one file: no tools, an answer from the text only, short */
export const ingestPrompt = (task, file) => `${task}

Answer from the text below only. At most 4 short lines. If the text has nothing for this, answer exactly NOTHING.

FILE: ${file.path}${file.cut ? ' (long: head and tail shown)' : ''}
${file.text}`;

/** true when a model's answer says the file had nothing */
export const isNothing = answer => !String(answer ?? '').trim() || /^\W*nothing\W*$/i.test(String(answer).trim());

/**
 * The answers as `path: notes` lines, files with nothing counted only, the text cut at `max` characters.
 *
 * @param {{path: string, answer: string}[]} notes
 * @returns {{text: string, read: number, found: number}}
 */
export function foldNotes(notes, max = MAX_NOTES_CHARS) {
  const found = notes.filter(n => !isNothing(n.answer));
  let text = found.map(n => `${n.path}: ${String(n.answer).trim().replace(/\n+/g, '\n  ')}`).join('\n');

  if(text.length > max) text = `${text.slice(0, max)}\n... (cut: ${found.length} files had findings, the notes of the last ones are left out)`;

  return { text, read: notes.length, found: found.length };
}
