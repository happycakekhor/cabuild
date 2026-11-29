// Real catalog, provider and authenticated route; fixture transport only, no paid requests.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(path, mocks, extra = {}) { const module = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module, exports: module.exports, require: id => { assert(id in mocks, id); return mocks[id]; }, Response, Request, AbortSignal, Error, console, ...extra }); return module.exports; }
(async () => {
  let key = 'fixture', writingFailure = false, mediaFailure = false, signedIn = true, calls = 0, pages = [];
  const defs = load('lib/create-models.ts', {});
  const catalog = load('lib/providers/kie-catalog.ts', { '@/lib/create-models': defs, '@/lib/apiKeyOverrides': { getProviderApiKey: async () => key } }, { fetch: async (url, options) => {
    calls++;
    if (url.includes('/openai/')) return Response.json(writingFailure ? { code: 401, msg: 'secret fixture' } : { data: [{ id: 'gpt-5-5' }, { id: 'gpt-image-2' }, { id: 'gpt-6-1-sol' }, { id: 'gpt-6.1-sol' }, { id: 'gpt-6.2-sol' }, { id: 'gpt-6.2-astra', status: 'retired' }, { id: 'gpt-6-luna', available: false }] });
    if (mediaFailure) return Response.json({ code: 500 });
    const page = JSON.parse(options.body).pageNum; pages.push(page);
    return Response.json({ code: 200, data: { pages: 2, records: page === 1 ? Array.from({ length: 100 }, () => ({ path: 'veo-3-1', count: 1 })) : [{ path: '/nano-banana-pro', count: 1 }, { path: 'seedance-2-0', count: 0 }, { path: 'gpt-image-2', count: 2, groupName: 'GPT Image (coming soon)' }] } });
  } });
  let result = await catalog.getCreateModelCatalog();
  assert.deepEqual(pages, [1, 2]); assert.equal(result.models.video.map(x => x.id).join(','), 'veo-fast'); assert.equal(result.models.image.map(x => x.id).join(','), 'nanobanana-pro'); assert.equal(result.models.text.map(x => x.id).join(','), 'gpt-6.1-sol,gpt-6.2-sol');
  assert.equal(catalog.selectAvailableModel(result, 'text'), 'gpt-6.1-sol');
  assert.throws(() => catalog.selectAvailableModel(result, 'text', 'gpt-5-5'), /unavailable/);
  writingFailure = true; result = await catalog.getCreateModelCatalog(); assert.equal(result.models.text.length, 0); assert.equal(result.models.video.length, 1); assert(!JSON.stringify(result).includes('secret fixture'));
  writingFailure = false; mediaFailure = true; result = await catalog.getCreateModelCatalog(); assert.equal(result.models.video.length, 0); assert.equal(result.models.text.length, 2);
  key = ''; const before = calls; result = await catalog.getCreateModelCatalog(); assert.equal(calls, before); assert.equal(result.models.text.length, 0);
  const route = load('app/api/account/create-models/route.ts', { 'next/server': { NextResponse: Response }, '@/lib/session': { currentUser: async () => signedIn ? {} : null }, '@/lib/providers/kie-catalog': catalog });
  signedIn = false; assert.equal((await route.GET()).status, 401); assert.equal(calls, before); signedIn = true; const response = await route.GET(); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
  let providerResponse, request;
  const provider = load('lib/providers/kie-writing.ts', { '@/lib/apiKeyOverrides': { getProviderApiKey: async () => 'fixture' }, '@/lib/providers/kie-catalog': catalog }, { fetch: async (_, options) => { request = JSON.parse(options.body); if (providerResponse instanceof Error) throw providerResponse; return providerResponse; } });
  const completed = { status: 'completed', output: [{ content: [{ type: 'output_text', text: '```json\n{"caption":"Hello","hashtags":["#Test"]}\n```' }] }] };
  providerResponse = Response.json(completed); assert.equal((await provider.generatePublishingCopy('fixture', 'gpt-6.2-sol')).caption, 'Hello'); assert.equal(request.model, 'gpt-6.2-sol');
  providerResponse = new Response('event: response.completed\ndata: ' + JSON.stringify({ type: 'response.completed', response: completed }) + '\n\n', { headers: { 'content-type': 'text/event-stream' } }); assert.equal((await provider.generatePublishingCopy('fixture', 'gpt-6.1-sol')).caption, 'Hello');
  for (const [body, code] of [[{ code: 410 }, 'model_unavailable'], [{ code: 402 }, 'provider_balance'], [{ code: 429 }, 'provider_busy'], [{ error: { message: 'PRIVATE TOKEN' } }, 'provider_error'], [{ status: 'incomplete' }, 'provider_error']]) {
    providerResponse = Response.json(body); await assert.rejects(provider.generatePublishingCopy('fixture', 'gpt-6.1-sol'), error => error.code === code && !error.message.includes('PRIVATE'));
  }
  providerResponse = new Response('invalid'); await assert.rejects(provider.generatePublishingCopy('fixture', 'gpt-6.1-sol'), error => error.code === 'provider_error');
  providerResponse = Object.assign(new Error('fixture'), { name: 'TimeoutError' }); await assert.rejects(provider.generatePublishingCopy('fixture', 'gpt-6.1-sol'), error => error.code === 'provider_timeout');
  console.log('PASS catalog pagination, supported/active filters, alias deduplication, available defaults, stale rejection, independent catalog failures, missing key, authentication/no-store, selected provider model, JSON/SSE, HTTP-200 error bodies, safe errors and timeout. No paid requests.');
})().catch(error => { console.error(error); process.exit(1); });
