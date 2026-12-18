const assert=require('node:assert/strict'),G=require('../dist/profile.js'),A=require('../dist/analysis.js');
function profile(two=true,noise=false){const raw=Array.from({length:360},(_,y)=>{let v=10;if(y>=30&&y<50)v=10+(y-30)*3.25;else if(y>=50&&y<65)v=75;else if(y>=65&&y<100)v=75-(y-65)*65/35;if(two){if(y>=150&&y<170)v=10+(y-150)*1.5;else if(y>=170&&y<185)v=40;else if(y>=185&&y<245)v=40-(y-185)*.5;}if(noise&&y>=270&&y<280)v=13;return v;});const C=raw.map((_,y)=>y<100?5:20);return {area:{x:0,y:0,w:40,h:360},raw,smoothed:raw.slice(),window:9,metric:'lab',signal:'L*',range:[0,100],validCounts:raw.map(()=>40),lab:{L:raw,a:C,b:C,C,smoothedC:C}};}
const p=profile(),r=G.estimate(p);assert.equal(r.peakSelection.bandCount,2);assert.ok(r.peak.y>=50&&r.peak.y<65);assert.ok(Math.abs(r.intersection-100)<1e-8);assert.equal(r.dark.y,100);assert.equal(r.dark.h,40);assert.ok(r.highlight.y<65);
assert.equal(G.estimate(profile(false)).peakSelection.bandCount,1);assert.ok(G.estimate(profile(false)).peak.y<100);
assert.equal(G.estimate(profile(true,true)).peakSelection.bandCount,2); // weak third bump is noise
const shifted=profile();shifted.area.y=17;const sr=G.estimate(shifted);assert.equal(sr.peak.y,r.peak.y+17);assert.equal(sr.dark.y,r.dark.y+17);
// Gently rippled single plateau remains one band; no split on small local maxima.
const ripple=profile(false);for(let i=50;i<65;i++)ripple.raw[i]=ripple.smoothed[i]=75+Math.sin(i)*.3;assert.equal(G.estimate(ripple).peakSelection.bandCount,1);
// Real RGB (including automatic central sampling) follows the upper band as well.
const width=160,height=360,data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const v=Math.round(p.raw[y]*2+10);data.set([v+5,v+2,v,255],(y*width+x)*4);}const im={width,height,data},a=A.autoDetect(im);assert.ok(a);assert.equal(a.peakSelection.bandCount,2);assert.ok(a.highlight.y<100);assert.ok(a.dark.y<110);assert.equal(a.dark.h,40);assert.equal(a.highlight.w,40);
// A different bright band cannot be included to satisfy the requested height.
assert.throws(()=>G.estimate(p,{height:120}),/確保/);
assert.equal(G.estimate(p,{boundary:250}).peak.y,r.peak.y);
const saved=JSON.parse(JSON.stringify(r));assert.deepEqual(saved.peakSelection.bandYs,r.peakSelection.bandYs);
const csv=G.toCsv(r).split('\r\n').map(x=>x.split(','));assert.equal(csv[1][csv[0].indexOf('bright_band_count')],'2');


// The stronger, lower ring must not pull the strip away from an offset upper one.
function rings(upper, lowerStart=150){
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const high=upper(x)*Math.max(0,1-Math.abs(y-55)/30);
    const low=180*Math.max(0,1-Math.abs(y-lowerStart-32)/32);
    const v=Math.round(30+high+low);
    data.set([v+5,v+2,v,255],(y*width+x)*4);
  }
  return {width,height,data};
}
const offset=rings(x=>x>=18 && x<70 ? 95 : 0);
const detected=A.autoDetect(offset);
assert.ok(detected.peak.y<70);
assert.equal(detected.profile.sampling.band.width,52);
assert.equal(detected.highlight.w,13);
assert.ok(Math.abs(detected.highlight.x+detected.highlight.w/2-44)<=.5);
assert.equal(detected.dark.x,detected.highlight.x);
const centered=A.autoDetect(rings(x=>x<45?124:120));
assert.equal(centered.highlight.x,60);
const hand={x:85,y:175,w:33,h:15};
const lower=G.estimate(G.buildHighlightProfile(offset,null,hand));
assert.deepEqual(lower.highlight,hand);
assert.ok(lower.dark.y>200);
assert.equal(lower.dark.w,33);
assert.equal(lower.dark.x,85);
const polygon=require('../dist/regions.js').polygon([[24,51],[54,48],[62,58],[22,60]],width,height);
const manual=G.estimate(G.buildHighlightProfile(offset,null,polygon));
assert.deepEqual(manual.highlight,polygon);
assert.equal(manual.dark.x,polygon.x);
assert.equal(manual.dark.h,40);
assert.ok(manual.dark.y<100);
assert.throws(()=>G.buildHighlightProfile(offset,{x:40,y:0,w:80,h:360},polygon),/髪の範囲/);
const narrowGap=rings(()=>95,97);
assert.equal(A.autoDetect(narrowGap),null);
assert.throws(()=>G.estimate(G.buildHighlightProfile(narrowGap,null,polygon)),/確保/);

let retained;
A.autoDetect(narrowGap,null,true,.25,{onHighlight:region=>{retained=region;}});
assert.ok(retained.y<65);
const background=rings(()=>100);
for(let i=0;i<width*17;i++)background.data.set([235,235,235,255],i*4);
assert.ok(Math.abs(A.autoDetect(background).peak.y-55)<5);
console.log('Upper ring, centered ties, offset strip, selected H, close rings and background rejection passed.');
