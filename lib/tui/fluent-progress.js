/**
 * fluent-progress: a progress bar for work whose length is not known, like
 * a local model condensing a file: it fills smoothly and says how long is left.
 *
 * ```js
 * const est = new Estimator();
 * est.begin(31000);                 // a step of 31000 chars starts
 * est.fraction();                   // 0.0 .. 0.98, rises on its own with time
 * est.end();                        // done: the speed (chars/s) is learned
 * barLine('brief: SPEC.md (3/19)', est, 100);   // the log line, then the bar
 * ```
 *
 * The step is expected to take `weight / rate` seconds; the bar follows
 * 1 - e^(-3t/expected): 95% at the expected time, never 100% before the
 * step ends, so it keeps moving when the model is slower than guessed.
 */
import { progressBar } from 'terminal/widgets';

const now = () => Date.now();

export class Estimator {
  rate; /* weight units per second, learned */
  weight = 0;
  t0 = null; /* null: no step running */

  constructor({ rate = 300 } = {}) {
    this.rate = rate;
  }

  /** a step of `weight` (chars, ...) starts */
  begin(weight, t = now()) {
    this.weight = Math.max(1, weight);
    this.t0 = t;
  }

  /** the step is over; its speed is mixed into the rate */
  end(t = now()) {
    if(this.t0 === null) return;
    const secs = Math.max(0.2, (t - this.t0) / 1000);
    this.rate = this.rate * 0.4 + (this.weight / secs) * 0.6;
    this.t0 = null;
  }

  /** seconds the step is expected to take */
  get expected() {
    return Math.max(2, this.weight / this.rate);
  }

  /** 0 .. 0.98 while the step runs */
  fraction(t = now()) {
    if(this.t0 === null) return 0;
    const el = (t - this.t0) / 1000;
    return Math.min(0.98, 1 - Math.exp((-3 * el) / this.expected));
  }

  /** seconds left by the estimate, 0 once it is over time */
  eta(t = now()) {
    return this.t0 !== null ? Math.max(0, this.expected - (t - this.t0) / 1000) : 0;
  }
}

const secs = s => (s >= 90 ? `${Math.round(s / 60)}m` : `${Math.round(s)}s`);

/**
 * the log line of a step with the bar at its end:
 * `brief: ./doc/SPEC.md (3/19, 15793 chars -> ~2572)  ████▌·····  47%  ~12s left`
 *
 *   string  text   the log line
 *   object  est    the Estimator of the running step
 *   number  width  cells of the line (the line is cut, the bar stays)
 *   string  fg     bar colour
 */
export function barLine(text, est, width, fg = '#4ade80', t = now()) {
  const f = est.fraction(t);
  const eta = est.eta(t);
  const tail = ` ${String(Math.floor(f * 100)).padStart(3)}%  ${(eta > 0 ? `~${secs(eta)} left` : 'still working…').padEnd(14)}`;
  const bar = Math.max(8, Math.min(24, Math.floor(width / 5)));
  const room = Math.max(10, width - bar - tail.length - 2);
  const head = text.length > room ? `${text.slice(0, room - 1)}…` : text.padEnd(room);

  return `${head} ${progressBar(f, bar, { style: { fg }, empty: '·', emptyStyle: { dim: true } })}${tail}`;
}
