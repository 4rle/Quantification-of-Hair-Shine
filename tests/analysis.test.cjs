const assert=require('node:assert/strict');
const A=require('../dist/analysis.js');
function image(w,h,pixel){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(pixel(x,y),(y*w+x)*4);return {width:w,height:h,data};}
// A known two-region image must produce the exact ratio of independent means.
const im=image(10,4,(x,y)=>x<5?[100,120,150+y*2,255]:[50+y*2,20,10,255]);
const b=A.measure(im,{x:0,y:0,w:5,h:4}),r=A.measure(im,{x:5,y:0,w:5,h:4});
assert.equal(b.n,20);assert.equal(b.mean[2],153);assert.equal(r.mean[0],53);assert.equal(A.ratio(b,r),153/53);
// Clipped and transparent pixels are excluded consistently, with counts retained.
const clip=image(4,1,x=>[[250,20,20,255],[5,4,3,255],[25,40,60,0],[20,40,80,255]][x]);
let m=A.measure(clip,{x:0,y:0,w:4,h:1});assert.equal(m.n,1);assert.equal(m.excluded,3);assert.equal(m.mean[2],80);
m=A.measure(clip,{x:0,y:0,w:4,h:1},false);assert.equal(m.n,3);assert.equal(m.mean[0],275/3);
assert.equal(A.measure(image(2,2,()=>[255,255,255,255]),{x:0,y:0,w:2,h:2}).mean[0],null);
assert.equal(A.ratio(b,A.measure(image(3,3,()=>[0,20,20,255]),{x:0,y:0,w:3,h:3})),null);
assert.equal(A.overlaps({x:0,y:0,w:5,h:5},{x:5,y:0,w:5,h:5}),false);
assert.equal(A.overlaps({x:0,y:0,w:5,h:5},{x:4,y:0,w:5,h:5}),true);
assert.deepEqual(A.rect({x:99,y:-3,w:200,h:200},100,80),{x:99,y:0,w:1,h:80});
// Channel export preserves source channel values and alpha exactly.
const px=image(1,1,()=>[21,43,76,200]);assert.deepEqual([...A.splitChannel(px,2)],[0,0,76,200]);assert.deepEqual([...A.splitChannel(px,0,true)],[21,21,21,200]);
const s=A.summary([1,2,3,NaN]);assert.equal(s.n,3);assert.equal(s.mean,2);assert.equal(s.sd,1);assert.equal(A.summary([1]).sd,null);
// Auto-detection finds an obvious bright stripe inside the specified hair area,
// and cannot propose background pixels outside it. Uniform scenes return no result.
const stripe=image(400,320,(x,y)=>x<40||x>360?[230,230,230,255]:y>=110&&y<=140?[170,170,170,255]:[40,30,25,255]);
const detected=A.autoDetect(stripe,{x:60,y:30,w:280,h:260});assert.ok(detected);for(const key of ['highlight','dark']){const r=detected[key];assert.ok(r.x>=60&&r.x+r.w<=340&&r.y>=30&&r.y+r.h<=290);}assert.equal(A.overlaps(detected.highlight,detected.dark),false);
assert.ok(A.measure(stripe,detected.highlight).mean[2]>A.measure(stripe,detected.dark).mean[2]+50);
assert.equal(A.autoDetect(image(200,200,()=>[80,80,80,255])),null);
const crypto=require('node:crypto');for(const n of [0,3,55,56,63,64,65,4096]){const bytes=Buffer.alloc(n,97);assert.equal(A.sha256(bytes),crypto.createHash('sha256').update(bytes).digest('hex'));}
console.log('All measurement, detection, export and checksum assertions passed.');
