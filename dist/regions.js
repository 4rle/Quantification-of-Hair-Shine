(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossRegions=api;})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';const cache=new WeakMap(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function rect(r,W,H){const x=clamp(Math.round(r.x),0,W-1),y=clamp(Math.round(r.y),0,H-1);return {x,y,w:clamp(Math.round(r.w),1,W-x),h:clamp(Math.round(r.h),1,H-y)};}
  function polygon(points,W,H){const p=points.filter(q=>Number.isFinite(q[0])&&Number.isFinite(q[1])).map(([x,y])=>[Math.round(clamp(x,0,W)*100)/100,Math.round(clamp(y,0,H)*100)/100]);if(!p.length)return null;let x=W,y=H,u=0,v=0;for(const q of p){x=Math.min(x,q[0]);y=Math.min(y,q[1]);u=Math.max(u,q[0]);v=Math.max(v,q[1]);}x=clamp(Math.floor(x),0,W-1);y=clamp(Math.floor(y),0,H-1);return {shape:'polygon',points:p,x,y,w:Math.max(1,Math.min(W,Math.ceil(u))-x),h:Math.max(1,Math.min(H,Math.ceil(v))-y)};}
  function normalize(r,W,H){return r?.shape==='polygon'?polygon(r.points||[],W,H):rect(r,W,H);}
  function mask(region,W,H){
    const prior=cache.get(region);if(prior&&prior.W===W&&prior.H===H)return prior;
    const r=normalize(region,W,H),rows=[];let total=0;
    for(let y=r.y;y<r.y+r.h;y++){let spans=[];
      if(r.shape!=='polygon')spans=[r.x,r.x+r.w];
      else if(r.points.length>=3){const scan=y+.5,xs=[],p=r.points;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[j],b=p[i];if((a[1]<=scan&&b[1]>scan)||(b[1]<=scan&&a[1]>scan))xs.push(a[0]+(scan-a[1])*(b[0]-a[0])/(b[1]-a[1]));}xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2){const from=clamp(Math.ceil(xs[i]-.5),0,W),to=clamp(Math.ceil(xs[i+1]-.5),0,W);if(to>from)spans.push(from,to);}}
      for(let j=0;j<spans.length;j+=2)total+=spans[j+1]-spans[j];rows.push(spans);
    }
    const out={W,H,rect:r,rows,total,has(x,y){const row=rows[y-r.y];if(!row)return false;for(let i=0;i<row.length;i+=2)if(x>=row[i]&&x<row[i+1])return true;return false;}};cache.set(region,out);return out;
  }
  function overlaps(a,b,W,H){if(!a||!b||a.x>=b.x+b.w||a.x+a.w<=b.x||a.y>=b.y+b.h||a.y+a.h<=b.y)return false;if(a.shape!=='polygon'&&b.shape!=='polygon')return true;W=W||Math.max(a.x+a.w,b.x+b.w);H=H||Math.max(a.y+a.h,b.y+b.h);const am=mask(a,W,H),bm=mask(b,W,H);for(let y=Math.max(a.y,b.y);y<Math.min(a.y+a.h,b.y+b.h);y++){const ar=am.rows[y-am.rect.y]||[],br=bm.rows[y-bm.rect.y]||[];let i=0,j=0;while(i<ar.length&&j<br.length){if(Math.max(ar[i],br[j])<Math.min(ar[i+1],br[j+1]))return true;if(ar[i+1]<br[j+1])i+=2;else j+=2;}}return false;}
  function transform(region,box,W,H){const b=rect(box,W,H);if(region?.shape!=='polygon')return b;return polygon(region.points.map(([x,y])=>[b.x+(x-region.x)/region.w*b.w,b.y+(y-region.y)/region.h*b.h]),W,H);}
  function clipRect(region,box,W,H){if(region.shape!=='polygon')return rect(box,W,H);let points=region.points.map(p=>p.slice());for(const [axis,value,sign]of [[0,box.x,1],[0,box.x+box.w,-1],[1,box.y,1],[1,box.y+box.h,-1]]){const input=points;points=[];if(!input.length)break;let a=input.at(-1);for(const b of input){const ai=(a[axis]-value)*sign>=0,bi=(b[axis]-value)*sign>=0;if(ai!==bi){const t=(value-a[axis])/(b[axis]-a[axis]);points.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}if(bi)points.push(b);a=b;}}return points.length>=3?polygon(points,W,H):null;}
  function path(region){return region.shape==='polygon'?'M'+region.points.map(p=>p.join(' ')).join('L')+'Z':`M${region.x} ${region.y}h${region.w}v${region.h}h${-region.w}Z`;}
  function trace(ctx,r){ctx.beginPath();if(r.shape==='polygon'){r.points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();}else ctx.rect(r.x,r.y,r.w,r.h);}
  function simplify(points,tolerance=.5,max=1200){if(points.length<4)return points.slice();const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const stack=[[0,points.length-1]],t2=tolerance*tolerance;while(stack.length){const [from,to]=stack.pop(),a=points[from],b=points[to],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;let far=-1,dist=t2;for(let i=from+1;i<to;i++){const p=points[i],t=den?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den,0,1):0,d=(p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;if(d>dist){dist=d;far=i;}}if(far>=0){keep[far]=1;stack.push([from,far],[far,to]);}}let out=points.filter((p,i)=>keep[i]);if(out.length>max){const step=Math.ceil(out.length/max);out=out.filter((p,i)=>i%step===0||i===out.length-1);}return out;}
  return {rect,polygon,normalize,mask,overlaps,transform,clipRect,path,trace,simplify};
});
