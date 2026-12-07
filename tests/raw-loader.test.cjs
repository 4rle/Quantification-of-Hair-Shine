const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const workers=[],timers=new Map();let id=0;
class Worker{constructor(url,options){this.url=url;this.options=options;workers.push(this);}postMessage(value){this.sent=value;}terminate(){this.terminated=true;}}
const context={window:{},document:{baseURI:'https://example.test/'},Worker,WebAssembly:{},URL,DOMException,setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:n=>timers.delete(n)};
vm.runInNewContext(fs.readFileSync(require.resolve('../dist/raw-loader.js'),'utf8'),context);
(async()=>{
  const loader=new context.window.GlossDngLoader(),first=loader.decode({name:'one.dng'}).catch(e=>e);
  const second=loader.decode({name:'two.dng'});assert.equal((await first).name,'AbortError');assert.ok(workers[0].terminated);assert.equal(workers[1].options.type,'module');
  const result={width:20,height:20};workers[1].onmessage({data:result});assert.equal(await second,result);assert.ok(workers[1].terminated);assert.equal(loader.active,null);assert.equal(timers.size,0);
  const cancelled=loader.decode({name:'cancel.dng'}).catch(e=>e);loader.cancel();assert.equal((await cancelled).name,'AbortError');assert.equal(timers.size,0);
  const timeout=loader.decode({name:'timeout.dng'}).catch(e=>e);[...timers.values()][0]();assert.match((await timeout).message,/時間内/);assert.equal(timers.size,0);assert.ok(workers.at(-1).terminated);
  const failure=loader.decode({name:'module.dng'}).catch(e=>e);workers.at(-1).onerror({preventDefault(){}});assert.match((await failure).message,/モジュール/);assert.equal(loader.active,null);assert.equal(timers.size,0);
  console.log('RAW worker cancellation, stale-load replacement, timeout, load-error and termination lifecycle passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
