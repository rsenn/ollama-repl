/**
 * rel-path: paths are shown short, for display only: under the session directory as ./rel, under the home
 * directory as ~/rel.
 *
 * ```js
 * setDisplayRoot('/work/proj');
 * relPaths('cat /work/proj/lib/a.js /etc/x');   // 'cat ./lib/a.js /etc/x'
 * relPaths('cd /work/proj');                    // 'cd .'
 * relPaths('/work/proj2/a');                    // unchanged (a different directory)
 * relPaths('/home/me/Desktop/a.txt');           // '~/Desktop/a.txt' (HOME=/home/me)
 * ```
 *
 *   string   root  the session directory (several spellings may be set: the path and its realpath)
 *   string   text  any text that may mention paths
 *   boolean  mark  put MARK_ON/MARK_OFF around each rewritten path (see paintMarks)
 *
 *   returns  relPaths: text with every path under a root written relative to it
 */
import { getenv } from 'std';

let roots = [];
let home = null;   // null: read HOME at first use; setDisplayHome('') turns the ~ rewrite off

export function setDisplayHome(dir) {
  home = dir === undefined ? null : String(dir).replace(/\/+$/, '');
}

export function setDisplayRoot(...dirs) {
  roots = [...new Set(dirs.filter(d => typeof d == 'string' && d.startsWith('/')).map(d => d.replace(/\/+$/, '')))].filter(Boolean).sort((a, b) => b.length - a.length);
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const MARK_ON = '\uE000';
export const MARK_OFF = '\uE001';

export function relPaths(text, mark = false) {
  let s = String(text ?? '');
  if(!s.includes('/')) return s;

  const wrap = p => (mark ? `${MARK_ON}${p}${MARK_OFF}` : p);

  /* not preceded by a path character (so /x/ROOT stays), followed by / or the end of the path */
  for(const r of roots)
    s = s.replace(new RegExp(`(?<![\\w.~/-])${esc(r)}(?:/(?=[^\\s/])([^\\s"'\`<>)\\]]*)|/?(?![\\w.-]))`, 'g'), (m, rest) => wrap(rest !== undefined ? `./${rest}` : '.'));

  const h = home ?? (getenv('HOME') ?? '').replace(/\/+$/, '');

  if(h) s = s.replace(new RegExp(`(?<![\\w.~/-])${esc(h)}(?:/(?=[^\\s/])([^\\s"'\`<>)\\]]*)|/?(?![\\w.-]))`, 'g'), (m, rest) => wrap(rest !== undefined ? `~/${rest}` : '~'));
  return s;
}

/* wrapped lines of marked text: each marked path in `on`, back to `off` after it; a path cut by the wrap is
   reopened on the next line */
export function paintMarks(lines, on, off) {
  let open = false;
  return lines.map(l => {
    const t = (open ? MARK_ON : '') + l;
    open = t.lastIndexOf(MARK_ON) > t.lastIndexOf(MARK_OFF);
    return t.replaceAll(MARK_ON, on).replaceAll(MARK_OFF, off) + (open ? off : '');
  });
}
