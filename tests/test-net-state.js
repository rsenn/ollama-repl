/* test-net-state.js: the wire form of the sockets for the web network pane */
import { toEntry, netState } from '../lib/project/resources.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-net-state: ${what}`);
};

const e = toEntry({ id: 3, protocol: 'http', local: { host: '::ffff:10.0.0.2', port: 5 }, peer: { host: '1.2.3.4', port: 443 }, tcpInfo: { state: 'ESTAB', bytesSent: 9, bytesReceived: 7, rtt: 1.5, bufferedAmount: 2 } });
const [s] = netState([e]);

check('fields', s.id === 3 && s.protocol === 'http' && s.state === 'ESTAB' && s.local === '10.0.0.2:5' && s.peer === '1.2.3.4:443');
check('counters', s.bytesSent === 9 && s.bytesReceived === 7 && s.rtt === 1.5 && s.bufferedAmount === 2);
check('json round trip', JSON.stringify(netState([e])) === JSON.stringify([s]));
console.log('test-net-state: ok');
