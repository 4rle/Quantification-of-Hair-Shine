(() => {
'use strict';
const A=GlossAnalysis,Regions=GlossRegions,V=GlossViewer,$=id=>document.getElementById(id),all=q=>[...document.querySelectorAll(q)];
const S={image:null,preview:null,filename:'',digest:'',demo:false,channel:'original',tool:'highlight',interaction:'pan',zoom:1,panX:0,panY:0,rois:{area:null,highlight:null,dark:null},confirmed:false,method:'manual',loading:false,records:[],ringSampling:null,profileApplied:null,development:null,selectionShape:'rect',lassoDraft:null};
const rawLoader=new GlossDngLoader();
let PU,ExportUI;let navigation,spaceHeld=false;const undoStack=[],redoStack=[];
const STORAGE='hair-gloss-records-v1';let drag=null,toastTimer,loadSeq=0;
try{const v=JSON.parse(localStorage.getItem(STORAGE)||'[]');if(Array.isArray(v))S.records=v.filter(r=>r&&typeof r.id==='string'&&typeof r.name==='string'&&r.image&&r.result&&Number.isFinite(r.result.lph)&&Number.isFinite(r.result.b)&&Number.isFinite(r.result.r)).slice(-1000);}catch{}
const fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
function toast(t){$('toast').textContent=t;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4600);}
function enabledImage(){return !!S.image&&!S.loading;}
function stats(){const ex=$('exclude').checked,b=A.measure(S.image,S.rois.highlight,ex),r=A.measure(S.image,S.rois.dark,ex);return {b,r,lph:A.ratio(b,r),overlap:A.overlaps(S.rois.highlight,S.rois.dark,S.image.width,S.image.height)};}
function changed(){S.confirmed=false;S.profileApplied=null;S.ringSampling=null;S.method='manual';PU?.invalidate();update();}
function update(){
  const has=enabledImage();PU?.sync();['autoBtn','saveOverlay','saveJson','resetRoi','applyCoords'].forEach(id=>$(id).disabled=!has);all('[data-download]').forEach(b=>b.disabled=!has);$('mono').disabled=!has||S.channel==='original';
  $('autoDarkBtn').disabled=!has || !S.rois.highlight || !!S.lassoDraft;
  $('linkDark').disabled=!has;
  let v={b:null,r:null,lph:null,overlap:false};if(has)v=stats();S.values=v;
  $('bValue').textContent=fmt(v.b?.mean[2]);$('rValue').textContent=fmt(v.r?.mean[0]);$('indexValue').textContent=fmt(v.lph,3);
  for(const [id,val] of [['highlightCount',v.b],['darkCount',v.r]])$(id).textContent=val?`${val.n.toLocaleString()}画素${val.excluded?` / 除外 ${(val.excluded/val.total*100).toFixed(1)}%`:''}`:'領域を選択してください';
  const valid=Number.isFinite(v.lph)&&!v.overlap&&v.b?.n>=20&&v.r?.n>=20;
  S.exportValid=valid;
  if(!valid)S.confirmed=false;
  $('confirmBtn').hidden=!valid||S.confirmed||!!S.lassoDraft;$('saveRecord').disabled=!valid||!S.confirmed||!!S.lassoDraft;
  $('cancelLasso').hidden=!S.lassoDraft;if(S.lassoDraft){$('saveOverlay').disabled=true;$('saveJson').disabled=true;}
  const sampling=S.ringSampling;
  $('ringWidth').hidden=!has || !sampling || !!drag?.started;
  $('ringWidth').textContent=sampling
    ? '光の輪 '+sampling.band.width+' px → 測定幅 '+sampling.width+' px（'+Math.round(sampling.widthFraction*100)+'%）'
    : '';
  const badge=$('statusBadge');badge.className='badge'+(S.confirmed?' done':Number.isFinite(v.lph)?' review':'');badge.textContent=S.lassoDraft?'選択中':S.confirmed?'領域確定':Number.isFinite(v.lph)?'要確認':'未測定';
  if(!has)$('autoNote').textContent='まず画像を開いてください。';
  else if(v.overlap)$('autoNote').textContent='2つの領域が重なっています。異なる位置を選んでください。';
  else if((v.b&&v.b.n<20)||(v.r&&v.r.n<20))$('autoNote').textContent='有効な画素が足りません。各領域を20画素以上に広げてください。';
  else if(S.confirmed)$('autoNote').textContent='領域を確定しました。状態名を付けて記録できます。';
  else if(v.b&&v.r&&v.r.mean[0]===0)$('autoNote').textContent='暗部のR平均が0のため、艶指標を計算できません。';
  else if(v.b&&v.r&&((v.b.excluded/v.b.total)>.2||(v.r.excluded/v.r.total)>.2))$('autoNote').textContent='除外画素が20%を超えています。露出や領域を見直してください。';
  else if(S.rois.highlight&&S.rois.dark)$('autoNote').textContent=(S.profileApplied?.warnings?.join(' ')||'青枠が反射の明るい帯、赤枠が移行領域を越えた暗い髪か確認してください。')+(S.method==='auto-lab'?' D1プロファイルでLab曲線を確認できます。':'');
  else $('autoNote').textContent='背景や地肌を避けて「髪の範囲」を囲むと、自動検出の範囲を限定できます。';
  $('hint').textContent=!has?'画像はこのブラウザー内で処理されます。':S.lassoDraft?'囲んで離すと確定。指2本で表示を動かすと、描きかけの線は取消。':S.interaction==='pan'?'ドラッグで画像を移動。指2本・ホイールでズーム。対象を選ぶと描画開始。':S.interaction==='adjust'?'枠をドラッグして調整。右下の角でサイズ変更。指2本なら画像のズーム・移動。':`「${labels[S.tool]}」を${S.selectionShape==='freehand'?'フリーハンド':'矩形'}で囲みます。続けて描き直せます。2本指で拡大・移動。`;
  syncInteraction();ExportUI?.sync();
  renderOverlay();syncCoords();$('recordCount').textContent=S.records.length;
}
function makeCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function preview(image,max=1500){const k=Math.min(1,max/Math.max(image.width,image.height)),c=makeCanvas(Math.max(1,Math.round(image.width*k)),Math.max(1,Math.round(image.height*k))),full=makeCanvas(image.width,image.height);full.getContext('2d').putImageData(image,0,0);c.getContext('2d').drawImage(full,0,0,c.width,c.height);full.width=full.height=1;return c;}
function fileLabels(){
  $('fileName').textContent=S.filename||'画像が選択されていません';
  $('fileSize').textContent=S.image?`${S.image.width.toLocaleString()} × ${S.image.height.toLocaleString()} px · ${S.development?'DNG → sRGB 16bit / 0–255換算':'RGB 0–255'}${S.demo?' · サンプル':''}`:'JPG・PNG・WebP・DNG / 貼り付けにも対応';
  $('rawInfo').hidden=!S.development;
  if(S.development){const d=S.development;$('rawInfoText').textContent=`${d.decoder} ${d.decoderVersion} / ${d.compression}\n出力：sRGB 16bit → 測定時に0–255換算\nWB：撮影時の記録値${d.whiteBalanceMultipliers?'（'+d.whiteBalanceMultipliers.map(x=>Number(x).toFixed(3)).join(', ')+')':''}\n露出補正：0 EV / 自動明るさ補正なし\nカメラ：${d.camera.name||d.camera.model||'不明'}`;}
  $('panelFoot').textContent=S.development?'DNGは現像後の16bit RGBから0–255換算で計算。画面とPNG保存は8bit表示です。':'RGB値は0–255。表示色の切り替えや拡大で計算値は変わりません。';
}
async function loadFile(file){
  if(!file)return;const raw=GlossRawCore.isDng(file),limit=raw?180:45;
  if(file.size>limit*1024*1024){toast(`${raw?'DNGは':'画像は'}${limit}MB以下を選んでください。`);return;}
  if(!raw&&!/^image\/(jpeg|png|webp)$/.test(file.type)&&!/[.](jpe?g|png|webp)$/i.test(file.name)){toast('JPG・PNG・WebP・DNGを選んでください。');return;}
  const seq=++loadSeq;rawLoader.cancel();S.loading=true;update();$('fileName').textContent=raw?'DNGを読み込み中…':'画像を読み込み中…';$('cancelLoad').hidden=!raw;let bitmap;
  try{
    let image,development=null;
    if(raw){
      const result=await rawLoader.decode(file,phase=>{if(seq===loadSeq)$('fileName').textContent=phase;});
      if(seq!==loadSeq)return;
      image=new ImageData(result.preview,result.width,result.height);
      image.precision={data:result.precision,channels:3,scale:1/257};development=result.development;
    }else{
      bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});if(seq!==loadSeq){bitmap.close();return;}
      GlossRawCore.validateDimensions(bitmap.width,bitmap.height);
      const c=makeCanvas(bitmap.width,bitmap.height),ctx=c.getContext('2d',{willReadFrequently:true,colorSpace:'srgb'});ctx.drawImage(bitmap,0,0);bitmap.close();bitmap=null;
      image=ctx.getImageData(0,0,c.width,c.height);c.width=c.height=1;
    }
    $('fileName').textContent='解析用データを準備中…';
    const bytes=await file.arrayBuffer(),digest=crypto.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''):A.sha256(bytes);if(seq!==loadSeq)return;
    installImage(image,file.name,false,digest,development);toast(raw?'DNGのRAW本体を現像しました。16bit RGBから測定できます。':'画像を読み込みました。髪の範囲を確認して測定してください。');
  }catch(e){if(seq===loadSeq){S.loading=false;update();fileLabels();toast(raw?('DNGを開けませんでした。'+(e.message||'ファイルを確認してください。')):e.message?.includes('画素')?e.message:'画像を読み込めませんでした。JPG・PNG・WebPを確認してください。');}bitmap?.close();}
  finally{if(seq===loadSeq){$('fileInput').value='';$('cancelLoad').hidden=true;}}
}
function installImage(image,name,demo,digest,development=null){
  ExportUI?.reset();navigation?.cancel();discardLasso();undoStack.length=redoStack.length=0;S.panX=S.panY=0;S.development=development;S.profileApplied=null;S.ringSampling=null;S.method='manual';S.image=image;S.preview=preview(image);S.filename=name;S.digest=digest;S.demo=demo;S.rois={area:null,highlight:null,dark:null};S.confirmed=false;S.loading=false;S.zoom=1;
  fileLabels();$('empty').hidden=true;$('imageWrap').hidden=false;$('stage').classList.add('has-image');
  PU?.onImage();setChannel('original');setTool('inspect');renderThumbs();update();resizeViewer();
}
function setChannel(v){S.channel=v;all('[data-channel]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.channel===String(v))));$('mono').disabled=!S.image||v==='original';renderImage();}
function renderImage(){if(!S.preview)return;const c=$('imageCanvas');c.width=S.preview.width;c.height=S.preview.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(S.preview,0,0);if(S.channel!=='original'){const im=ctx.getImageData(0,0,c.width,c.height);im.data.set(A.splitChannel(im,Number(S.channel),$('mono').checked));ctx.putImageData(im,0,0);}}
function renderThumbs(){if(!S.preview)return;const k=Math.min(1,480/S.preview.width);for(let n=0;n<3;n++){const c=$('thumb'+n);c.width=Math.max(1,Math.round(S.preview.width*k));c.height=Math.max(1,Math.round(S.preview.height*k));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(S.preview,0,0,c.width,c.height);const im=ctx.getImageData(0,0,c.width,c.height);im.data.set(A.splitChannel(im,n,$('mono').checked));ctx.putImageData(im,0,0);c.parentElement.classList.add('loaded');}}
function view(){const st=$('stage');return {iw:S.image.width,ih:S.image.height,vw:st.clientWidth,vh:st.clientHeight,zoom:S.zoom,x:S.panX,y:S.panY};}
function setView(v){S.zoom=v.zoom;S.panX=v.x;S.panY=v.y;resizeViewer();}
function resizeViewer(){if(!S.image)return;const v=V.clamp(view()),k=V.scale(v);S.zoom=v.zoom;S.panX=v.x;S.panY=v.y;const wrap=$('imageWrap');wrap.style.width=S.image.width*k+'px';wrap.style.height=S.image.height*k+'px';wrap.style.transform=`translate(calc(-50% + ${v.x}px),calc(-50% + ${v.y}px))`;$('zoomValue').textContent=Math.round(v.zoom*100)+'%';$('zoomRange').value=Math.round(v.zoom*100);$('zoomIn').disabled=!enabledImage()||v.zoom>=16;$('zoomOut').disabled=!enabledImage()||v.zoom<=1;renderOverlay();}
function zoomTo(z,anchor){if(!enabledImage())return;navigation?.cancel();const v=view();setView(V.zoomAt(v,anchor||{x:v.vw/2,y:v.vh/2},z));}
function fitView(){if(!enabledImage())return;navigation?.cancel();setView({...view(),zoom:1,x:0,y:0});}
function syncInteraction(){const has=enabledImage();all('button[data-interaction]').forEach(b=>{b.disabled=!has;b.classList.toggle('active',b.dataset.interaction===S.interaction);b.setAttribute('aria-pressed',String(b.dataset.interaction===S.interaction));});all('[data-tool]').forEach(b=>{b.disabled=!has;b.classList.toggle('active',b.dataset.tool===S.tool);b.setAttribute('aria-pressed',String(b.dataset.tool===S.tool));});$('selectionShape').disabled=!has;$('clearRoi').disabled=!has;if(!has){$('zoomIn').disabled=$('zoomOut').disabled=true;}$('undoRoi').disabled=!has||!undoStack.length;$('redoRoi').disabled=!has||!redoStack.length;for(const id of ['zoomRange','fitBtn','focusCanvas'])$(id).disabled=!has;$('stage').dataset.interaction=spaceHeld?'pan':S.interaction;}
function snapshot(){return structuredClone({rois:S.rois,method:S.method,confirmed:S.confirmed,ringSampling:S.ringSampling,profileApplied:S.profileApplied});}
function remember(before){undoStack.push(before);if(undoStack.length>20)undoStack.shift();redoStack.length=0;}
function restore(state){Object.assign(S,structuredClone(state));}
function historyStep(redo=false){if(!enabledImage())return;navigation?.cancel();discardLasso();const from=redo?redoStack:undoStack,to=redo?undoStack:redoStack;if(!from.length)return;to.push(snapshot());restore(from.pop());
  if(S.profileApplied)PU?.adopt?.(S.profileApplied);
  else PU?.invalidate();
  update();}
function showCanvas(on){
  document.body.classList.toggle('canvas-focus',on);
  const button=$('focusCanvas');
  button.setAttribute('aria-pressed',String(on));
  button.textContent=on?'完了':'全画面';
  button.title=on?'測定画面に戻る':'全画面で描く';
  requestAnimationFrame(resizeViewer);
}
async function focusCanvas(on){
  navigation.cancel();
  if(on){
    setInteraction('draw');
    $('toast').classList.remove('visible');
  }
  showCanvas(on);
  try{
    if(on && document.fullscreenEnabled){
      await document.documentElement.requestFullscreen({navigationUI:'hide'});
    }else if(!on && document.fullscreenElement){
      await document.exitFullscreen();
    }
  }catch{
    if(on)toast('このブラウザーでは画面内いっぱいに表示します。');
  }
}
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement)showCanvas(false);
  else requestAnimationFrame(resizeViewer);
});

const colors={highlight:'#4f8cf2',dark:'#ed7774',area:'#89b399'},labels={highlight:'B · ハイライト',dark:'R · 暗部',area:'髪の範囲'};
function renderOverlay(){
  const svg=$('overlay');svg.replaceChildren();if(!S.image)return;svg.setAttribute('viewBox',`0 0 ${S.image.width} ${S.image.height}`);const k=S.image.width/Math.max(10,$('imageWrap').clientWidth),font=11*k,handle=9*k;
  function el(tag,attr){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [a,v]of Object.entries(attr))e.setAttribute(a,v);svg.appendChild(e);return e;}
  if(S.ringSampling && !drag?.started && !S.lassoDraft){
    const {leftX,rightX}=S.ringSampling.band;
    const h=S.rois.highlight;
    const y=h.y+h.h/2;
    const tick=6*k;
    const d='M'+leftX+' '+(y-tick)+'v'+(2*tick)+' M'+rightX+' '+(y-tick)+'v'+(2*tick)
      +' M'+leftX+' '+y+'H'+h.x+' M'+(h.x+h.w)+' '+y+'H'+rightX;
    el('path',{d,stroke:'#fff','stroke-width':1.5,'stroke-dasharray':'5 3',
      fill:'none','vector-effect':'non-scaling-stroke','pointer-events':'none','data-ring-guide':''});
  }
  for(const key of ['area','highlight','dark']){
    if(S.lassoDraft?.key===key)continue;
    const r=S.rois[key];if(!r)continue;const color=colors[key];el('path',{d:Regions.path(r),'fill-rule':'evenodd',fill:color,'fill-opacity':key==='area'?.015:.07,stroke:color,'stroke-width':key==='area'?1.3:2,'vector-effect':'non-scaling-stroke','stroke-dasharray':key==='area'?'6 4':'none','data-roi':key});
    if(drag?.started || S.lassoDraft)continue;
    const labelWidth=(key==='highlight'?97:key==='dark'?66:72)*k;
    const labelY=key==='dark' && r.y+r.h+21*k<S.image.height ? r.y+r.h : Math.max(0,r.y-21*k);
    el('rect',{x:r.x,y:labelY,width:Math.min(labelWidth,S.image.width-r.x),height:21*k,fill:color,rx:2*k,'pointer-events':'none'});const t=el('text',{x:r.x+6*k,y:labelY+14*k,fill:'#fff','font-size':font,'font-family':'sans-serif','pointer-events':'none'});t.textContent=key==='dark'&&(S.method.startsWith('profile')||S.method==='auto-lab')?'D1 · 暗部':labels[key];
    if(S.interaction==='adjust')el('rect',{x:r.x+r.w-handle/2,y:r.y+r.h-handle/2,width:handle,height:handle,fill:'#fff',stroke:color,'stroke-width':1.5,'vector-effect':'non-scaling-stroke','data-resize':key,style:'cursor:nwse-resize'});
  }
  if(!drag?.started && !S.lassoDraft)PU?.augmentOverlay(svg,k);
  if(S.lassoDraft){const d=S.lassoDraft,p=d.points;el('path',{d:'M'+p.map(q=>q.join(' ')).join('L')+(p.length>=3?'Z':''),fill:colors[d.key],'fill-opacity':.12,'fill-rule':'evenodd',stroke:colors[d.key],'stroke-width':2,'vector-effect':'non-scaling-stroke','stroke-dasharray':'5 3','pointer-events':'none'});for(const q of p.length<20?p:[p[0]])el('circle',{cx:q[0],cy:q[1],r:3*k,fill:'#fff',stroke:colors[d.key],'stroke-width':1.5,'vector-effect':'non-scaling-stroke','pointer-events':'none'});}
}
let overlayFrame=0;function scheduleOverlay(){if(!overlayFrame)overlayFrame=requestAnimationFrame(()=>{overlayFrame=0;renderOverlay();});}
function discardLasso(){S.lassoDraft=null;drag=null;}
function setInteraction(mode){navigation?.cancel();discardLasso();S.interaction=mode;update();}
function setTool(t){navigation?.cancel();discardLasso();if(t!=='inspect'){S.tool=t;$('roiSelect').value=t;}S.interaction=t==='inspect'?'pan':'draw';update();}
function point(e){const b=$('overlay').getBoundingClientRect();return {x:Math.max(0,Math.min(S.image.width,(e.clientX-b.left)/b.width*S.image.width)),y:Math.max(0,Math.min(S.image.height,(e.clientY-b.top)/b.height*S.image.height))};}
function addLassoPoint(p){const d=S.lassoDraft;if(!d)return;const last=d.points.at(-1),min=.7*S.image.width/Math.max(10,$('imageWrap').clientWidth);if(!last||Math.hypot(p.x-last[0],p.y-last[1])>=min){d.points.push([p.x,p.y]);if(d.points.length>6000)d.points=d.points.filter((p,i)=>i%2===0||i===d.points.length-1);}}
function estimateDark(afterEdit=false){
  if(!enabledImage() || !S.rois.highlight)return;
  try{
    const profile=GlossProfile.buildHighlightProfile(S.image,S.rois.area,S.rois.highlight,
      $('exclude').checked,Number($('profileSmooth').value),$('profileMetric').value);
    const result=GlossProfile.estimate(profile,{height:Number($('d1Height').value)});
    if(!afterEdit)remember(snapshot());
    S.rois.dark=result.dark;
    S.method='profile-selected-h';
    S.confirmed=false;
    S.ringSampling=null;
    S.profileApplied={...result,usedHighlightCandidate:false};
    PU.adopt(result);
    update();
    if(!afterEdit)toast('指定したハイライトの下に暗部を設定しました。');
  }catch(error){
    if(afterEdit){
      S.rois.dark=null;
      changed();
    }
    PU.useSelectedHighlight?.();
    $('autoNote').textContent=error.message;
    toast(error.message);
  }
}
function commitEdit(before,key){
  remember(before);
  if(key==='highlight' && $('linkDark').checked){
    estimateDark(true);
    return;
  }
  changed();
}
function closeLasso(){const d=S.lassoDraft;if(!d||!S.image)return;const tolerance=.35*S.image.width/Math.max(10,$('imageWrap').clientWidth),r=Regions.polygon(Regions.simplify(d.points,tolerance),S.image.width,S.image.height);if(!r||r.points.length<3||Regions.mask(r,S.image.width,S.image.height).total<4){S.lassoDraft=null;drag=null;update();toast('内側に面積ができるように囲んでください。');return;}S.lassoDraft=null;drag=null;S.rois[d.key]=r;if(d.key!=='area')S.method='manual';commitEdit(d.before,d.key);}
function beginEdit(e){const p=point(e.raw);let key=S.tool,kind=S.selectionShape==='freehand'?'freehand':'draw';if(S.interaction==='adjust'){key=e.raw.target.dataset.resize||e.raw.target.dataset.roi;if(!key)return false;kind=e.raw.target.dataset.resize?'resize':'move';}S.tool=key;$('roiSelect').value=key;drag={id:e.id,key,kind,start:p,screen:[e.raw.clientX,e.raw.clientY],started:false,before:snapshot(),old:S.rois[key]?structuredClone(S.rois[key]):null};return true;}
function moveEdit(e){if(!drag||!S.image)return;const p=point(e.raw),d=drag,dx=p.x-d.start.x,dy=p.y-d.start.y,W=S.image.width,H=S.image.height;if(!d.started){if(Math.hypot(e.raw.clientX-d.screen[0],e.raw.clientY-d.screen[1])<5)return;d.started=true;if(d.kind==='freehand'){S.lassoDraft={key:d.key,points:[[d.start.x,d.start.y]],before:d.before};update();}}
  if(d.kind==='freehand'){const samples=e.raw.getCoalescedEvents?.();for(const sample of samples?.length?samples:[e.raw])addLassoPoint(point(sample));scheduleOverlay();return;}
  let r;if(d.kind==='draw')r={x:Math.min(p.x,d.start.x),y:Math.min(p.y,d.start.y),w:Math.max(1,Math.abs(dx)),h:Math.max(1,Math.abs(dy))};else if(d.kind==='move')r={...d.old,x:Math.max(0,Math.min(W-d.old.w,d.old.x+dx)),y:Math.max(0,Math.min(H-d.old.h,d.old.y+dy))};else r={...d.old,w:Math.max(1,d.old.w+dx),h:Math.max(1,d.old.h+dy)};S.rois[d.key]=d.kind==='draw'?A.rect(r,W,H):Regions.transform(d.old,r,W,H);scheduleOverlay();syncCoords();
}
function cancelEdit(){if(drag){restore(drag.before);drag=null;}S.lassoDraft=null;update();}
function endEdit(e){if(!drag)return;moveEdit(e);const d=drag;drag=null;if(!d.started)return;if(d.kind==='freehand'){addLassoPoint(point(e.raw));closeLasso();return;}if(d.kind==='draw'&&(S.rois[d.key].w<3||S.rois[d.key].h<3)){restore(d.before);update();toast('領域に面積ができるように囲んでください。');return;}if(d.key!=='area')S.method='manual';commitEdit(d.before,d.key);}
navigation=V.gestures({getView:view,setView,getMode:()=>S.interaction,beginEdit,moveEdit,endEdit,cancelEdit});
function pointer(e){const box=$('stage').getBoundingClientRect();return {id:e.pointerId,x:e.clientX-box.left-$('stage').clientLeft,y:e.clientY-box.top-$('stage').clientTop,button:e.button,forcePan:spaceHeld||e.button===1,raw:e};}
const stage=$('stage');stage.addEventListener('pointerdown',e=>{if(!enabledImage()||e.target.closest('button,input,select'))return;if(navigation.down(pointer(e))){stage.setPointerCapture(e.pointerId);stage.focus({preventScroll:true});e.preventDefault();}});stage.addEventListener('pointermove',e=>navigation.move(pointer(e)));stage.addEventListener('pointerup',e=>navigation.up(pointer(e)));stage.addEventListener('pointercancel',e=>navigation.up(pointer(e),true));stage.addEventListener('lostpointercapture',e=>navigation.up(pointer(e),true));
stage.addEventListener('wheel',e=>{if(!enabledImage())return;e.preventDefault();const p=pointer(e);zoomTo(S.zoom*Math.exp(-e.deltaY*(e.deltaMode===1?.035:.002)),p);},{passive:false});
$('cancelLasso').addEventListener('click',()=>{navigation.cancel();discardLasso();update();});
$('selectionShape').addEventListener('change',()=>{navigation.cancel();discardLasso();S.selectionShape=$('selectionShape').value;S.interaction='draw';update();});
all('button[data-interaction]').forEach(b=>b.addEventListener('click',()=>setInteraction(b.dataset.interaction)));
all('[data-mode]').forEach(b=>b.addEventListener('click',()=>{navigation.cancel();discardLasso();S.interaction='pan';update();}));
document.addEventListener('keydown',e=>{if((e.key!=='Escape'&&e.target.matches('input,textarea,select'))||!enabledImage()||document.querySelector('dialog[open]'))return;const canvasKey=stage.contains(e.target)||e.target===stage;if(e.key==='Escape'){if(document.body.classList.contains('canvas-focus'))focusCanvas(false);else setInteraction('pan');return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();historyStep(e.shiftKey);return;}if(!canvasKey)return;if(e.code==='Space'){e.preventDefault();if(!spaceHeld){navigation.cancel();spaceHeld=true;syncInteraction();}return;}if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='0')fitView();else if(e.key==='+'||e.key==='=')zoomTo(S.zoom*1.25);else if(e.key==='-')zoomTo(S.zoom/1.25);else{navigation.cancel();const delta={ArrowLeft:[50,0],ArrowRight:[-50,0],ArrowUp:[0,50],ArrowDown:[0,-50]}[e.key];setView(V.pan(view(),...delta));}}});
document.addEventListener('keyup',e=>{if(e.code==='Space'){spaceHeld=false;syncInteraction();}});window.addEventListener('blur',()=>{spaceHeld=false;navigation.cancel();syncInteraction();});
$('undoRoi').addEventListener('click',()=>historyStep());$('redoRoi').addEventListener('click',()=>historyStep(true));$('focusCanvas').addEventListener('click',()=>focusCanvas(!document.body.classList.contains('canvas-focus')));

function syncCoords(){const r=S.rois[$('roiSelect').value];for(const [id,key]of [['roiX','x'],['roiY','y'],['roiW','w'],['roiH','h']]){if(document.activeElement!==$(id))$(id).value=r?r[key]:'';$(id).max=S.image?(key==='x'||key==='w'?S.image.width:S.image.height):'';}}
function autoDetect(){
  if(!enabledImage())return;
  navigation.cancel();
  discardLasso();
  const source=S.image,button=$('autoBtn');
  const area=S.rois.area || A.rect({x:source.width*.05,y:source.height*.05,
    w:source.width*.9,h:source.height*.9},source.width,source.height);
  const before=snapshot();
  button.disabled=true;
  requestAnimationFrame(()=>setTimeout(()=>{
    if(source!==S.image || !enabledImage() || drag || JSON.stringify(before.rois)!==JSON.stringify(S.rois)){
      update();
      return;
    }
    let highlight=null, sampling=null, reason='';
    const result=A.autoDetect(source,area,$('exclude').checked,(Number($('profileWidth').value)||25)/100,{
      onHighlight:(region,info)=>{highlight=region;sampling=info;},
      onError:error=>{reason=error.message;}
    });
    if(!highlight){
      update();
      toast(reason || '髪の範囲を囲み直してください。');
      return;
    }
    remember(before);
    S.rois={area,highlight,dark:result?.dark??null};
    S.confirmed=false;
    S.method='auto-lab';
    S.ringSampling=sampling;
    S.profileApplied=result?{...result,usedHighlightCandidate:true}:null;
    if(result)PU.adopt(result);
    else PU.useSelectedHighlight();
    setTool('inspect');
    if(!result)$('autoNote').textContent=reason;
    toast(result?'明部と暗部を検出しました。位置を確認してください。':'明部のみ検出しました。'+reason);
  },30));
}
function getRecord(fullProfile=true){const v=stats(),id=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');return {schema:'hair-gloss-rgb-v1',id,createdAt:new Date().toISOString(),name:$('sampleName').value.trim()||'名称未設定',demo:S.demo,image:{filename:S.filename,width:S.image.width,height:S.image.height,sha256:S.demo?null:S.digest,sourceId:S.digest,development:S.development},method:S.method,confirmed:S.confirmed,settings:{rgb:S.development?'DNG developed sRGB uint16 / 257 (0-255)':'browser-decoded sRGB uint8 (0-255)',excludeClipped:$('exclude').checked,clipHigh:250,clipLow:5,alphaMin:250},regions:structuredClone(S.rois),profileAnalysis:profileExport(fullProfile),statistics:{highlight:v.b,dark:v.r},result:{b:v.b?.mean[2]??null,r:v.r?.mean[0]??null,lph:v.lph}};}
function profileExport(full){if(!S.profileApplied)return null;const p=structuredClone(S.profileApplied);if(!full){delete p.profile.raw;delete p.profile.smoothed;delete p.profile.validCounts;delete p.profile.lab;}return p;}
function recordGroup(r){return JSON.stringify([r.name,!!r.demo,r.method,r.settings?.excludeClipped,r.profileAnalysis?.method??null,r.profileAnalysis?.profile?.metric??null,r.profileAnalysis?.profile?.sampling?.widthFraction??1,r.profileAnalysis?.height??null,r.profileAnalysis?.profile?.window??null,r.image.development?.pipeline||'browser-srgb8',r.regions?.highlight?.shape||'rect',r.regions?.dark?.shape||'rect']);}
function methodLabel(r){return ({'auto-lab':'Lab自動候補','profile-selected-h':'手動明部・自動D1','profile-lab':'Lab D1曲線','profile-lab-manual':'Lab D1・境界補正',auto:'旧自動候補',manual:'手動選択',profile:'D1曲線', 'profile-manual':'D1曲線・境界補正'})[r.method]||r.method;}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(S.records));return true;}catch{toast('ブラウザーに保存できません。記録画面からCSVを書き出してください。');return false;}}
function saveRecord(){if($('saveRecord').disabled)return;const r=getRecord(false);if(S.records.some(x=>(x.image.sourceId||x.image.sha256)===(r.image.sourceId||r.image.sha256)&&recordGroup(x)===recordGroup(r))){toast('この画像は同じ状態・測定方法で記録済みです。修正する場合は記録画面で元の記録を削除してください。');return;}if(S.records.length>=1000){toast('記録は1,000件までです。CSVを書き出して古い記録を削除してください。');return;}S.records.push(r);const ok=persist();update();toast(ok?`「${r.name}」を記録しました${r.demo?'（サンプル）':''}。`:'記録は一時保持中です。CSVを書き出してください。');}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
const basename=()=>S.filename.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_');
function png(c,name){return new Promise((resolve,reject)=>c.toBlob(b=>{if(b){download(b,name);resolve();}else reject(new Error('PNGを作成できませんでした。'));},'image/png'));}
async function downloadChannel(n){if(!enabledImage())return;const btn=document.querySelector(`[data-download="${n}"]`);btn.disabled=true;toast('元の画素数でPNGを作成しています…');await new Promise(r=>setTimeout(r,30));let c;try{c=makeCanvas(S.image.width,S.image.height);c.getContext('2d').putImageData(new ImageData(A.splitChannel(S.image,n,$('mono').checked),S.image.width,S.image.height),0,0);await png(c,`${basename()}_${'RGB'[n]}${$('mono').checked?'_gray':''}.png`);toast('PNGを書き出しました。');}catch{toast('PNGを作成できませんでした。画像サイズを小さくして試してください。');}finally{if(c)c.width=c.height=1;btn.disabled=false;}}

function showHistory(){const rows=$('historyRows');rows.replaceChildren();$('historyTotal').textContent=`${S.records.length}件`;$('exportCsv').disabled=!S.records.length;$('clearHistory').disabled=!S.records.length;
  if(!S.records.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-record';td.textContent='まだ測定記録がありません。';tr.append(td);rows.append(tr);}
  for(const r of [...S.records].reverse()){const tr=document.createElement('tr');for(const [value,cls]of [[r.name+(r.demo?'（サンプル）':''),''],[methodLabel(r),''],[r.image.filename,'filename'],[fmt(r.result.b),''],[fmt(r.result.r),''],[fmt(r.result.lph,3),'']]){const td=document.createElement('td');td.textContent=value;td.className=cls;if(cls)td.title=value;tr.append(td);}const td=document.createElement('td'),b=document.createElement('button');b.textContent='×';b.setAttribute('aria-label',r.name+'の記録を削除');b.addEventListener('click',()=>{S.records=S.records.filter(x=>x.id!==r.id);persist();showHistory();update();});td.append(b);tr.append(td);rows.append(tr);}
  const groups=new Map();for(const r of S.records){const key=recordGroup(r);if(!groups.has(key))groups.set(key,{name:r.name,demo:r.demo,method:methodLabel(r)+(r.image.development?'・DNG16bit':''),height:r.profileAnalysis?.height,values:[]});groups.get(key).values.push(r.result.lph);}
  $('historySummary').replaceChildren();for(const g of groups.values()){const s=A.summary(g.values),div=document.createElement('div');div.className='stat-chip';const label=document.createElement('div');label.textContent=g.name+(g.demo?'（サンプル）':'')+' / '+g.method+(g.height?' '+g.height+'px':'');const strong=document.createElement('strong');strong.textContent=fmt(s.mean,3)+' ± '+fmt(s.sd,3);const small=document.createElement('small');small.textContent=`Lph / n=${s.n}画像${s.cv!==null?' / CV '+fmt(s.cv,1)+'%':''}`;div.append(label,strong,small);$('historySummary').append(div);}
}
function exportCsv(){const headings=['記録ID','測定日時','状態・試料名','サンプル画像','ファイル名','画像SHA256','画像幅','画像高さ','選択方法','領域確定','除外あり','平均B','平均R','Lph','ハイライト有効画素','暗部有効画素','ハイライト除外画素','暗部除外画素','H_X','H_Y','H_幅','H_高さ','D_X','D_Y','D_幅','D_高さ','範囲_X','範囲_Y','範囲_幅','範囲_高さ','D1境界y','D1交点y','D1高さ','D1境界手動補正','基準値','基準開始y','基準終了y','近似開始y','近似終了y','近似傾き','近似切片','近似R2','平滑化幅','H自動候補使用','入力形式','現像パイプライン','測定元bit数','現像WB','現像露出EV','DNG圧縮方式','H形状','H輪郭座標JSON','D形状','D輪郭座標JSON','範囲形状','範囲輪郭座標JSON','検出アルゴリズム','曲線信号','Lab白色点','H中央値Cstar','D1中央値Cstar','中央測定幅率','測定幅の基準','光の輪の横幅_px'];const rectVals=r=>r?[r.x,r.y,r.w,r.h]:['','','',''];
  const csvCell=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const rows=S.records.map(r=>[r.id,r.createdAt,r.name,r.demo?'YES':'NO',r.image.filename,r.image.sha256,r.image.width,r.image.height,r.method,r.confirmed,r.settings.excludeClipped,r.result.b,r.result.r,r.result.lph,r.statistics.highlight?.n,r.statistics.dark?.n,r.statistics.highlight?.excluded,r.statistics.dark?.excluded,...rectVals(r.regions.highlight),...rectVals(r.regions.dark),...rectVals(r.regions.area),r.profileAnalysis?.boundary,r.profileAnalysis?.intersection,r.profileAnalysis?.height,r.profileAnalysis?.manualBoundary,r.profileAnalysis?.baseline.value,r.profileAnalysis?.baseline.from,r.profileAnalysis?.baseline.to,r.profileAnalysis?.fit.from,r.profileAnalysis?.fit.to,r.profileAnalysis?.fit.slope,r.profileAnalysis?.fit.intercept,r.profileAnalysis?.fit.r2,r.profileAnalysis?.profile.window,r.profileAnalysis?.usedHighlightCandidate,r.image.development?'DNG':'image',r.image.development?.pipeline,r.image.development?.outputBits||8,r.image.development?.whiteBalance,r.image.development?.settings.exposure,r.image.development?.compression,r.regions.highlight?.shape||'rect',r.regions.highlight?.points?JSON.stringify(r.regions.highlight.points):'',r.regions.dark?.shape||'rect',r.regions.dark?.points?JSON.stringify(r.regions.dark.points):'',r.regions.area?.shape||'rect',r.regions.area?.points?JSON.stringify(r.regions.area.points):'',r.profileAnalysis?.method,r.profileAnalysis?.profile?.signal,r.profileAnalysis?.profile?.color?.whitePoint,r.profileAnalysis?.colorEvidence?.highlightC,r.profileAnalysis?.colorEvidence?.darkC,r.profileAnalysis?.profile?.sampling?.widthFraction,
    r.profileAnalysis?.profile?.sampling?.widthBasis,r.profileAnalysis?.profile?.sampling?.band?.width]);download(new Blob(['\uFEFF'+[headings,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'hair_gloss_measurements.csv');}
function demo(){++loadSeq;rawLoader.cancel();$('cancelLoad').hidden=true;const c=makeCanvas(1200,880),ctx=c.getContext('2d');ctx.fillStyle='#e5e9e2';ctx.fillRect(0,0,c.width,c.height);let seed=1992;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);const d=ctx.getImageData(0,0,c.width,c.height);
  for(let y=50;y<830;y++)for(let x=170;x<1030;x++){const bend=18*Math.sin(y/145),edge=Math.min(x-170,1030-x),grain=(Math.sin((x+bend)*1.65)+Math.sin((x+bend)*.62))*5+rand()*7,band=140*Math.exp(-(((y-355-12*Math.sin(x/155))/63)**2)),shade=8*Math.cos(x/310),v=19+grain+band+shade;if(edge<10&&rand()>.45)continue;const i=(y*1200+x)*4;d.data[i]=Math.min(245,v+12);d.data[i+1]=Math.min(245,v+5);d.data[i+2]=Math.min(245,v);d.data[i+3]=255;}ctx.putImageData(d,0,0);installImage(d,'sample-hair.png',true,'sample-generated-v1');S.rois.area={x:220,y:130,w:760,h:620};autoDetect();}
$('cancelLoad').addEventListener('click',()=>{++loadSeq;rawLoader.cancel();S.loading=false;$('cancelLoad').hidden=true;fileLabels();update();toast('DNGの読み込みを中止しました。');});
$('openFile').addEventListener('click',()=>$('fileInput').click());$('fileInput').addEventListener('change',e=>loadFile(e.target.files[0]));$('demoBtn').addEventListener('click',demo);
all('[data-channel]').forEach(b=>b.addEventListener('click',()=>setChannel(b.dataset.channel)));all('[data-view]').forEach(b=>b.addEventListener('click',()=>{if(enabledImage())setChannel(b.dataset.view);}));all('[data-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
$('mono').addEventListener('change',()=>{renderImage();renderThumbs();});$('exclude').addEventListener('change',changed);$('roiSelect').addEventListener('change',syncCoords);
$('applyCoords').addEventListener('click',()=>{if(!enabledImage())return;const a=['roiX','roiY','roiW','roiH'].map(id=>$(id).value.trim()===''?NaN:Number($(id).value));if(a.some(v=>!Number.isFinite(v))||a[2]<1||a[3]<1){toast('X・Y・幅・高さを正しく入力してください。');return;}const key=$('roiSelect').value;navigation.cancel();discardLasso();const before=snapshot();S.rois[key]=Regions.transform(S.rois[key],{x:a[0],y:a[1],w:a[2],h:a[3]},S.image.width,S.image.height);commitEdit(before,key);});
$('autoDarkBtn').addEventListener('click',()=>{
  navigation.cancel();
  estimateDark();
});
$('linkDark').addEventListener('change',()=>{
  if($('linkDark').checked && S.rois.highlight)estimateDark();
});
$('clearRoi').addEventListener('click',()=>{const key=S.tool;navigation.cancel();discardLasso();remember(snapshot());S.rois[key]=null;
  if(key==='highlight' && S.profileApplied?.profile.manualHighlight)S.rois.dark=null;
  changed();});$('resetRoi').addEventListener('click',()=>{navigation.cancel();discardLasso();remember(snapshot());S.rois={area:null,highlight:null,dark:null};changed();});$('autoBtn').addEventListener('click',autoDetect);$('confirmBtn').addEventListener('click',()=>{S.confirmed=true;update();toast('領域を確定しました。');});
$('zoomIn').addEventListener('click',()=>zoomTo(S.zoom*1.25));$('zoomOut').addEventListener('click',()=>zoomTo(S.zoom/1.25));$('fitBtn').addEventListener('click',fitView);$('zoomRange').addEventListener('input',()=>zoomTo(Number($('zoomRange').value)/100));new ResizeObserver(resizeViewer).observe($('stage'));
all('[data-download]').forEach(b=>b.addEventListener('click',()=>downloadChannel(Number(b.dataset.download))));$('saveRecord').addEventListener('click',saveRecord);$('helpBtn').addEventListener('click',()=>$('helpDialog').showModal());$('historyBtn').addEventListener('click',()=>{showHistory();$('historyDialog').showModal();});all('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));all('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));$('exportCsv').addEventListener('click',exportCsv);
$('clearHistory').addEventListener('click',()=>{if(window.confirm('すべての測定記録を削除します。CSVの書き出しは済んでいますか？')){S.records=[];persist();showHistory();update();}});
document.addEventListener('paste',e=>{if(e.target.matches('input,textarea'))return;const f=[...e.clipboardData.items].find(x=>x.type.startsWith('image/'))?.getAsFile();if(f){e.preventDefault();loadFile(f);}});let depth=0;document.addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();depth++;$('stage').classList.add('dragover');}});document.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});document.addEventListener('dragleave',()=>{if(--depth<=0){depth=0;$('stage').classList.remove('dragover');}});document.addEventListener('drop',e=>{e.preventDefault();depth=0;$('stage').classList.remove('dragover');if(e.dataTransfer.files.length)loadFile(e.dataTransfer.files[0]);});
PU=createGlossProfileUI({getImage:()=>S.image,getHighlight:()=>S.rois.highlight,getArea:()=>S.rois.area,setArea:r=>{S.rois.area=Regions.normalize(r,S.image.width,S.image.height);S.confirmed=false;},isLoading:()=>S.loading,exclude:()=>$('exclude').checked,refresh:update,resize:resizeViewer,chooseArea:()=>{setTool('area');setInteraction('draw');},notify:toast,download,basename,apply:(r,useH)=>{navigation.cancel();remember(snapshot());S.interaction='pan';S.rois.dark={...r.dark};if(useH)S.rois.highlight={...r.highlight};S.ringSampling=useH?r.profile.sampling:null;S.profileApplied={...r,usedHighlightCandidate:useH};S.method=r.profile.manualHighlight?'profile-selected-h':r.profile.metric==='lab'?(r.manualBoundary?'profile-lab-manual':'profile-lab'):(r.manualBoundary?'profile-manual':'profile');S.confirmed=false;update();}});
ExportUI=createGlossExportUI({canExport:()=>enabledImage()&&S.exportValid&&!S.lassoDraft&&!drag?.started,capture:()=>({image:S.image,record:getRecord(),base:basename()})});
update();
})();
