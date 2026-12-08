/* Test script to verify Bun.connect() works in qjsm */

import fs from 'fs';

// Test 1: Check Bun.connect exists
console.log('Test 1: Bun.connect is a function:', typeof Bun.connect === 'function');

// Test 2: Connect to a real unix socket using netcat
const testSock = '/tmp/phalanx-test-bun-connect.sock';

// Clean up any existing socket
try { fs.unlinkSync(testSock); } catch(e) {}

// Start a simple echo server using netcat
const { spawn } = require('child_process');
const nc = spawn('nc', ['-l', '-U', testSock]);

nc.stdout.on('data', (data) => {
  console.log('Server received:', new TextDecoder().decode(data));
  nc.stdin.write(data); // echo back
  nc.stdin.end(); // close after one exchange
});

nc.stderr.on('data', (data) => {
  console.log('Server stderr:', new TextDecoder().decode(data));
});

nc.on('close', (code) => {
  console.log('Server closed with code:', code);
});

// Wait a bit for server to start
await new Promise(r => setTimeout(r, 500));

console.log('Test 2: Server started on', testSock);

// Test 3: Connect as a client using Bun.connect
console.log('Test 3: Connecting with Bun.connect...');
const sock = await Bun.connect({
  unix: testSock,
  socket: {
    data(sock, data) {
      console.log('Client received:', new TextDecoder().decode(data));
      sock.close();
    },
    close(sock) {
      console.log('Client: connection closed');
      nc.kill();
      try { fs.unlinkSync(testSock); } catch(e) {}
      console.log('All tests passed!');
    },
    error(sock, err) {
      console.log('Client error:', err.message);
      nc.kill();
      process.exit(1);
    }
  }
});

console.log('Test 3: Client connected, sending test message');
sock.write('Hello from Bun.connect test!');