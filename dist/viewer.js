(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossViewer=api;})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const limit=(v,a,b)=>Math.max(a,Math.min(b,v));
  function scale(v){return Math.max(.00001,Math.min(Math.max(1,v.vw-32)/v.iw,Math.max(1,v.vh-32)/v.ih))*v.zoom;}
  function clamp(v){const next={...v,zoom:limit(v.zoom,1,16)};const s=scale(next),margin=Math.min(80,next.vw/5,next.vh/5);for(const [key,size,viewport]of [['x',next.iw*s,next.vw],['y',next.ih*s,next.vh]]){const max=next.zoom===1?0:Math.max(0,(size-viewport)/2+margin);next[key]=limit(next[key]||0,-max,max)||0;}return next;}
  function sourcePoint(v,p){const s=scale(v);return {x:(p.x-v.vw/2-v.x)/s+v.iw/2,y:(p.y-v.vh/2-v.y)/s+v.ih/2};}
  function pinch(v,from,to,ratio){const zoom=limit(v.zoom*ratio,1,16),r=zoom/v.zoom;return clamp({...v,zoom,x:to.x-v.vw/2-r*(from.x-v.vw/2-v.x),y:to.y-v.vh/2-r*(from.y-v.vh/2-v.y)});}
  function zoomAt(v,p,zoom){return pinch(v,p,p,zoom/v.zoom);}
  function pan(v,dx,dy){return clamp({...v,x:v.x+dx,y:v.y+dy});}
  const center=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2}),distance=(a,b)=>Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  // Pointer arbitration is independent of the DOM so two-finger interruption
  // and the remaining-finger lock can be regression tested without a browser.
  function gestures(api){
    const points=new Map();let mode=null,start=null;
    function beginGesture(){const pair=[...points.values()].slice(0,2);start={view:api.getView(),center:center(...pair),distance:distance(...pair)};mode='gesture';}
    function down(e){if(points.has(e.id)||e.button>1)return false;points.set(e.id,e);if(points.size>1){if(mode==='edit')api.cancelEdit();beginGesture();return true;}if(e.forcePan||api.getMode()==='pan'){mode='pan';start={view:api.getView(),point:e};}else mode=api.beginEdit(e)?'edit':'idle';return true;}
    function move(e){if(!points.has(e.id))return;points.set(e.id,e);if(mode==='gesture'&&points.size>=2){const pair=[...points.values()].slice(0,2);api.setView(pinch(start.view,start.center,center(...pair),distance(...pair)/start.distance));}else if(mode==='pan')api.setView(pan(start.view,e.x-start.point.x,e.y-start.point.y));else if(mode==='edit')api.moveEdit(e);}
    function up(e,cancelled=false){if(!points.has(e.id))return;if(mode==='edit'){if(cancelled)api.cancelEdit();else api.endEdit(e);}points.delete(e.id);if(!points.size){mode=null;start=null;}else if(points.size>=2)beginGesture();else{mode='blocked';start=null;}}
    function cancel(){if(mode==='edit')api.cancelEdit();points.clear();mode=null;start=null;}
    return {down,move,up,cancel,get active(){return points.size>0;},get mode(){return mode;}};
  }
  return {scale,clamp,sourcePoint,pinch,zoomAt,pan,gestures};
});
