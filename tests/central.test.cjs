const assert=require('node:assert/strict'),G=require('../dist/profile.js'),A=require('../dist/analysis.js');
// Only 40 columns contain the ring in a 160-column search area.
const width=600,height=240,data=new Uint8ClampedArray(width*height*4);
const level=y=>y<30?25:y<60?25+(y-30)*5:y<80?175:y<160?175-(y-80)*1.875:25;
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const v=x>=120&&x<160?level(y):y<100?230:80;data.set([v+5,v+2,v,255],(y*width+x)*4);
}
const image={width,height,data},area={x:60,y:10,w:160,h:220};
const p=G.buildCentralProfile(image,area),r=A.autoDetect(image,area);
assert.deepEqual(p.area,{x:135,y:10,w:10,h:220});
assert.deepEqual(p.searchArea,area);
assert.equal(p.sampling.widthFraction,.25);
assert.equal(p.sampling.band.width,40);
assert.equal(p.sampling.widthBasis,'detected-ring');
assert.ok(r);
assert.equal(r.highlight.x,135);
assert.equal(r.dark.x,135);
assert.equal(r.highlight.w,10);
assert.equal(r.dark.w,10);
assert.equal(r.dark.h,40);
assert.deepEqual(r.dark,G.estimate(G.buildProfile(image,p.area)).dark);
assert.deepEqual(G.buildCentralProfile(image,r.profile.searchArea).area,p.area);
assert.equal(G.buildCentralProfile(image,area,true,9,'lab',1).area.w,40);
assert.equal(G.buildCentralProfile(image,area,true,9,'lab',.5).area.w,20);
assert.throws(()=>G.buildCentralProfile(image,area,true,9,'lab',0),/測定幅/);
assert.throws(()=>G.buildCentralProfile(image,area,true,9,'lab',1.1),/測定幅/);
// The quotient still uses independent pixel means, no rescaling or Lab ratio.
const h=A.measure(image,r.highlight),d=A.measure(image,r.dark);assert.equal(A.ratio(h,d),h.mean[2]/d.mean[0]);
const csv=G.toCsv(r).split('\r\n').map(row=>row.split(','));for(const [column,value] of Object.entries({sample_x:'135',sample_width:'10',
  central_width_fraction:'0.25',width_basis:'detected-ring',ring_width_px:'40'})){
  assert.equal(csv[1][csv[0].indexOf(column)],value);
}
// The geometric centre has no reflection. Detect each off-centre band
// before fitting H/D1 and retain the chosen measurement width near edges.
const search={x:40,y:10,w:320,h:220};
for(const [left,right,expectedCenter] of [[55,125,90],[275,345,310],[40,102,71]]){
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const value=x>=left&&x<right?level(y):30;
    data.set([value+5,value+2,value,255],(y*width+x)*4);
  }
  const shifted={width,height,data},detected=A.autoDetect(shifted,search);
  assert.ok(detected, `Expected detection for x=${left}–${right}`);
  const {sampling}=detected.profile;
  const expectedWidth=Math.round((right-left)/4);
  assert.equal(sampling.band.centerX,expectedCenter);
  assert.equal(sampling.band.width,right-left);
  assert.equal(sampling.width,expectedWidth);
  assert.equal(detected.highlight.w,expectedWidth);
  assert.equal(detected.dark.w,expectedWidth);
  assert.equal(detected.highlight.x,detected.dark.x);
  assert.equal(detected.dark.h,40);
  assert.ok(Math.abs(detected.highlight.x+expectedWidth/2-expectedCenter)<=.5);
  assert.ok(A.measure(shifted,detected.highlight).mean[2]>100);
}

// Widen only the hair below the reflection, including an asymmetric flare.
const Regions=require('../dist/regions.js');
for(const [left,right] of [[100,180],[40,420],[0,600]]){
  const hair=Regions.polygon([[100,10],[180,10],[180,140],[right,230],[left,230],[100,140]],width,height);
  const flare=A.autoDetect(image,hair);
  assert.equal(flare.profile.sampling.band.width,40);
  assert.equal(flare.highlight.w,10);
  assert.equal(flare.highlight.x,135);
  assert.equal(flare.dark.w,10);
  assert.equal(flare.dark.x,135);
  assert.equal(A.ratio(A.measure(image,flare.highlight),A.measure(image,flare.dark)),A.ratio(h,d));
}
assert.throws(()=>G.buildCentralProfile(image,{x:0,y:10,w:80,h:220}),/光の輪/);
console.log('Ring-relative width, flared masks, edge alignment, repeatability, B/R and CSV metadata passed.');
