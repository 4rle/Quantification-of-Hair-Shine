const assert=require('node:assert/strict'),Lab=require('../dist/color-lab.js'),G=require('../dist/profile.js'),A=require('../dist/analysis.js'),Regions=require('../dist/regions.js');
const close=(a,b,e=.002)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
// Standard D65/2 degree CIELAB reference coordinates (tolerances allow matrix rounding).
for(const [rgb,expected]of [[[0,0,0],[0,0,0]],[[255,255,255],[100,0,0]],[[255,0,0],[53.2408,80.0925,67.2032]],[[0,255,0],[87.7347,-86.1827,83.1793]],[[0,0,255],[32.2970,79.1875,-107.8602]],[[128,128,128],[53.585,0,0]]]){
 const l=Lab.fromRgb(...rgb);[l.L,l.a,l.b].forEach((v,i)=>close(v,expected[i]));close(l.C,Math.hypot(l.a,l.b));
}
function image(w,h,fn){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([...fn(x,y),255],(y*w+x)*4);return {width:w,height:h,data};}
// All three Lab coordinates are computed per pixel; opposite colours must not cancel C*.
const mixed=image(2,20,x=>x?[0,255,0]:[255,0,0]),p=G.buildProfile(mixed,{x:0,y:0,w:2,h:20},false,1),red=Lab.fromRgb(255,0,0),green=Lab.fromRgb(0,255,0);
close(p.raw[0],(red.L+green.L)/2);close(p.lab.a[0],(red.a+green.a)/2);close(p.lab.b[0],(red.b+green.b)/2);close(p.lab.C[0],(red.C+green.C)/2);assert.ok(p.lab.C[0]>Math.hypot(p.lab.a[0],p.lab.b[0])+20);
// Known L* ramp: exact intersection 160; colour affects peak and H selection.
const values=Array.from({length:220},(_,y)=>y<40?10:y<60?10+(y-40)*3:y<80?70:y<160?70-(y-80)*.75:10);
const cs=values.map(v=>20-(v-10)*.25);
const fixture={area:{x:0,y:0,w:20,h:220},raw:values,smoothed:values.slice(),validCounts:values.map(()=>20),metric:'lab',signal:'L*',range:[0,100],window:1,color:Lab.specification,lab:{L:values,a:cs.map(()=>0),b:cs,C:cs,smoothedC:cs}};
const r=G.estimate(fixture);close(r.intersection,160,1e-8);assert.equal(r.dark.y,160);assert.equal(r.dark.h,40);assert.equal(r.method,'lab-d65-profile-intersection-v3');assert.ok(r.colorEvidence.highlightC<r.colorEvidence.darkC);assert.equal(r.manualBoundary,false);
const manual=G.estimate(fixture,{boundary:170});assert.equal(manual.dark.y,170);assert.equal(manual.manualBoundary,true);assert.throws(()=>G.estimate(fixture,{height:70}),/確保/);
// A second equally light but strongly chromatic reflection should lose to a neutral peak.
const competing=structuredClone(fixture);for(let i=20;i<40;i++){competing.raw[i]=competing.smoothed[i]=70;competing.lab.C[i]=competing.lab.smoothedC[i]=60;}
assert.ok(G.estimate(competing).peak.y>=60);
// Do not treat 16-bit data as its rounded 8-bit preview.
const fine=image(20,200,()=>[100,80,150]);const rgb=new Uint16Array(20*200*3);for(let i=0;i<rgb.length;i+=3)rgb.set([100*257+100,80*257+20,150*257+80],i);fine.precision={data:rgb,channels:3,scale:1/257};const fp=G.buildProfile(fine,{x:0,y:0,w:20,h:200},true,1),expected=Lab.fromRgb(100+100/257,80+20/257,150+80/257);close(fp.raw[0],expected.L,1e-10);assert.ok(Math.abs(fp.raw[0]-Lab.fromRgb(100,80,150).L)>.01);
// Real RGB detection routes through the same Lab profile, stays in freehand mask,
// retains the exact 40 original rows, and B/R is still measured from raw RGB.
const src=image(80,240,(x,y)=>{const v=y<30?25:y<60?25+(y-30)*5:y<80?175:y<160?175-(y-80)*1.875:25;return [v+10,v+4,v];});
const area=Regions.polygon([[10,10],[70,10],[60,230],[20,230]],80,240),auto=A.autoDetect(src,area),same=G.estimate(G.buildCentralProfile(src,area));assert.ok(auto);assert.deepEqual(auto.dark,same.dark);assert.equal(auto.dark.h,40);assert.equal(auto.dark.shape,'polygon');assert.ok(!A.overlaps(auto.highlight,auto.dark,80,240));
const h=A.measure(src,auto.highlight),d=A.measure(src,auto.dark);assert.equal(A.ratio(h,d),h.mean[2]/d.mean[0]);assert.notEqual(A.ratio(h,d),auto.peak.value/auto.baseline.value);
const plain=image(100,200,()=>[80,80,80]);assert.equal(A.autoDetect(plain),null);
const csv=G.toCsv(auto).split('\r\n').map(x=>x.split(','));assert.equal(csv.length,auto.profile.area.h+1);assert.ok(csv[0].includes('mean_a_star'));assert.equal(csv[1][1],'L*');assert.equal(csv[1].at(-1),'D65');assert.ok(csv.every(row=>row.length===csv[0].length));
const persisted=JSON.parse(JSON.stringify(auto));assert.equal(persisted.profile.color.whitePoint,'D65');assert.equal(persisted.colorEvidence.chromaLimit,auto.colorEvidence.chromaLimit);
console.log('CIELAB reference colours, chroma-sensitive selection, D1 geometry, original 16-bit precision, mask, unchanged B/R and CSV provenance passed.');
