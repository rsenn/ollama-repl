/* test-poll-delay.js: how often a split pane polls the lws sockets */
import { pollDelay } from '../lib/project/resources.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-poll-delay: ${what}`);
};

check('1 s with a request in flight', pollDelay(1) === 1000);
check('3 s idle', pollDelay(0) === 3000);
console.log('test-poll-delay: ok');
