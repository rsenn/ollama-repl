/* test-own-sockets.js: toEntry() turns a socket with the portable counters (and optionally tcpInfo) into a pane entry */
import { ownSockets, toEntry } from '../lib/project/resources.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-own-sockets: ${what}`);
};

const sock = (id, local, peer, tcpInfo) => ({ id, protocol: 'http', bufferedAmount: 7, local, peer, tcpInfo });
const info = { state: 'ESTAB', bytesSent: 5, bytesReceived: 9, rtt: 1.5, bufferedAmount: 3 };

let e = toEntry(sock(1, { host: '127.0.0.1', port: 40000 }, { host: '127.0.0.1', port: 11434 }, info));
check('fields of an entry', e.kind === 'tcp' && e.state === 'ESTAB' && e.sent === 5 && e.received === 9 && e.rtt === 1.5);
check('addresses are host:port', e.local === '127.0.0.1:40000' && e.peer === '127.0.0.1:11434');
check('the lws part', e.lws.id === 1 && e.lws.protocol === 'http' && e.lws.buffered === 3);

e = toEntry(sock(2, { host: '::ffff:10.0.0.2', port: 50000 }, { host: '[::ffff:1.2.3.4]', port: 443 }, info));
check('v4-mapped IPv6 is plain IPv4', e.local === '10.0.0.2:50000' && e.peer === '1.2.3.4:443');

check('no tcpInfo (UDP, UNIX): skipped', toEntry(sock(3, { host: 'a', port: 1 }, { host: 'b', port: 2 }, undefined)) === null);
check('no peer (a listener): skipped', toEntry(sock(4, { host: 'a', port: 1 }, null, { ...info, state: 'LISTEN' })) === null);
check('missing counters count as 0', toEntry(sock(5, { host: 'a', port: 1 }, { host: 'b', port: 2 }, { state: 'SYN-SENT' })).sent === 0);

/* portable counters (node:net names), no tcpInfo: works without the Linux-only extra */
e = toEntry({ id: 6, protocol: 'http', local: { host: 'a', port: 1 }, peer: { host: 'b', port: 2 }, bytesWritten: 11, bytesRead: 22, writableLength: 4 });
check('portable counters alone', e.sent === 11 && e.received === 22 && e.lws.buffered === 4 && e.state === 'open' && e.rtt === undefined);
e = toEntry({ id: 7, protocol: 'http', local: { host: 'a', port: 1 }, peer: { host: 'b', port: 2 }, bytesWritten: 11, bytesRead: 22, writableLength: 4, tcpInfo: { state: 'ESTAB', bytesSent: 99, bytesReceived: 98, rtt: 2 } });
check('portable counters win, tcpInfo adds state and rtt', e.sent === 11 && e.received === 22 && e.state === 'ESTAB' && e.rtt === 2);
check('only bytesRead: sent is 0', toEntry({ id: 8, local: { host: 'a', port: 1 }, peer: { host: 'b', port: 2 }, bytesRead: 5 }).sent === 0);
check('no counters at all: skipped', toEntry({ id: 9, local: { host: 'a', port: 1 }, peer: { host: 'b', port: 2 } }) === null);

check('ownSockets() is an array without contexts', Array.isArray(ownSockets()));
console.log('test-own-sockets: ok');
