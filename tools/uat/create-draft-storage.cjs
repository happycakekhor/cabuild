const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const values=new Map(),localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},moduleStub={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/create-content-draft.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:moduleStub,exports:moduleStub.exports,localStorage});
const api=moduleStub.exports,key=api.createContentDraftKey('user','workspace');
const draft={version:1,kind:'video',prompt:'Draft\n世界 🌿',preferredModel:'seedance-2.0',preferredCopyModel:'gpt-6.1-sol',duration:'11',platform:'TikTok',usePersona:false,aspectRatio:'16:9',tone:'Educational',length:'Long',variants:'3',captionMode:'user',hashtagsMode:'user',captionInput:'Saved caption',hashtagsInput:'#Saved',selectedPersonaAssetIds:['asset-a']};
assert(api.writeCreateContentDraft(key,draft));assert.equal(JSON.stringify(api.readCreateContentDraft(key)),JSON.stringify(draft));
for(const other of [api.createContentDraftKey('user2','workspace'),api.createContentDraftKey('user','workspace2'),api.createContentDraftKey('user','workspace','source')])assert.equal(api.readCreateContentDraft(other),null);
for(const bad of ['{','null',JSON.stringify({...draft,version:2}),JSON.stringify({...draft,kind:'bad'}),JSON.stringify({...draft,captionMode:'bad'}),JSON.stringify({...draft,prompt:123}),JSON.stringify({...draft,duration:'NaN'}),JSON.stringify({...draft,selectedPersonaAssetIds:[1]})]){values.set(key,bad);assert.equal(api.readCreateContentDraft(key),null);}
api.writeCreateContentDraft(key,draft);api.clearCreateContentDraft(key);assert.equal(api.readCreateContentDraft(key),null);
localStorage.setItem=()=>{throw Error('Quota exceeded')};assert.equal(api.writeCreateContentDraft(key,draft),false);localStorage.getItem=()=>{throw Error('Storage blocked')};assert.equal(api.readCreateContentDraft(key),null);
console.log('PASS full draft roundtrip, owner/workspace/source isolation, malformed/version/type recovery, clear and blocked/quota storage safety.');
