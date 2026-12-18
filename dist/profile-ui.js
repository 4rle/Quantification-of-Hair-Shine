window.createGlossProfileUI=function(api){
  'use strict';
  const $=id=>document.getElementById(id),G=GlossProfile;let mode='normal',result=null,lastArea='',applied=false,dragging=false;
  const n=id=>$(id).value.trim()===''?NaN:Number($(id).value),fmt=(v,d=2)=>Number.isFinite(v)?v.toFixed(d):'—';
  function area(){
    if(api.getArea())return api.getArea();
    const im=api.getImage();
    if(im && !$('profileUseH').checked)return {x:0,y:0,w:im.width,h:im.height};
    return null;
  }
  function setHighlightMode(automatic){
    $('profileUseH').checked=automatic;
    $('manualHint').hidden=automatic;
    $('profileWidth').disabled=!automatic;
  }
  function useSelectedHighlight(){
    setHighlightMode(false);
    prepare();
    invalidate('指定した明部の下でD1の条件を調整し、境界を推定してください。');
  }
  function prepare(){const a=area();if(!a)return;$('baselineFrom').value=a.y+Math.floor(a.h*.8);$('baselineTo').value=a.y+a.h-1;$('fitFrom').value='';$('fitTo').value='';$('d1Boundary').value='';lastArea=JSON.stringify(a);}
  function invalidate(message='範囲・設定を変更しました。「境界を推定」で再計算してください。'){
    result=null;applied=false;$('profileApply').disabled=true;$('profileCsv').disabled=true;$('d1Boundary').disabled=true;$('d1Boundary').value='';$('profileChart').replaceChildren();$('profileEmpty').hidden=false;$('profileEmpty').textContent=message;$('profileStatus').textContent=message;
  }
  function sync(){const has=!!api.getImage()&&!api.isLoading();$('profileEstimate').disabled=!has;$('profileChooseArea').disabled=!has;if(has&&mode==='profile'&&JSON.stringify(area())!==lastArea){prepare();invalidate();}if(!has)$('profileStatus').textContent='まず画像を開いてください。';}
  function setMode(next){mode=next;document.querySelector('.app').classList.toggle('profile-mode',mode==='profile');document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===mode)));$('profilePanel').hidden=mode!=='profile';$('profileControls').hidden=mode!=='profile';$('channelPreviews').hidden=mode==='profile';$('autoBtn').hidden=mode==='profile';if(mode==='profile'&&api.getImage()){if(!area()){const im=api.getImage();api.setArea({x:Math.round(im.width*.3),y:Math.round(im.height*.05),w:Math.round(im.width*.4),h:Math.round(im.height*.9)});}if(JSON.stringify(area())!==lastArea)prepare();}sync();api.refresh();api.resize();}
  function options(boundary=null){return {height:n('d1Height'),baselineFrom:n('baselineFrom'),baselineTo:n('baselineTo'),autoFit:$('profileAutoFit').checked,fitFrom:n('fitFrom'),fitTo:n('fitTo'),boundary};}
  function showResult(r){result=r;applied=false;$('fitFrom').value=r.fit.from;$('fitTo').value=r.fit.to;$('d1Boundary').disabled=false;$('d1Boundary').value=r.boundary;$('profileApply').disabled=false;$('profileCsv').disabled=false;$('profileStatus').textContent=`${r.manualBoundary?'手動補正した境界':'境界候補'}（未反映） y=${r.boundary} px / 交点 ${fmt(r.intersection)} px\n基準${r.profile.signal}=${fmt(r.baseline.value)} / 近似 R²=${fmt(r.fit.r2,3)}${r.peakSelection?.bandCount>1?'\n明るい帯 '+r.peakSelection.bandCount+'箇所：最上側の帯を使用（y='+r.peak.y+'）':''}${r.profile.sampling?'\n測定幅 '+fmt(r.profile.sampling.widthFraction*100,0)+'% / '+r.profile.sampling.width+' px'+(r.profile.sampling.band?' / ツヤ帯の中心 x='+fmt(r.profile.sampling.band.centerX,1):''):''}${r.colorEvidence?'\nHのC*='+fmt(r.colorEvidence.highlightC)+' / D1のC*='+fmt(r.colorEvidence.darkC):''}${r.warnings.length?'\n'+r.warnings.join('\n'):''}`;renderChart();api.refresh();}
  function estimate(){if(!api.getImage())return;try{if(!area())throw new Error('明るい帯と下側の暗部を「髪の範囲」で囲んでください。');if(JSON.stringify(area())!==lastArea)prepare();const p=$('profileUseH').checked
      ? G.buildCentralProfile(api.getImage(),area(),api.exclude(),n('profileSmooth'),$('profileMetric').value,n('profileWidth')/100)
      : G.buildHighlightProfile(api.getImage(),area(),api.getHighlight(),api.exclude(),n('profileSmooth'),$('profileMetric').value);
    showResult(G.estimate(p,options()));}catch(e){invalidate(e.message);api.refresh();api.notify(e.message);}}
  function adjustBoundary(y){if(!result)return;try{showResult(G.estimate(result.profile,options(y)));}catch(e){$('profileStatus').textContent=e.message;$('profileApply').disabled=true;api.notify(e.message);}}
  function renderChart(){
    const svg=$('profileChart');svg.replaceChildren();$('profileEmpty').hidden=!!result;if(!result)return;const r=result,p=r.profile,a=p.area,L=48,R=940,T=24,B=183,w=R-L,h=B-T,x=y=>L+(y-a.y)/(a.h-1)*w,max=p.range?.[1]||255,y=v=>B-v/max*h;
    $('profileSignalLabel').textContent=p.metric==='lab'?'L* / C*ab · sRGB → Lab (D65)':'従来Y / C*ab · 過去の測定との比較';
    function el(tag,attr,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attr))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;svg.append(e);return e;}
    const text=(px,py,s,fill='#7b897f',anchor='start')=>el('text',{x:px,y:py,fill,'font-size':11,'font-family':'sans-serif','text-anchor':anchor},s);
    function band(start,end,color,label){start=Math.max(a.y,start);end=Math.min(a.y+a.h-1,end);if(end<=start)return;el('rect',{x:x(start),y:T,width:x(end)-x(start),height:h,fill:color,opacity:.12});text((x(start)+x(end))/2,15,label,color,'middle');}
    band(r.highlight.y,r.highlight.y+r.highlight.h,'#467bd0','H');band(r.highlight.y+r.highlight.h,r.boundary,'#b28722','M');band(r.boundary,r.boundary+r.height,'#cd5b57','D1');
    for(const v of (max===100?[0,25,50,75,100]:[0,64,128,192,255])){el('line',{x1:L,y1:y(v),x2:R,y2:y(v),stroke:'#e8ede6','stroke-width':1});text(L-8,y(v)+4,String(v),'#8b978d','end');}
    for(let i=0;i<=5;i++){const v=Math.round(a.y+(a.h-1)*i/5);text(x(v),B+18,String(v),'#7b897f',i===0?'start':i===5?'end':'middle');}text(R,216,'縦位置 y (px)','#8b978d','end');text(15,14,p.signal||'Y');
    function curve(values,color,width,axis=y){const step=Math.max(1,Math.floor(a.h/800));let d='',active=false;for(let i=0;i<a.h;i+=step){const v=values[i];if(!Number.isFinite(v)){active=false;continue;}d+=(active?'L':'M')+fmt(x(a.y+i))+','+fmt(axis(v));active=true;}el('path',{d,stroke:color,'stroke-width':width,fill:'none','stroke-linejoin':'round','stroke-linecap':'round'});}
    curve(p.raw,'#b5beb7',1);curve(p.smoothed,'#286f56',2);
    if(p.lab){let cMax=20;for(const v of p.lab.smoothedC)if(Number.isFinite(v))cMax=Math.max(cMax,Math.ceil(v/10)*10);const cy=v=>B-v/cMax*h;curve(p.lab.smoothedC,'#147c94',1.8,cy);for(const v of [0,cMax/2,cMax])text(R+8,cy(v)+4,fmt(v,0),'#147c94');text(R+8,14,'C*');}

    const fitEnd=Math.min(a.y+a.h-1,Math.max(r.intersection,r.fit.to)),fitStart=r.fit.from;el('line',{x1:x(fitStart),y1:y(r.fit.slope*fitStart+r.fit.intercept),x2:x(fitEnd),y2:y(r.fit.slope*fitEnd+r.fit.intercept),stroke:'#c3912a','stroke-width':2,'stroke-dasharray':'6 4'});
    el('line',{x1:L,y1:y(r.baseline.value),x2:R,y2:y(r.baseline.value),stroke:'#7b867d','stroke-width':1.4,'stroke-dasharray':'5 4'});
    el('line',{x1:x(r.baseline.from),y1:y(r.baseline.value),x2:x(r.baseline.to),y2:y(r.baseline.value),stroke:'#56685c','stroke-width':4});
    el('circle',{cx:x(r.intersection),cy:y(r.baseline.value),r:4,fill:'#fff',stroke:'#c3912a','stroke-width':2});
    el('line',{x1:x(r.boundary),y1:T,x2:x(r.boundary),y2:B,stroke:'#cb625b','stroke-width':1.6,'stroke-dasharray':'4 3'});el('circle',{cx:x(r.peak.y),cy:y(r.peak.value),r:3,fill:'#467bd0'});
    svg.dataset.yFrom=a.y;svg.dataset.yLength=a.h;svg.style.cursor='ew-resize';
  }
  function chartBoundary(e){if(!result)return;const box=$('profileChart').getBoundingClientRect(),vx=(e.clientX-box.left)/box.width*1000;if(vx<48||vx>940)return;const a=result.profile.area,y=Math.round(a.y+(vx-48)/892*(a.h-1));adjustBoundary(y);}
  $('profileChart').addEventListener('pointerdown',e=>{if(!result||e.button>0)return;dragging=true;$('profileChart').setPointerCapture(e.pointerId);chartBoundary(e);e.preventDefault();});$('profileChart').addEventListener('pointermove',e=>{if(dragging)chartBoundary(e);});for(const type of ['pointerup','pointercancel'])$('profileChart').addEventListener(type,()=>dragging=false);
  function augmentOverlay(svg,k){if(mode!=='profile'||!result)return;const r=result,a=r.profile.area;
    function el(tag,attr){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [q,v]of Object.entries(attr))e.setAttribute(q,v);e.setAttribute('pointer-events','none');svg.append(e);return e;}
    const clipped=a.shape==='polygon';if(clipped){const ns='http://www.w3.org/2000/svg',defs=document.createElementNS(ns,'defs'),clip=document.createElementNS(ns,'clipPath'),path=document.createElementNS(ns,'path');clip.id='profile-area-clip';path.setAttribute('d',GlossRegions.path(a));path.setAttribute('clip-rule','evenodd');clip.append(path);defs.append(clip);svg.append(defs);}
    const clipAttr=clipped?{'clip-path':'url(#profile-area-clip)'}:{};
    const mFrom=r.highlight.y+r.highlight.h;if(r.boundary>mFrom)el('rect',{x:a.x,y:mFrom,width:a.w,height:r.boundary-mFrom,fill:'#d8b45a','fill-opacity':.08,...clipAttr});
    if(!applied)el('path',{d:GlossRegions.path(r.dark),'fill-rule':'evenodd',stroke:'#cf655e','stroke-width':2,'stroke-dasharray':'7 4','vector-effect':'non-scaling-stroke',fill:'#cf655e','fill-opacity':.08});
    el('line',{x1:a.x,y1:r.boundary,x2:a.x+a.w,y2:r.boundary,stroke:'#c3912a','stroke-width':2,'vector-effect':'non-scaling-stroke','stroke-dasharray':'5 3',...clipAttr});
    const t=el('text',{x:a.x+a.w-5*k,y:Math.max(14*k,r.boundary-6*k),fill:'#b07512','font-size':11*k,'font-family':'sans-serif','text-anchor':'end',stroke:'#fff','stroke-width':2*k,'paint-order':'stroke'});t.textContent=`M / D1  y=${r.boundary}`;
  }
  function onImage(){setHighlightMode(true);lastArea='';invalidate('髪の範囲を囲んで「境界を推定」を押してください。');if(mode==='profile')setMode(mode);}
  $('profileEstimate').addEventListener('click',estimate);$('profileChooseArea').addEventListener('click',()=>api.chooseArea());$('d1Boundary').addEventListener('change',()=>adjustBoundary(n('d1Boundary')));
  $('d1Boundary').addEventListener('input',()=>{if(!result)return;const y=n('d1Boundary'),a=result.profile.area;if(Number.isInteger(y)&&y>result.peak.y&&y+n('d1Height')<=a.y+a.h)adjustBoundary(y);});
  for(const id of ['profileWidth','profileMetric','d1Height','baselineFrom','baselineTo','fitFrom','fitTo','profileSmooth','profileAutoFit'])$(id).addEventListener('change',()=>{$('fitFrom').disabled=$('fitTo').disabled=$('profileAutoFit').checked;invalidate();api.refresh();});
  $('profileUseH').addEventListener('change',()=>{setHighlightMode($('profileUseH').checked);
    if(!area() && api.getImage()){
      const im=api.getImage();
      api.setArea({x:0,y:0,w:im.width,h:im.height});
    }
    prepare();
    invalidate();
    api.refresh();});
  $('profileApply').addEventListener('click',()=>{if(!result||$('profileApply').disabled)return;const copy=structuredClone(result);api.apply(copy,$('profileUseH').checked);applied=true;$('profileApply').disabled=true;$('profileStatus').textContent=$('profileStatus').textContent.replace('（未反映）','（画像に反映済み）')+'\n画像に反映しました。領域を確認して確定してください。';api.refresh();api.notify('D1候補を反映しました。画像上の位置を確認して領域を確定してください。');});
  $('profileCsv').addEventListener('click',()=>{if(!result)return;api.download(new Blob(['\uFEFF'+G.toCsv(result)],{type:'text/csv;charset=utf-8'}),api.basename()+'_profile.csv');});
  function adopt(r){
    setHighlightMode(!r.profile.manualHighlight);
    lastArea=JSON.stringify(area());
    if(r.profile.sampling)$('profileWidth').value=Math.round(r.profile.sampling.widthFraction*100);
    $('fitFrom').disabled=$('fitTo').disabled=r.fit.auto;
    $('profileMetric').value=r.profile.metric||'legacy-y';$('profileSmooth').value=r.profile.window;$('d1Height').value=r.height;$('baselineFrom').value=r.baseline.from;$('baselineTo').value=r.baseline.to;$('profileAutoFit').checked=r.fit.auto;showResult(r);applied=true;$('profileApply').disabled=true;$('profileStatus').textContent=$('profileStatus').textContent.replace('（未反映）','（画像に反映済み）');}

  document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  // Native tabs also support keyboard navigation without adding another toolbar.
  document.querySelectorAll('.mode-tabs [role=tab]').forEach((b,i)=>b.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?1:1-i;const next=$(['normalModeTab','profileModeTab'][j]);next.focus();setMode(next.dataset.mode);}}));
  return {adopt,useSelectedHighlight,sync,setMode,invalidate,onImage,augmentOverlay,get mode(){return mode;}};
};
