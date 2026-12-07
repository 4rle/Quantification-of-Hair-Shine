const assert=require('node:assert/strict'),C=require('../dist/raw-core.js'),A=require('../dist/analysis.js'),G=require('../dist/profile.js');
assert.equal(C.isDng({name:'PXL_TEST.DNG',type:''}),true);assert.equal(C.isDng({name:'photo',type:'image/x-adobe-dng'}),true);assert.equal(C.isDng({name:'x.jpg',type:'image/jpeg'}),false);
assert.throws(()=>C.validateDimensions(8000,6000),/2,800/);assert.throws(()=>C.preview16(new Uint8Array(1200),20,20),/形式/);
const rgb=new Uint16Array(20*20*3);for(let p=0;p<400;p++)rgb.set([100*257+100,80*257+20,150*257+80],p*3);
const data=C.preview16(rgb,20,20),im={width:20,height:20,data,precision:{data:rgb,channels:3,scale:1/257}};
assert.deepEqual([...data.slice(0,4)],[100,80,150,255]);
const m=A.measure(im,{x:0,y:0,w:20,h:20});assert.ok(Math.abs(m.mean[2]-(150+80/257))<1e-10);assert.ok(Math.abs(m.mean[0]-(100+100/257))<1e-10);assert.notEqual(m.mean[2],150);
const profile=G.buildProfile(im,{x:0,y:0,w:20,h:20},true,1,'legacy-y');assert.ok(Math.abs(profile.raw[0]-(.3*(100+100/257)+.59*(80+20/257)+.11*(150+80/257)))<1e-10);
// Thresholds operate on unrounded RGB16, even when the display rounds to 250 or 5.
rgb.set([250*257-1,10*257,10*257],0);rgb.set([250*257,10*257,10*257],3);rgb.set([5*257+1,0,0],6);rgb.set([5*257,0,0],9);
assert.equal(A.measure(im,{x:0,y:0,w:4,h:1}).n,2);assert.equal(A.measure(im,{x:0,y:0,w:4,h:1},false).n,4);
assert.equal(C.OPTIONS.previewFallback,false);assert.equal(C.OPTIONS.corruptionPolicy,'strict');assert.equal(C.OPTIONS.exposure,0);assert.equal(C.OPTIONS.output,'rgb16');
console.log('DNG detection, 16-bit precision, clipping, profiles and fixed development options passed.');
