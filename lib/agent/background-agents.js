/**
 * BackgroundAgents: sub-agents that run while the parent keeps working.
 *
 * ```js
 * const bg = new BackgroundAgents();
 * const id = bg.start('summarise lib/', 'summary', () => runIt());   // 'agent-1', returns at once
 * bg.running();            // 1
 * await bg.waitAny();      // resolves when one finishes
 * bg.takeDone();           // [{ id, task, kind, ok, text, ms }], each only once
 * ```
 *
 * A run that throws is recorded as `ok: false` with the message; it never
 * rejects `waitAny()`.
 */
export class BackgroundAgents {
  #all = new Map(); /* id -> { id, task, kind, state, ok, text, ms, t0, taken, promise } */
  #seq = 0;

  /** starts `run()` (async, returns the result text) and returns its id at once */
  start(task, kind, run) {
    const id = `agent-${++this.#seq}`;
    const rec = { id, task, kind, state: 'running', ok: false, text: '', ms: 0, t0: Date.now(), taken: false };

    rec.promise = Promise.resolve()
      .then(run)
      .then(
        text => Object.assign(rec, { state: 'done', ok: true, text: String(text ?? '') }),
        e => Object.assign(rec, { state: 'done', ok: false, text: `failed: ${e?.message ?? e}` })
      )
      .then(() => {
        rec.ms = Date.now() - rec.t0;
      });
    this.#all.set(id, rec);
    return id;
  }

  running() {
    return [...this.#all.values()].filter(r => r.state === 'running').length;
  }

  /** finished agents whose result was not handed over yet; each comes back once */
  takeDone() {
    const out = [...this.#all.values()].filter(r => r.state === 'done' && !r.taken);
    for(const r of out) r.taken = true;
    return out.map(({ id, task, kind, ok, text, ms }) => ({ id, task, kind, ok, text, ms }));
  }

  /** resolves when any running agent finishes; at once when none runs */
  async waitAny() {
    const live = [...this.#all.values()].filter(r => r.state === 'running');
    if(live.length) await Promise.race(live.map(r => r.promise));
  }

  /** every agent, newest last, for a listing: { id, kind, task, state, ok, ms } */
  list() {
    return [...this.#all.values()].map(r => ({ id: r.id, kind: r.kind, task: r.task, state: r.state, ok: r.ok, ms: r.state === 'running' ? Date.now() - r.t0 : r.ms }));
  }
}
