const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const source=ts.transpileModule(fs.readFileSync('app/google-maps-loader.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function setup(configured=true){
 const window=new EventTarget(),scripts=[],timers=new Map();let next=0;
 const out={};vm.runInNewContext(source,{exports:out,window,Event,URLSearchParams,Error,process:{env:configured?{NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:'test-browser-key',NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID:'test-map'}:{}},setTimeout:fn=>{timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id),document:{createElement:()=>({remove(){this.removed=true;}}),head:{append:s=>scripts.push(s)}}});
 return {out,window,scripts,timers};
}
(async()=>{
 let s=setup(false);await assert.rejects(s.out.loadGoogleMaps(),/setup is pending/);assert.equal(s.scripts.length,0);
 s=setup();const first=s.out.loadGoogleMaps(),second=s.out.loadGoogleMaps();assert.equal(first,second);assert.equal(s.scripts.length,1);assert.match(s.scripts[0].src,/maps.googleapis.com/);
 s.window.google={maps:{importLibrary:async()=>{}}};s.window.sevaGoogleMapsReady();assert.equal(await first,s.window.google.maps);assert.equal(s.timers.size,0);
 s=setup();const failed=s.out.loadGoogleMaps();s.scripts[0].onerror();await assert.rejects(failed,/could not load/);assert.equal(s.scripts[0].removed,true);
 const retry=s.out.loadGoogleMaps();assert.equal(s.scripts.length,2);s.window.google={maps:{importLibrary:async()=>{}}};s.window.sevaGoogleMapsReady();await retry;
 s=setup();const timeout=s.out.loadGoogleMaps();[...s.timers.values()][0]();await assert.rejects(timeout,/could not load/);assert.equal(s.scripts[0].removed,true);
 s=setup();const denied=s.out.loadGoogleMaps();s.window.gm_authFailure();await assert.rejects(denied,/configuration/);await assert.rejects(s.out.loadGoogleMaps(),/configuration/);
 console.log('Google Maps loader: missing configuration, one shared load, network retry, timeout, authentication failure passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
