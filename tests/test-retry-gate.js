/* test-retry-gate.js: an interrupt is never retried, a retry waits MIN_RETRY_MS after the last failure */
import { isInterrupt, cooldownLeft, MIN_RETRY_MS } from '../lib/failover/retry-gate.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-retry-gate: ${what}`);
};

check('the clients\' abort is an interrupt', isInterrupt(new Error('interrupted')));
check('a stopped loop is one', isInterrupt(Object.assign(new Error('x'), { stopped: true })));
check('other errors are not', !isInterrupt(new Error('HTTP 429')) && !isInterrupt(null) && !isInterrupt(Object.assign(new Error('x'), { status: 503 })));

check('no failure yet: no wait', cooldownLeft(0, 1000) === 0);
check('an instant failure waits the rest of the gap', cooldownLeft(1000, 1100) === MIN_RETRY_MS - 100);
check('the gap has passed: no wait', cooldownLeft(1000, 1000 + MIN_RETRY_MS) === 0 && cooldownLeft(1000, 9000) === 0);

console.log('test-retry-gate: ok');
