const assert=require('node:assert/strict'),G=require('../dist/profile.js'),A=require('../dist/analysis.js');
// Off-centre hair ROI: its middle, not image centre, must be selected.
const width=600,height=240,data=new Uint8ClampedArray(width*height*4);
const level=y=>y<30?25:y<60?25+(y-30)*5:y<80?175:y<160?175-(y-80)*1.875:25;
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const v=x>=120&&x<160?level(y):y<100?230:80;data.set([v+5,v+2,v,255],(y*width+x)*4);
}
const image={width,height,data},area={x:60,y:10,w:160,h:220};
const p=G.buildCentralProfile(image,area),r=A.autoDetect(image,area);
assert.equal(p.area.x,120);assert.equal(p.area.w,40);assert.deepEqual(p.searchArea,area);assert.equal(p.sampling.widthFraction,.25);
assert.ok(r);assert.equal(r.highlight.x,120);assert.equal(r.dark.x,120);assert.equal(r.highlight.w,40);assert.equal(r.dark.w,40);assert.equal(r.dark.h,40);
assert.deepEqual(r.dark,G.estimate(G.buildProfile(image,{x:120,y:10,w:40,h:220})).dark);
// Wide display/search bounds are retained so repeated automatic detection never
// repeatedly shrinks the central strip. 100% retains the entire selected width.
assert.deepEqual(G.buildCentralProfile(image,r.profile.searchArea).area,p.area);
assert.equal(G.buildCentralProfile(image,area,true,9,'lab',1).area.w,160);
assert.equal(G.buildCentralProfile(image,area,true,9,'lab',.5).area.w,80);
assert.throws(()=>G.buildCentralProfile(image,area,true,9,'lab',0),/測定幅/);
assert.throws(()=>G.buildCentralProfile(image,area,true,9,'lab',1.1),/測定幅/);
// The quotient still uses independent pixel means, no rescaling or Lab ratio.
const h=A.measure(image,r.highlight),d=A.measure(image,r.dark);assert.equal(A.ratio(h,d),h.mean[2]/d.mean[0]);
const csv=G.toCsv(r).split('\r\n').map(row=>row.split(','));assert.equal(csv[1][csv[0].indexOf('sample_x')],'120');assert.equal(csv[1][csv[0].indexOf('sample_width')],'40');assert.equal(csv[1][csv[0].indexOf('central_width_fraction')],'0.25');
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
  assert.ok(Math.abs(sampling.band.centerX-expectedCenter)<=4);
  assert.equal(sampling.width,80);
  assert.equal(detected.highlight.w,80);
  assert.equal(detected.dark.w,80);
  assert.equal(detected.highlight.x,detected.dark.x);
  assert.equal(detected.dark.h,40);
  if(left===40)assert.equal(detected.highlight.x,search.x);
  else assert.ok(Math.abs(detected.highlight.x+40-expectedCenter)<=5);
  assert.ok(A.measure(shifted,detected.highlight).mean[2]>100);
}
console.log('Central narrow ROI, off-centre head, matching H/D1 widths, preserved search area, adjustable width, unchanged calculation and CSV provenance passed.');
