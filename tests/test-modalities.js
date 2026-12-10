/* test-modalities.js: probe verdicts, candidate choice and cache expiry (no network) */
import { judge, candidates, probeBody, modalityOf, probeModels, fromDashboard, capabilitiesOf } from '../lib/gateway/modalities.js';

const check = (what, got, want) => {
  if(JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`test-modalities: ${what}: ${JSON.stringify(got)}`);
};

check('image ok', judge('image', 200, 'Red and blue.').ok, true);
check('image half', judge('image', 200, 'It is red.').ok, false);
check('audio ok', judge('audio', 200, 'Seven blue Horses').ok, true);
check('rejected', judge('image', 400, 'unsupported content type').ok, false);
check('empty reply', judge('audio', 200, '  '), null);
check('rate limit', judge('image', 429, 'slow down'), null);
check('outage', judge('image', 503, ''), null);

const models = ['auto', 'gpt-4o', 'llama-3.2-11b-vision', 'qwen-3-vl-30b', 'llama-3-8b', 'gemini-flash'].map(id => ({ id, execution_status: 'ready' }));
models.push({ id: 'pixtral-12b', execution_status: 'exhausted' });
check('candidates', candidates(models), ['gpt-4o', 'llama-3.2-11b-vision', 'qwen-3-vl-30b', 'gemini-flash']);
check('all', candidates(models, { all: true }).length, 5);
check('body', probeBody('m', 'audio').messages[0].content[1].type, 'input_audio');

const cache = { version: 1, models: { a: { image: { ok: true, at: 1000 } } } };
check('fresh', modalityOf(cache, 'a', 'image', 2000), true);
check('stale', modalityOf(cache, 'a', 'image', 1000 + 31 * 86400e3), undefined);
check('unknown', modalityOf(cache, 'b', 'image', 2000), undefined);

const decl = fromDashboard([{ modelId: 'v1', supportsVision: true }, { modelId: 'v1', supportsVision: false }, { modelId: 't1' }], { models: [{ modelId: 'w', modality: 'transcription', enabled: true }, { modelId: 'x', modality: 'transcription', enabled: false }, { modelId: 's', modality: 'audio', enabled: true }] });
check('declared', [decl.image, decl.transcription, decl.speech], [['v1'], ['w'], ['s']]);
check('declared image', [modalityOf({ models: {}, declared: decl }, 'v1', 'image'), modalityOf({ models: {}, declared: decl }, 't1', 'image'), modalityOf({ models: {}, declared: decl }, 'v1', 'audio')], [true, false, undefined]);
check('probe beats declared', modalityOf({ models: { v1: { image: { ok: false, at: Date.now() } } }, declared: decl }, 'v1', 'image'), false);

const d2 = fromDashboard([{ modelId: 'meta/llama-3.2-11b-vision-instruct:free', supportsVision: true }], { models: [{ modelId: 'v', modality: 'video', enabled: true }, { modelId: 'w', modality: 'transcription', enabled: true }] }, { embeddings: { families: [{ family: 'e', providers: [{ modelId: 'e-1' }] }] }, decisions: [{ modelId: 'clef', enabled: true }], engines: [{ engineId: 's1' }], fusion: { config: { models: ['f'] } } });
const cc = { models: { x: { audio: { ok: true, at: Date.now() } } }, declared: d2 };
check('caps vision by tail', capabilitiesOf(cc, 'llama-3.2-11b-vision-instruct'), ['img']);
check('caps many', [capabilitiesOf(cc, 'v'), capabilitiesOf(cc, 'w'), capabilitiesOf(cc, 'e-1'), capabilitiesOf(cc, 'clef'), capabilitiesOf(cc, 's1'), capabilitiesOf(cc, 'f')], [['vid'], ['aud'], ['emb'], ['dec'], ['srch'], ['fus']]);
check('caps probe', capabilitiesOf(cc, 'x'), ['aud']);
check('caps none', capabilitiesOf(cc, 'nothing'), []);
check('caps without declared', capabilitiesOf({ models: {} }, 'a'), []);

const fake = { fetchJSON: async (u, { body }) => ({ choices: [{ message: { content: body.model === 'yes' ? 'red and blue' : 'a cat' } }] }) };
const c2 = await probeModels({ client: fake, baseUrl: '', ids: ['yes', 'no'], cache: { version: 1, models: {} }, kinds: ['image'] });
check('probe', [c2.models.yes.image.ok, c2.models.no.image.ok], [true, false]);
console.log('ok');
