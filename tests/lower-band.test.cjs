const assert=require('node:assert/strict'),G=require('../dist/profile.js'),A=require('../dist/analysis.js');
function profile(two=true,noise=false){const raw=Array.from({length:360},(_,y)=>{let v=10;if(y>=30&&y<50)v=10+(y-30)*3.25;else if(y>=50&&y<65)v=75;else if(y>=65&&y<100)v=75-(y-65)*65/35;if(two){if(y>=150&&y<170)v=10+(y-150)*1.5;else if(y>=170&&y<185)v=40;else if(y>=185&&y<245)v=40-(y-185)*.5;}if(noise&&y>=270&&y<280)v=13;return v;});const C=raw.map((_,y)=>y<100?5:20);return {area:{x:0,y:0,w:40,h:360},raw,smoothed:raw.slice(),window:9,metric:'lab',signal:'L*',range:[0,100],validCounts:raw.map(()=>40),lab:{L:raw,a:C,b:C,C,smoothedC:C}};}
const p=profile(),r=G.estimate(p);assert.equal(r.peakSelection.bandCount,2);assert.ok(r.peak.y>=170&&r.peak.y<185);assert.ok(Math.abs(r.intersection-245)<1e-8);assert.equal(r.dark.y,245);assert.equal(r.dark.h,40);assert.ok(r.highlight.y>=150);assert.ok(r.peak.value<75/2+10); // lower peak weaker than half upper amplitude
assert.equal(G.estimate(profile(false)).peakSelection.bandCount,1);assert.ok(G.estimate(profile(false)).peak.y<100);
assert.equal(G.estimate(profile(true,true)).peakSelection.bandCount,2); // weak third bump is noise
const shifted=profile();shifted.area.y=17;const sr=G.estimate(shifted);assert.equal(sr.peak.y,r.peak.y+17);assert.equal(sr.dark.y,r.dark.y+17);
// Gently rippled single plateau remains one band; no split on small local maxima.
const ripple=profile(false);for(let i=50;i<65;i++)ripple.raw[i]=ripple.smoothed[i]=75+Math.sin(i)*.3;assert.equal(G.estimate(ripple).peakSelection.bandCount,1);
// Real RGB (including automatic central sampling) follows the lower band as well.
const width=160,height=360,data=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const v=Math.round(p.raw[y]*2+10);data.set([v+5,v+2,v,255],(y*width+x)*4);}const im={width,height,data},a=A.autoDetect(im);assert.ok(a);assert.equal(a.peakSelection.bandCount,2);assert.ok(a.highlight.y>140);assert.ok(a.dark.y>230);assert.equal(a.dark.h,40);assert.equal(a.highlight.w,40);
// Lower-band failure must not silently revert to the upper band.
assert.throws(()=>G.estimate(p,{height:120}),/確保/);
assert.equal(G.estimate(p,{boundary:250}).peak.y,r.peak.y);
const saved=JSON.parse(JSON.stringify(r));assert.deepEqual(saved.peakSelection.bandYs,r.peakSelection.bandYs);
const csv=G.toCsv(r).split('\r\n').map(x=>x.split(','));assert.equal(csv[1][csv[0].indexOf('bright_band_count')],'2');
console.log('Two rings choose lower weaker band, lower D1 intersection, one-band/ripple/noise guards, RGB automatic path, overrides and saved provenance passed.');
