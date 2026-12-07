const assert=require('node:assert/strict'),E=require('../dist/exports.js'),A=require('../dist/annotate.js');
(async()=>{
  const created=[],revoked=[],files=E.store({createObjectURL:b=>{const u='blob:'+created.length;created.push([u,b]);return u;},revokeObjectURL:u=>revoked.push(u)}),b=new Blob(['file'],{type:'image/png'});
  const t=files.begin();assert.equal(files.state,'working');const f=files.commit(t,b,'hair.png',{width:100});assert.equal(files.state,'ready');assert.equal(f.name,'hair.png');assert.equal(f.width,100);assert.equal(f.blob.size,4);
  // Reading or attempting to save the ready file never expires its URL.
  assert.equal(files.file.url,f.url);assert.deepEqual(revoked,[]);
  const next=files.begin();assert.deepEqual(revoked,[f.url]);assert.equal(files.commit(t,b,'stale.png'),null);assert.equal(files.file,null);assert.equal(files.state,'working');
  files.fail(next,'encoder failed');assert.equal(files.state,'error');assert.equal(files.error,'encoder failed');
  const retry=files.begin();assert.throws(()=>files.commit(retry,new Blob([]),'empty.png'),/空のファイル/);files.commit(retry,b,'retry.png');assert.equal(files.state,'ready');const readyUrl=files.file.url;files.clear();assert.equal(files.state,'idle');assert.equal(files.file,null);assert.equal(revoked.at(-1),readyUrl);assert.equal(files.commit(retry,b,'late.png'),null);
  await assert.rejects(E.encodePng({toBlob:cb=>cb(null)}),/PNGを生成できません/);
  await assert.rejects(E.encodePng({toBlob(){throw new Error('canvas unavailable');}}),/canvas unavailable/);
  assert.equal(await E.encodePng({toBlob:cb=>cb(b)}),b);
  let callback;let tick;let cleared=0;const timeout=E.encodePng({toBlob:cb=>callback=cb},{timers:{setTimeout:f=>{tick=f;return 7;},clearTimeout:id=>{assert.equal(id,7);cleared++;}}});tick();await assert.rejects(timeout,/時間内/);callback(b);assert.equal(cleared,1);
  assert.deepEqual(A.displaySize(8000,6000,2400),{width:2400,height:1800});assert.deepEqual(A.displaySize(6000,8000,2400),{width:1800,height:2400});assert.deepEqual(A.displaySize(640,480,2400),{width:640,height:480});assert.deepEqual(A.displaySize(8000,6000),{width:8000,height:6000});
  const polygon={shape:'polygon',x:100,y:200,w:300,h:400,points:[[100,200],[400,200],[200,600]]},projected=A.project(polygon,.3,.25);assert.deepEqual(projected.points,[[30,50],[120,50],[60,150]]);assert.equal(polygon.x,100);assert.equal(projected.h,100);
  const source={width:4,height:4,data:new Uint8ClampedArray(64)};for(let y=0;y<4;y++)for(let x=0;x<4;x++)source.data.set([x*10,y*20,100,255],(y*4+x)*4);const resized=A.resizePixels(source,2,2);assert.deepEqual([...resized.data],[10,20,100,255,30,20,100,255,10,60,100,255,30,60,100,255]);assert.equal(source.width,4);assert.equal(source.data.length,64);
  const calls=[],ctx=new Proxy({measureText:s=>({width:s.length*7}),putImageData:im=>calls.push(['pixels',im.width,im.height]),fillText:s=>calls.push(['text',s])},{get:(o,k)=>k in o?o[k]:()=>{}}),canvas={getContext:()=>ctx};
  A.draw(canvas,source,{rois:{highlight:polygon,dark:polygon},values:{lph:2.5,b:{mean:[0,0,125.12345],n:20},r:{mean:[50.04938],n:20}},filename:'source.dng',confirmed:true,exclude:true,development:{}},{maxEdge:2});assert.equal(canvas.width,720);assert.equal(canvas.height,226);assert.ok(calls.some(x=>x[0]==='text'&&x[1]==='2.500000'));assert.ok(calls.some(x=>x[0]==='text'&&x[1]==='125.1235'));assert.ok(calls.some(x=>x[0]==='pixels'&&x[1]===2&&x[2]===2));
  console.log('Prepared-file URL lifetime, retry/empty-file rejection, stale-job cancellation, PNG errors/timeouts, bounded image size, ROI projection and unchanged result labels passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
