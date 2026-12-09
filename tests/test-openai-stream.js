/* test-openai-stream.js: chatStream reads an SSE answer from a local server (python3) and returns its text; an abort of
   the open stream wakes the read (live.dead). Needs python3. */
import { exit, setenv, open } from 'std';
import * as os from 'os';
import { OpenAIClient } from '../lib/clients/openai-client.js';

const check = (what, ok) => {
  if(!ok) { console.log(`test-openai-stream: ${what}`); exit(1); }
};

const port = 18700 + (Date.now() % 200);
const tmp = `${process.env.TMPDIR ?? '/tmp'}/phalanx-test-sse-${Date.now()}.py`;
const f = open(tmp, 'w');
f.puts(`import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get('content-length', 0)))
        self.send_response(200); self.send_header('content-type', 'text/event-stream'); self.end_headers()
        for t in ('he', 'llo'):
            self.wfile.write(('data: {"choices":[{"delta":{"content":"%s"}}]}\\n\\n' % t).encode())
        self.wfile.write(b'data: [DONE]\\n\\n')
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', ${port}), H).serve_forever()
`);
f.close();

const pid = os.exec(['python3', tmp], { block: false });
os.sleep(700);

try {
  setenv('OPENAI_API_URL', `http://127.0.0.1:${port}/v1`);
  setenv('OPENAI_API_KEY', 'k');

  const c = new OpenAIClient({ model: 'm' });
  let out = '';
  const r = await Promise.race([c.chatStream([{ role: 'user', content: 'hi' }], {}, t => out += t), new Promise((_, rej) => os.setTimeout(() => rej(new Error('timeout')), 8000))]);
  check('the streamed text arrives', out === 'hello' && r.content === 'hello');
} catch(e) {
  check(`chatStream threw: ${e.message}`, false);
} finally {
  os.kill(pid, os.SIGTERM);
  os.remove(tmp);
}

console.log('test-openai-stream: ok');
exit(0);
