/* test-text-tool-calls.js: a call a model wrote as text (XML form with newlines, JSON) becomes a tool call */
import { extractTextToolCalls } from '../lib/clients/text-tool-calls.js';

const check = (what, got, want) => {
  if(JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`test-text-tool-calls: ${what}: ${JSON.stringify(got)}`);
};

const tools = [{ name: 'run_command', parameters: { type: 'object', properties: { command: { type: 'string' } } } }];

const xml = `Let me get the full project list:

<tool_call>
<function=run_command>
<parameter=command>
sed -n '1,143p' /tmp/newprojects.txt | nl
</parameter>
</function>
</tool_call>`;
const r = extractTextToolCalls(xml, tools);
check('xml call', r.toolCalls.map(c => [c.name, c.args]), [['run_command', { command: "sed -n '1,143p' /tmp/newprojects.txt | nl" }]]);
check('xml text kept, call removed', r.content, 'Let me get the full project list:');

const noClose = extractTextToolCalls('<function=run_command>\n<parameter=command>ls</parameter>', tools);
check('unclosed xml', noClose.toolCalls?.[0]?.args, { command: 'ls' });

const json = extractTextToolCalls('```json\n{"name":"run_command","arguments":{"command":"ls"}}\n```', tools);
check('json fence', json.toolCalls?.[0]?.args, { command: 'ls' });

check('not offered', extractTextToolCalls('<function=nope><parameter=a>1</parameter></function>', tools).toolCalls, undefined);
console.log('ok');
