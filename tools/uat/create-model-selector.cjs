const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const local = 'http://localhost:3100', base = process.env.UAT_BASE_URL || local;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext(); let data, writingUnavailable = false, fail = false, phase = 0, catalogCalls = 0; const posts = [], errors = [];
  const fixtures = () => ({ models: { video: phase ? [{ id: 'seedance-2.0', label: 'Seedance 2.0' }] : [{ id: 'veo-fast', label: 'Veo Fast' }, { id: 'seedance-2.0', label: 'Seedance 2.0' }], image: [{ id: 'nanobanana-pro', label: 'Nano Banana Pro' }], text: writingUnavailable ? [] : phase ? [{ id: 'gpt-6.2-sol', label: 'GPT 6.2 Sol' }] : [{ id: 'gpt-6.1-sol', label: 'GPT 6.1 Sol' }, { id: 'gpt-6.2-sol', label: 'GPT 6.2 Sol' }] }, errors: writingUnavailable ? {text:"No supported text models are available. Try refreshing later."} : {}, checkedAt: new Date().toISOString() });
  await context.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname === '/api/account/create-models') { catalogCalls++; await new Promise(resolve => setTimeout(resolve, 150)); return route.fulfill({ status: fail ? 503 : 200, json: fail ? { error: 'Could not check models. Refresh models to try again.' } : fixtures() }); }
    if (url.pathname === '/api/app' && data) return route.fulfill({ json: data });
    if (/credits|credentials|integrations/.test(url.pathname)) return route.fulfill({ json: { user: { name: 'Fixture' }, workspace: { credits: 100 }, providers: [] } });
    if (url.pathname === '/api/drama/brief-jobs') return route.fulfill({ json: { jobs: [] } });
    if (req.method() !== 'GET' && !(url.origin === local && url.pathname === '/api/auth/login')) {
      assert.equal(url.pathname, '/api/social'); const body = req.postDataJSON(); posts.push(body);
      return route.fulfill({ status: 409, json: { error: 'The selected model is unavailable. Refresh models and choose another.' } });
    }
    return route.continue();
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(local + '/login'); await page.getByRole('button', { name: 'Enter workspace' }).click(); await page.locator('.global-header').waitFor();
  data = await (await context.request.get(local + '/api/app')).json(); data.assets = []; data.publishQueue = [];
  const model = () => page.getByLabel('Generation model', { exact: true }), writer = () => page.getByLabel('Caption model', { exact: true });
  const manual = async () => { for (const name of ['Caption source','Hashtags source']) await page.getByRole('group',{name,exact:true}).getByRole('button',{name:'User input',exact:true}).click(); };
  const waitModels = async () => { await page.getByLabel('Caption model',{exact:true}).waitFor(); await page.waitForFunction(() => !document.querySelector('.studio-model-availability')?.textContent.includes('Checking')); };
  const refreshModels = async () => { await page.reload(); await waitModels(); };
  for (const width of [1920, 390]) {
    await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cabuild:create-draft:')).forEach(k=>localStorage.removeItem(k)));phase = 0; fail = false; await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 }); await page.goto(base + '/?view=create'); await waitModels();
    assert.equal(await model().inputValue(), 'seedance-2.0'); assert.equal(await writer().inputValue(), 'gpt-6.1-sol');
    await page.getByLabel('Generation prompt', { exact: true }).fill('Keep this draft across refreshes');
    await writer().selectOption('gpt-6.2-sol'); await model().selectOption('seedance-2.0'); assert.equal(await page.getByLabel('Hashtags model',{exact:true}).inputValue(),'gpt-6.2-sol'); assert.equal(await page.getByRole('button',{name:'Refresh models',exact:true}).count(),0);
    await model().selectOption('veo-fast'); phase = 1; await refreshModels(); assert.equal(await model().inputValue(), 'seedance-2.0'); assert.equal(await model().locator('option').count(), 1); assert.equal(await writer().locator('option').count(), 1);
    await page.getByRole('button', { name: 'Image', exact: true }).click(); assert.equal(await model().inputValue(), 'nanobanana-pro');
    await page.getByRole('button', { name: 'Text post', exact: true }).click(); assert.equal(await model().inputValue(), 'gpt-6.2-sol');
    fail = true; await refreshModels(); await page.getByRole('button', { name: 'Text post', exact: true }).click(); await page.getByLabel('Generation prompt',{exact:true}).fill('Keep this draft across refreshes'); assert(await page.getByRole('button', { name: 'Generate', exact: true }).isDisabled()); assert.equal(await model().inputValue(), ''); assert.equal(await writer().inputValue(), '');
    await manual(); await page.getByLabel('Caption', { exact: true }).fill('My exact caption'); await page.getByLabel('Hashtags', { exact: true }).fill('#MyTag'); assert(await page.getByRole('button', { name: 'Generate', exact: true }).isEnabled());
    await page.getByRole('button', { name: 'Generate', exact: true }).click(); await page.getByText('Could not queue content. Your edits are still here; please try again.', { exact: true }).waitFor(); assert.equal(posts.at(-1).generationModel, 'user-input'); assert.equal(posts.at(-1).caption, 'My exact caption');
    assert.equal(await page.getByLabel('Generation prompt', { exact: true }).inputValue(), 'Keep this draft across refreshes');
    fail = false; await refreshModels(); assert.equal(await page.getByLabel('Caption', { exact: true }).inputValue(), 'My exact caption'); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  data.competitorResults = [{id:'research-model-fixture',workspaceId:data.workspace.id,platform:'tiktok',url:'https://fixture.test/research',title:'Research model test',description:'Coffee',mediaType:'video',views:10,likes:1,comments:0}];
  writingUnavailable = true;
  await page.goto(base + '/?view=create&source=research-model-fixture'); await waitModels();
  await manual(); await page.getByLabel('Caption',{exact:true}).fill('Manual caption'); await page.getByLabel('Hashtags',{exact:true}).fill('#Manual');
  assert(await page.getByRole('button',{name:'Generate',exact:true}).isDisabled(), 'Research video still needs writing model for mandatory prompt review');
  writingUnavailable = false; await refreshModels(); assert(await writer().isEnabled(), 'Research prompt writing model can be chosen with manual copy'); assert(await page.getByRole('button',{name:'Generate',exact:true}).isEnabled());
  await page.goto(base + '/?view=create'); await waitModels(); writingUnavailable = true; await refreshModels();
  await manual(); await page.getByLabel('Caption',{exact:true}).fill('Manual caption'); await page.getByLabel('Hashtags',{exact:true}).fill('#Manual');
  assert(await page.getByRole('button',{name:'Generate',exact:true}).isEnabled(), 'Direct manual media does not need a writing model');
  assert(catalogCalls >= 8); assert.deepEqual(errors, []); await browser.close();
  console.log('PASS desktop/mobile model defaults, compatible options, selection preservation, retirement refresh, no stale fallback on failure, manual text without catalog, retained drafts and recovery. Fixtures only.');
})().catch(error => { console.error(error); process.exit(1); });
