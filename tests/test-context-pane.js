/* test-context-pane.js: the lines of /split context */
import { contextPaneLines } from '../lib/tui/context-pane.js';
import { inspectPayload } from '../lib/agent/inspect.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-context-pane: ${what}`);
};

const messages = [{ role: 'system', content: 'You are a worker' }, { role: 'user', content: 'hello there' }, { role: 'assistant', content: 'hi' }];
const text = contextPaneLines(60, inspectPayload({ messages, baseMessageCount: 1, window: 1000, compactAt: 80 }).context).join('\n').replace(/\x1b\[[0-9;]*m/g, '');

check('total line', /tokens in use of 1\.0k/.test(text));
check('a category row', /system prompt/.test(text) && /free space/.test(text));
check('message rows', /user/.test(text) && /hello there/.test(text));
check('no data', contextPaneLines(40, null).join('\n').includes('no data yet'));
console.log('test-context-pane: ok');
