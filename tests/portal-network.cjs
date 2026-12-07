const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const source=ts.transpileModule(fs.readFileSync('app/institutes/client.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
function client(fetch){const exports={};vm.runInNewContext(source,{exports,fetch,Error});return exports.portal}
(async()=>{
 const controller=new AbortController();let options;
 const portal=client(async(_url,init)=>{options=init;return {ok:true,json:async()=>({institutes:[]})}});
 await portal('directory',undefined,controller.signal);assert.equal(options.signal,controller.signal);assert.equal(options.cache,'no-store');
 await portal('status',{slug:'college'});assert.equal(options.method,'POST');assert.equal(options.body,'{"slug":"college"}');
 await assert.rejects(client(async()=>{throw new Error('internal proxy details')})('directory'),/Unable to connect/);
 await assert.rejects(client(async()=>({ok:true,json:async()=>{throw new Error('bad html')}}))('directory'),/temporarily unavailable/);
 await assert.rejects(client(async()=>({ok:false,json:async()=>({error:'Sign in as the platform owner.'})}))('health'),/Sign in as the platform owner/);
 controller.abort();const aborted=new Error('cancelled');await assert.rejects(client(async()=>{throw aborted})('directory',undefined,controller.signal),e=>e===aborted);
 console.log('Portal network checks passed: cancellation, request payload, safe network/parse errors and API errors.');
})().catch(e=>{console.error(e);process.exitCode=1});
