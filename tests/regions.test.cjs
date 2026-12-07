const assert=require('node:assert/strict'),R=require('../dist/regions.js'),A=require('../dist/analysis.js'),G=require('../dist/profile.js'),E=require('../dist/annotate.js');
function image(w,h,fn){const data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(fn(x,y),(y*w+x)*4);return {width:w,height:h,data};}
const triangle=R.polygon([[0,0],[8,0],[0,8]],10,10),mask=R.mask(triangle,10,10);assert.equal(mask.total,28);assert.equal(R.mask(triangle,10,10),mask);
const im=image(10,10,(x,y)=>x+y<=6?[100,80,160,255]:[220,200,20,255]);const m=A.measure(im,triangle);assert.equal(m.total,28);assert.equal(m.excluded,0);assert.deepEqual(m.mean,[100,80,160]);assert.notEqual(A.measure(im,{x:0,y:0,w:8,h:8}).mean[2],160);
const disjoint=R.polygon([[8,8],[8,1],[1,8]],10,10);assert.equal(A.overlaps(triangle,disjoint,10,10),false);assert.equal(A.overlaps(triangle,{x:1,y:1,w:2,h:2},10,10),true);
const moved=R.transform(triangle,{x:2,y:2,w:4,h:4},10,10);assert.deepEqual(moved.points,[[2,2],[6,2],[2,6]]);assert.equal(R.mask(moved,10,10).total,6);
for(const polygon of [triangle,R.polygon([[1,1],[9,9],[1,9],[9,1]],10,10)]){const box={x:1,y:2,w:6,h:4},clipped=R.clipRect(polygon,box,10,10),cm=R.mask(clipped,10,10),orig=R.mask(polygon,10,10);for(let y=0;y<10;y++)for(let x=0;x<10;x++)assert.equal(cm.has(x,y),orig.has(x,y)&&x>=1&&x<7&&y>=2&&y<6);}
const circle=R.polygon(Array.from({length:180},(_,i)=>[50+30*Math.cos(i*Math.PI/90),50+30*Math.sin(i*Math.PI/90)]),100,100);assert.ok(Math.abs(R.mask(circle,100,100).total-Math.PI*900)<30);
const serial=JSON.parse(JSON.stringify(circle));assert.equal(R.mask(serial,100,100).total,R.mask(circle,100,100).total);
const area=R.polygon([[25,10],[75,10],[65,210],[35,210]],100,220);
const val=y=>y<40?20:y<60?20+(y-40)*8:y<80?180:y<160?180-(y-80)*2:20;
const src=image(100,220,(x,y)=>{const left=25+(y+.5-10)*.05,right=75-(y+.5-10)*.05,v=x+.5>=left&&x+.5<right?val(y):230;return [v,v,v,255];});
const p=G.buildProfile(src,area,true,9,'legacy-y'),d=G.estimate(p);assert.equal(d.boundary,160);assert.equal(d.dark.shape,'polygon');assert.equal(d.dark.h,40);assert.ok(A.measure(src,d.dark).n<d.dark.w*40);assert.equal(A.measure(src,d.dark).mean[0],20);
for(let y=d.dark.y;y<d.dark.y+d.dark.h;y++)for(let x=d.dark.x;x<d.dark.x+d.dark.w;x++)if(R.mask(d.dark,100,220).has(x,y))assert.ok(R.mask(area,100,220).has(x,y));
const precision=new Uint16Array(10*10*3).fill(100*257+64);const raw={...im,precision:{data:precision,channels:3,scale:1/257}};assert.ok(Math.abs(A.measure(raw,triangle).mean[0]-(100+64/257))<1e-10);
const L=E.layout(640,480);assert.equal(L.width,720);assert.ok(L.height>480);assert.equal(L.offsetX,40);assert.deepEqual(E.labels({lph:1.23456789,b:{mean:[0,0,123.456789]},r:{mean:[99.123456]}}),{lph:'1.234568',b:'123.4568',r:'99.1235'});
console.log('Freehand interior-only statistics, pixel overlap, movement/resizing, clipping, D1 masks, RAW precision and annotation labels passed.');
