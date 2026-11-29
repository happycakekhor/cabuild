const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(path,mocks){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:id=>{assert(id in mocks,id);return mocks[id]},Request,Response,URL,console});return module.exports;}
(async()=>{
 for(const path of ['app/api/social/route.ts','app/api/automation/run-due/route.ts']){
  const helper=fs.readFileSync(path,'utf8').match(/function publishDescription\([\s\S]+?\n}/)[0];
  const publish=vm.runInNewContext(ts.transpileModule(helper+'\npublishDescription',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText);
  const cleared={caption:'',hashtags:[],copyRevision:1,prompt:'Private instructions',title:'Internal title'};
  assert.throws(()=>publish(cleared,{prompt:'Private asset prompt'}),/Add a caption or hashtag/);
  assert.throws(()=>publish({...cleared,caption:'  \n  '},{}),/Add a caption or hashtag/);
  assert.equal(publish({...cleared,caption:'Edited copy',hashtags:['#New']},{}),'Edited copy\n\n#New');
  assert.equal(publish({...cleared,copyRevision:0},{}),'Private instructions');
 }
 let user={workspaceId:'owner'},writes=0;
 const asset={id:'video-asset',workspaceId:'owner',type:'video',assetUrl:'https://fixture.test/video.mp4',prompt:'Original prompt',generationSettings:{model:'original'}};
 const db={assets:[asset,{id:'text-asset',workspaceId:'owner',type:'text',title:'Text',assetUrl:'data:text/plain,Original'}],publishQueue:[{id:'video',workspaceId:'owner',assetId:'video-asset',caption:'Old caption',hashtags:['#Old'],status:'done',generationType:'video',approvalStatus:'approved',approvedAt:'before'},{id:'text',workspaceId:'owner',assetId:'text-asset',caption:'Original',hashtags:[],status:'done',generationType:'text'},{id:'other',workspaceId:'other',assetId:'video-asset',caption:'PRIVATE',status:'done'}]};
 const mocks={'next/server':{NextResponse:Response},'@/lib/session':{currentUser:async()=>user},'@/lib/store':{mutateDb:async fn=>{writes++;return fn(db)},readDb:async()=>db}};
 const api=load('app/api/contents/[id]/copy/route.ts',mocks),download=load('app/api/assets/[id]/download/route.ts',mocks),presentation=load('lib/content-presentation.ts',{});
 const send=(id,body)=>api.PATCH(new Request('http://fixture/api/contents/'+id+'/copy',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),{params:{id}});
 const input={caption:'  Updated caption\n世界 🌿  ',hashtags:'#One, #Two\n#Three',copyRevision:0};
 const originalAsset=JSON.stringify(asset);let response=await send('video',{...input,workspaceId:'other',status:'published',assetUrl:'https://malicious.test'});assert.equal(response.status,200);let item=(await response.json()).item;assert.equal(item.caption,input.caption);assert.equal(item.hashtags.join(' '),'#One #Two #Three');assert.equal(item.copyRevision,1);assert.equal(item.status,'done');assert.equal(item.approvalStatus,'pending');assert.equal(JSON.stringify(asset),originalAsset);assert.equal(db.publishQueue[2].caption,'PRIVATE');
 response=await send('video',input);assert.equal(response.status,409);assert.equal((await response.json()).item.copyRevision,1);assert.equal(db.publishQueue[0].caption,input.caption);
 response=await send('video',{caption:'',hashtags:'',copyRevision:1});assert.equal(response.status,200);assert.equal(presentation.contentPresentation(db.publishQueue[0],asset,{caption:'Old fallback'}).caption,'');assert.equal(db.publishQueue[0].hashtags.length,0);
 db.publishQueue[0].publishingStartedAt='pending';assert.equal((await send('video',{...input,copyRevision:2})).status,409);db.publishQueue[0].status='published';assert.equal((await send('video',{...input,copyRevision:2})).status,200);assert.equal(db.publishQueue[0].status,'published');
 assert.equal((await send('other',input)).status,404);assert.equal((await send('missing',input)).status,404);
 for(const bad of [{...input,caption:null},{...input,hashtags:[]},{...input,copyRevision:-1},{...input,copyRevision:undefined},{...input,caption:'x'.repeat(20001)},{...input,hashtags:'x'.repeat(8001)}])assert.equal((await send('video',bad)).status,400);
 const before=writes;user=null;assert.equal((await send('video',input)).status,401);assert.equal(writes,before);user={workspaceId:'owner'};
 assert.equal((await send('text',input)).status,200);response=await download.GET(new Request('http://fixture/api/assets/text-asset/download?contentId=text'),{params:{id:'text-asset'}});assert.equal(response.status,200);assert.equal(await response.text(),input.caption+'\n\n#One #Two #Three');assert.equal(db.assets[1].assetUrl,'data:text/plain,Original','Shared source asset untouched');
 for(const contentId of ['other','video','missing'])assert.equal((await download.GET(new Request('http://fixture/api/assets/text-asset/download?contentId='+contentId),{params:{id:'text-asset'}})).status,404);
 user=null;assert.equal((await download.GET(new Request('http://fixture/api/assets/text-asset/download?contentId=text'),{params:{id:'text-asset'}})).status,401);
 console.log('PASS owner isolation/auth, validation, exact caption/newline persistence, tag parsing/clear, stale revisions, media/status/history preservation, approval reset, publishing lock, published local edits and owner-scoped current text download. No provider calls.');
})().catch(e=>{console.error(e);process.exit(1)});
