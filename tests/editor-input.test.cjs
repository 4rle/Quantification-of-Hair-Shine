// Exercise the actual app event handlers against a minimal in-memory DOM.
// No browser state, UI automation, sensor fixture or production hooks needed.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const handlers=new Map(),els=new Map(),buttons=[],frames=[];
function flushFrames(){while(frames.length)frames.shift()();}
class Element{
  constructor(id=''){this.id=id;this.dataset={};this.style={};this.attrs={};this.children=[];this.value='';this.checked=false;this.disabled=false;this.listeners={};this.clientWidth=900;this.clientHeight=600;this.clientLeft=this.clientTop=0;this.classList={values:new Set(),add(...v){v.forEach(x=>this.values.add(x));},remove(...v){v.forEach(x=>this.values.delete(x));},contains(v){return this.values.has(v);},toggle(v,on){if(on??!this.values.has(v))this.values.add(v);else this.values.delete(v);}};}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
  fire(k,e={}){e.target??=this;e.preventDefault??=()=>{};for(const f of this.listeners[k]||[])f(e);}
  setAttribute(k,v){this.attrs[k]=String(v);if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v);}
  getAttribute(k){return this.attrs[k];}
  appendChild(c){this.children.push(c);return c;}append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}
  focus(){document.activeElement=this;}matches(q){return q.split(',').some(x=>x===this.tag);}closest(){return null;}contains(e){return e===this||e===get('overlay');}setPointerCapture(){}
  getBoundingClientRect(){if(this.id==='overlay'){const w=parseFloat(get('imageWrap').style.width)||900,h=parseFloat(get('imageWrap').style.height)||600,t=get('imageWrap').style.transform||'',m=[...t.matchAll(/\+ ([\d.e+-]+)px/g)];return {left:450-w/2+(Number(m[0]?.[1])||0),top:300-h/2+(Number(m[1]?.[1])||0),width:w,height:h};}return {left:0,top:0,width:900,height:600};}
  getContext(){return {fillRect(){},putImageData(){},drawImage(){},getImageData:(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})};}
}
const get=id=>{if(!els.has(id))els.set(id,new Element(id));return els.get(id);};
for(const [type,values]of [['tool',['area','highlight','dark']],['interaction',['pan','adjust','draw']],['mode',['normal','profile']]])for(const value of values){const b=new Element();b.dataset[type]=value;buttons.push(b);}
const document={getElementById:get,activeElement:null,body:new Element(),createElement:tag=>{const e=new Element();e.tag=tag;return e;},createElementNS:()=>new Element(),querySelectorAll:q=>{const m=q.match(/^(?:button)?\[data-([\w]+)\]$/);return m?buttons.filter(b=>m[1]in b.dataset):[];},querySelector:()=>null,addEventListener(k,f){(handlers.get(k)||handlers.set(k,[]).get(k)).push(f);}};
for(let i=0;i<3;i++)get('thumb'+i).parentElement=new Element();
get('exclude').checked=true;get('roiSelect').value='highlight';get('selectionShape').value='rect';
const context={console,document,structuredClone,crypto:require('node:crypto').webcrypto,Uint8ClampedArray,Uint8Array,Float64Array,Math,Number,JSON,Blob,URL,Set,Map,Promise,ImageData:class{},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:f=>{frames.push(f);return frames.length;},ResizeObserver:class{observe(){}},localStorage:{getItem:()=>null},GlossAnalysis:require('../dist/analysis.js'),GlossRegions:require('../dist/regions.js'),GlossViewer:require('../dist/viewer.js'),GlossDngLoader:class{cancel(){}},createGlossExportUI:()=>({sync(){},reset(){}}),createGlossProfileUI:()=>({sync(){},invalidate(){},onImage(){},augmentOverlay(){}})};context.window={addEventListener(){}};
vm.runInNewContext(fs.readFileSync(require.resolve('../dist/app.js'),'utf8'),context);
get('demoBtn').fire('click');
const button=(key,value)=>buttons.find(b=>b.dataset[key]===value);
const roi=key=>get('overlay').children.find(e=>e.dataset.roi===key)?.attrs.d;
const pointer=(type,id,x,y)=>{get('stage').fire(type,{pointerId:id,clientX:x,clientY:y,button:0,target:get('overlay')});flushFrames();};
const tap=(id,x,y)=>{pointer('pointerdown',id,x,y);pointer('pointerup',id,x,y);};
const shape=value=>{get('selectionShape').value=value;get('selectionShape').fire('change');};
const drawCircle=(id,cx,cy,r)=>{pointer('pointerdown',id,cx+r,cy);for(let i=1;i<=80;i++){const t=i*Math.PI/40;pointer('pointermove',id,cx+r*Math.cos(t),cy+r*Math.sin(t));}pointer('pointerup',id,cx+r,cy);};
shape('freehand');button('tool','highlight').fire('click');tap(1,450,300);assert.equal(roi('highlight'),undefined);assert.equal(button('interaction','draw').attrs['aria-pressed'],'true');
tap(2,450,300);assert.equal(roi('highlight'),undefined);assert.equal(get('statusBadge').textContent,'未測定');
drawCircle(3,440,220,28);const first=roi('highlight');assert.ok(first?.split('L').length>20);assert.equal(button('interaction','draw').attrs['aria-pressed'],'true');assert.ok(Number(get('bValue').textContent)>0);
button('tool','dark').fire('click');shape('rect');button('interaction','draw').fire('click');pointer('pointerdown',4,410,360);pointer('pointermove',4,465,395);pointer('pointerup',4,465,395);assert.ok(Number(get('indexValue').textContent)>0);
get('confirmBtn').fire('click');const before={h:roi('highlight'),d:roi('dark'),lph:get('indexValue').textContent};assert.equal(get('statusBadge').textContent,'領域確定');
// A second finger must roll back a partially drawn rectangle and preserve
// confirmation. Its remaining partner cannot resume the old drawing.
button('tool','highlight').fire('click');button('interaction','draw').fire('click');pointer('pointerdown',5,400,250);pointer('pointermove',5,440,280);assert.notEqual(roi('highlight'),before.h);pointer('pointerdown',6,500,350);assert.equal(roi('highlight'),before.h);assert.equal(get('statusBadge').textContent,'領域確定');pointer('pointermove',6,600,400);assert.ok(parseInt(get('zoomValue').textContent)>100);pointer('pointerup',6,600,400);pointer('pointermove',5,470,310);pointer('pointerup',5,470,310);assert.equal(roi('highlight'),before.h);assert.equal(get('indexValue').textContent,before.lph);
get('fitBtn').fire('click');assert.equal(get('zoomValue').textContent,'100%');shape('freehand');button('interaction','draw').fire('click');drawCircle(7,470,220,35);assert.notEqual(roi('highlight'),before.h);assert.equal(button('interaction','draw').attrs['aria-pressed'],'true');get('undoRoi').fire('click');assert.equal(roi('highlight'),before.h);assert.equal(get('statusBadge').textContent,'領域確定');get('redoRoi').fire('click');assert.notEqual(roi('highlight'),before.h);
// Default navigation can drag across a region without editing it.
button('interaction','pan').fire('click');const committed=roi('highlight');get('zoomIn').fire('click');pointer('pointerdown',8,440,300);pointer('pointermove',8,500,320);pointer('pointerup',8,500,320);assert.equal(roi('highlight'),committed);
console.log('Actual editor handlers: tap gating, curved lasso commit, continuous drawing, rectangle rollback on pinch, confirmation preservation, remaining-finger lock, undo/redo and view-only pan passed.');
