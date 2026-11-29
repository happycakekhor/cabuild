const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const local='http://localhost:3100',base=process.env.UAT_BASE_URL||local;let data,context,page,browser,storageState,success=false,seedance=true;const errors=[],posts=[];
 const open=async()=>{
  browser=await chromium.launch({channel:'chrome',headless:true});context=await browser.newContext({viewport:{width:1920,height:1080},storageState});
  await context.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(p==='/api/app'&&data)return route.fulfill({json:data});
   if(p==='/api/account/create-models')return route.fulfill({json:{models:{video:[{id:'veo-fast',label:'Veo Fast'},...(seedance?[{id:'seedance-2.0',label:'Seedance 2.0'}]:[])],image:[{id:'gpt-image-2',label:'GPT Image 2'}],text:[{id:'gpt-6.1-sol',label:'GPT 6.1 Sol'},{id:'gpt-6.2-sol',label:'GPT 6.2 Sol'}]},errors:{}}});
   if(/credits|credentials|integrations/.test(p))return route.fulfill({json:{user:{name:'Fixture'},workspace:{credits:100},providers:[]}});
   if(p==='/api/drama/brief-jobs')return route.fulfill({json:{jobs:[]}});
   if(req.method()!=='GET'&&!(url.origin===local&&p==='/api/auth/login')){
    assert.equal(p,'/api/social');const body=req.postDataJSON();posts.push(body);
    if(body.action==='refineResearchVideoPrompt')return route.fulfill({json:{videoPrompt:'Reviewed fixture prompt'}});
    assert.equal(body.action,'generateDirectContent');return route.fulfill({status:success?200:502,json:success?{ok:true}:{error:'Fixture generation failure'}});
   }
   return route.continue();
  });
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 };
 await open();await page.goto(local+'/login');await page.getByRole('button',{name:'Enter workspace'}).click();await page.locator('.global-header').waitFor();data=await(await context.request.get(local+'/api/app')).json();data.assets=[];data.publishQueue=[];data.personaProfile.mediaAssets=[];
 data.competitorResults=[{id:'persist-source',workspaceId:data.workspace.id,platform:'tiktok',url:'https://fixture.test/source',title:'Source video',description:'Source description',mediaType:'video',duration:12,views:100,likes:2,comments:1}];
 const input=name=>page.getByLabel(name,{exact:true}),generate=()=>page.getByRole('button',{name:'Generate',exact:true});
 const visit=async(source='')=>{await page.goto(base+'/?view=create'+source);await input('Generation prompt').waitFor();await page.waitForFunction(()=>!document.querySelector('.studio-model-availability')?.textContent.includes('Checking'));};
 const key=()=>`cabuild:create-draft:v1:${encodeURIComponent(data.user.id)}:${encodeURIComponent(data.workspace.id)}:direct`;
 await visit();assert.equal(await input('Generation model').inputValue(),'seedance-2.0');assert.equal(await page.getByRole('button',{name:'Cancel',exact:true}).count(),0);
 for(const text of ['Available models supported by this workflow','Empty fields are generated. Caption and hashtag model choices stay in sync.','Select a tile to include it. Empty slots are unavailable.'])assert.equal(await page.getByText(text,{exact:true}).count(),0);
 await input('Generation prompt').fill('Remember this exact prompt\n世界 🌿');await input('Generation model').selectOption('veo-fast');await input('Caption model').selectOption('gpt-6.2-sol');
 for(const name of ['Caption source','Hashtags source']){const button=page.getByRole('group',{name,exact:true}).getByRole('button',{name:'User input',exact:true});await button.click();}
 await input('Caption').fill('Remember my caption');await input('Hashtags').fill('#Keep #This');await input('Aspect ratio').selectOption('16:9');await page.getByRole('radio',{name:'LinkedIn',exact:true}).check();await page.getByRole('switch',{name:'Use Persona',exact:true}).click();
 await page.getByRole('button',{name:'Back to My Contents',exact:true}).click();await page.getByRole('button',{name:'Create Content',exact:true}).click();assert.equal(await input('Generation prompt').inputValue(),'Remember this exact prompt\n世界 🌿');
 storageState=await context.storageState();await browser.close();await open();await visit();
 assert.equal(await input('Generation prompt').inputValue(),'Remember this exact prompt\n世界 🌿');assert.equal(await input('Generation model').inputValue(),'veo-fast');assert.equal(await input('Caption model').inputValue(),'gpt-6.2-sol');assert.equal(await input('Caption').inputValue(),'Remember my caption');assert.equal(await input('Hashtags').inputValue(),'#Keep #This');assert.equal(await input('Aspect ratio').inputValue(),'16:9');assert(await page.getByRole('radio',{name:'LinkedIn',exact:true}).isChecked());assert.equal(await page.getByRole('switch',{name:'Use Persona',exact:true}).getAttribute('aria-checked'),'false');
 await generate().click();await page.getByText('Could not queue content. Your edits are still here; please try again.',{exact:true}).waitFor();await visit();assert.equal(await input('Generation prompt').inputValue(),'Remember this exact prompt\n世界 🌿');
 const owner=data.user.id,workspace=data.workspace.id;data.user.id='different-user';await visit();assert.equal(await input('Generation prompt').inputValue(),'');data.user.id=owner;data.workspace.id='different-workspace';await visit();assert.equal(await input('Generation prompt').inputValue(),'');data.workspace.id=workspace;await visit();assert.equal(await input('Caption').inputValue(),'Remember my caption');
 await visit('&source=persist-source');await input('Generation prompt').fill('Research draft to keep');await generate().click();await page.getByRole('button',{name:'Generate video',exact:true}).waitFor();await visit('&source=persist-source');assert.equal(await input('Generation prompt').inputValue(),'Research draft to keep','Prompt preparation must not clear the draft');
 success=true;await generate().click();await page.getByRole('button',{name:'Generate video',exact:true}).click();await page.waitForURL('**/?view=publish');await visit('&source=persist-source');assert.notEqual(await input('Generation prompt').inputValue(),'Research draft to keep');await visit();assert.equal(await input('Caption').inputValue(),'Remember my caption','Research generation does not clear direct draft');
 await generate().click();await page.waitForURL('**/?view=publish');assert.equal(await page.evaluate(k=>localStorage.getItem(k),key()),null);await visit();assert.equal(await input('Generation prompt').inputValue(),'');assert.equal(await input('Generation model').inputValue(),'seedance-2.0');assert.equal(await input('Caption').inputValue(),'');assert.equal(await page.getByRole('switch',{name:'Use Persona',exact:true}).getAttribute('aria-checked'),'true');
 seedance=false;await visit();assert.equal(await input('Generation model').inputValue(),'veo-fast','Unavailable Seedance falls back to an available model');
 await page.setViewportSize({width:390,height:844});await input('Generation prompt').fill('Mobile retained draft');await page.reload();await input('Generation prompt').waitFor();assert.equal(await input('Generation prompt').inputValue(),'Mobile retained draft');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'.playwright-mcp/create-draft-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS new browser session with restored persisted storage, full draft/settings recovery, account/workspace/source isolation, failed-generation retention, review retention, successful generation reset, Seedance default/fallback, removed helpers/Cancel and mobile reload. All generation requests intercepted.');
})().catch(e=>{console.error(e);process.exit(1)});
