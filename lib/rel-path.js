/**
 * rel-path: absolute paths inside the session directory are shown relative, for display only.
 *
 * ```js
 * setDisplayRoot('/work/proj');
 * relPaths('cat /work/proj/lib/a.js /etc/x');   // 'cat lib/a.js /etc/x'
 * relPaths('cd /work/proj');                    // 'cd .'
 * relPaths('/work/proj2/a');                    // unchanged (a different directory)
 * ```
 *
 *   string  root  the session directory (several spellings may be set: the path and its realpath)
 *   string  text  any text that may mention paths
 *
 *   returns  relPaths: text with every path under a root written relative to it
 */
let roots = [];

export function setDisplayRoot(...dirs) {
  roots = [...new Set(dirs.filter(d => typeof d == 'string' && d.startsWith('/')).map(d => d.replace(/\/+$/, '')))].filter(Boolean).sort((a, b) => b.length - a.length);
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function relPaths(text) {
  let s = String(text ?? '');
  if(!roots.length || !s.includes('/')) return s;

  /* not preceded by a path character (so /x/ROOT stays), followed by / or the end of the path */
  for(const r of roots) s = s.replace(new RegExp(`(?<![\\w.~/-])${esc(r)}(?:(/)(?=[^\\s/])|/?(?![\\w.-]))`, 'g'), (m, slash) => (slash ? '' : '.'));
  return s;
}
