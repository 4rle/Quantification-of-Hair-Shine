const assert=require('node:assert/strict'),G=require('../dist/profile.js'),A=require('../dist/analysis.js');
// Preserve explicit legacy-Y checks for reproducibility of past measurements.
const legacy=G.buildProfile;G.buildProfile=(im,area,exclude=true,window=9)=>legacy(im,area,exclude,window,'legacy-y');
function image(w,h,pixel){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(pixel(x,y),(y*w+x)*4);return {width:w,height:h,data};}
function intensity(y){return y<40?20:y<60?20+(y-40)*8:y<80?180:y<160?180-(y-80)*2:20;}
const im=image(120,220,(x,y)=>[intensity(y),intensity(y),intensity(y),255]),area={x:10,y:10,w:100,h:200};
const p=G.buildProfile(im,area,true,9),r=G.estimate(p);
assert.equal(p.raw.length,200);assert.equal(p.validCounts[90],100);assert.ok(Math.abs(r.baseline.value-20)<1e-8);assert.ok(Math.abs(r.intersection-160)<1e-8);assert.equal(r.boundary,160);assert.deepEqual(r.dark,{x:10,y:160,w:100,h:40});assert.ok(Math.abs(r.fit.slope+2)<1e-8);assert.ok(r.fit.r2>.99999);assert.equal(r.manualBoundary,false);
const m=A.measure(im,r.dark);assert.equal(m.n,4000);assert.ok(Math.abs(m.mean[0]-20)<1e-8);
const adjusted=G.estimate(p,{boundary:170});assert.equal(adjusted.boundary,170);assert.equal(adjusted.manualBoundary,true);assert.equal(adjusted.dark.h,40);assert.equal(adjusted.intersection,r.intersection);
const manual=G.estimate(p,{autoFit:false,fitFrom:105,fitTo:135,height:30});assert.equal(manual.boundary,160);assert.equal(manual.fit.auto,false);assert.equal(manual.dark.h,30);
assert.throws(()=>G.estimate(p,{height:60}),/確保/);assert.throws(()=>G.estimate(p,{boundary:195}),/確保/);assert.throws(()=>G.estimate(p,{boundary:40}),/確保/);assert.throws(()=>G.estimate(p,{height:0}),/高さ/);
assert.throws(()=>G.estimate(p,{baselineFrom:1,baselineTo:9}),/基準線/);assert.throws(()=>G.estimate(p,{autoFit:false,fitFrom:42,fitTo:55}),/下降/);
assert.throws(()=>G.estimate(G.buildProfile(image(50,200,()=>[40,40,40,255]),{x:0,y:0,w:50,h:200})),/差が小さ/);
assert.throws(()=>G.buildProfile(im,area,true,4),/奇数/);assert.throws(()=>G.buildProfile(im,{x:0,y:0,w:200,h:100}),/画像内/);
const masks=image(10,20,(x,y)=>y===5?[0,0,0,255]:[30,50,80,x<2?0:255]);const mp=G.buildProfile(masks,{x:0,y:0,w:10,h:20},true,1);assert.equal(mp.raw[5],null);assert.equal(mp.validCounts[0],8);assert.ok(Math.abs(mp.raw[0]-(.3*30+.59*50+.11*80))<1e-8);
const noMask=G.buildProfile(masks,{x:0,y:0,w:10,h:20},false,1);assert.equal(noMask.raw[5],0);
// No alternate image scale is introduced: a one-row shift in the source creates
// a one-row shift in the boundary and the 40-row region remains exactly 40 rows.
const shifted=image(120,230,(x,y)=>{const v=intensity(y-7);return [v,v,v,255];});const sr=G.estimate(G.buildProfile(shifted,{x:10,y:17,w:100,h:200}));assert.equal(sr.boundary,167);assert.equal(sr.dark.h,40);
console.log('Profile regression, baseline, intersection, original-pixel D1 size, overrides and failure guards passed.');
