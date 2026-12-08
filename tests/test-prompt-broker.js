/* test-prompt-broker.js: open, reply once, cancelAll, pending, event order of the PromptBroker */
import { PromptBroker } from '../lib/agent/prompt-broker.js';
import { askReply } from '../lib/agent/control-socket.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-prompt-broker: ${what}`);
};

const events = [];
const broker = new PromptBroker(ev => events.push(ev));
const got = [];
const id = broker.open({ kind: 'choose', title: '\x1b[1mApply?\x1b[0m', options: ['Yes', '\x1b[32mNo\x1b[0m'], detail: '- a\n+ b' }, (r, by) => got.push([r, by]));

check('ask_open is emitted, ANSI stripped', events[0].type == 'ask_open' && events[0].promptId == id && events[0].title == 'Apply?' && events[0].options[1] == 'No' && events[0].detail == '- a\n+ b');
check('the prompt is pending', broker.pending().length == 1 && broker.pending()[0].promptId == id);
check('an out of range choice is refused and the prompt stays open', broker.reply(id, { choice: 2 }).ok === false && broker.pending().length == 1 && got.length == 0);
check('a text reply to a choose is refused', broker.reply(id, { text: 'y' }).ok === false);
check('the first reply settles', broker.reply(id, { choice: 0, note: 'ok' }, 'web').ok === true && got.length == 1 && got[0][0].choice === 0 && got[0][1] == 'web');
check('ask_resolved follows with who and what', events[1].type == 'ask_resolved' && events[1].by == 'web' && events[1].choice === 0 && events[1].note == 'ok');
check('a second reply is refused, settle ran once', broker.reply(id, { choice: 1 }).ok === false && got.length == 1 && events.length == 2);
check('nothing is pending after', broker.pending().length == 0);

/* a reply from inside settle finds nothing, a throwing settle leaves no ghost */
let inner;
const id2 = broker.open({ kind: 'confirm', title: 'Run?', options: ['Yes', 'No'] }, () => { inner = broker.reply(id2, { choice: 1 }); throw new Error('boom'); });
check('a reply inside settle is refused, a throw is swallowed', broker.reply(id2, { choice: 0 }).ok === true && inner.ok === false && broker.pending().length == 0);

/* ask takes text, trimmed */
const answers = [];
const id3 = broker.open({ kind: 'ask', title: 'Name?' }, r => answers.push(r));
check('an ask reply takes text', broker.reply(id3, { text: '  bob ' }).ok && answers[0].text == 'bob');

/* cancelAll declines: last option, '' for ask; ids are unique */
const out = [];
const a = broker.open({ kind: 'choose', title: 'A', options: ['Yes', 'Always', 'No'] }, r => out.push(['a', r]));
const b = broker.open({ kind: 'ask', title: 'B' }, r => out.push(['b', r]));
check('ids are unique', new Set([id, id2, id3, a, b]).size == 5);
broker.cancelAll();
check('cancelAll declines every prompt', out.length == 2 && out[0][1].choice === 2 && out[1][1].text === '' && broker.pending().length == 0);
check('cancelAll says it was a cancel', events.filter(e => e.type == 'ask_resolved').slice(-2).every(e => e.by == 'cancel'));

/* the socket's side: a JSON ask_reply line is parsed, an ordinary line is not */
check('plain text is no reply', askReply('write a test') === null && askReply('{not json') === null && askReply('{"type":"other","promptId":"p"}') === null);
check('ask_reply and ask_respond parse, a numeric choice string becomes a number', askReply('{"type":"ask_respond","promptId":"p1","choice":"2","by":"ctl"}').choice === 2 && askReply('{"type":"ask_reply","promptId":"p1","text":"x"}').by == 'remote');

console.log('ok');
