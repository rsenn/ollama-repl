/**
 * DelegateLocks: which paths a running write-capable sub-agent owns, so
 * two delegated tasks never edit the same file at once.
 *
 * ```js
 * const locks = new DelegateLocks();
 * locks.claim('a1', ['lib/x.js', 'doc/']);  // null, claimed
 * locks.claim('a2', ['doc/PLAN.md']);       // { id: 'a1', path: 'doc/' }
 * locks.release('a1');
 * ```
 *
 * A directory owns everything below it; a glob owns the directory before
 * its first wildcard; no paths at all owns the whole project (`.`).
 */

/** `./lib//a.js` -> `lib/a.js`; `lib/*.js` -> `lib`; empty -> `.` */
export function lockPath(p) {
  const text = String(p ?? '');
  const glob = text.search(/[*?[{]/);
  /* a glob owns the directory before the wildcard: `lib/x*` -> `lib` */
  const cut = glob < 0 ? text : text.slice(0, glob).replace(/[^/]*$/, '');
  const parts = cut.split('/').filter(s => s && s !== '.');

  return parts.length ? parts.join('/') : '.';
}

/** whether one path is the other or lies below it */
export const overlaps = (a, b) => a === '.' || b === '.' || a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

export class DelegateLocks {
  #held = new Map(); /* id -> [path] */

  /**
   * Takes the paths for `id`.
   *
   *   string  id     the sub-agent
   *   Array   paths  what it may write; empty = the whole project
   *
   *   returns  null when claimed, else { id, path } of the lock in the way
   */
  claim(id, paths = []) {
    const mine = (paths.length ? paths : ['.']).map(lockPath);

    for(const [other, held] of this.#held)
      for(const h of held) for(const m of mine) if(overlaps(h, m)) return { id: other, path: h };

    this.#held.set(id, mine);
    return null;
  }

  release(id) {
    this.#held.delete(id);
  }

  /** the lock holders, for a list of running agents */
  list() {
    return [...this.#held].map(([id, paths]) => ({ id, paths }));
  }
}
