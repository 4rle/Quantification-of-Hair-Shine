(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossLab=api;})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  // CIELAB relative to sRGB D65/2°. Not CSS Lab (D50), nor a calibrated colorimeter.
  const white=[.95047,1,1.08883],epsilon=216/24389,kappa=24389/27;
  const decode=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
  const lut=Float64Array.from({length:256},(_,i)=>decode(i));
  const linear=v=>Number.isInteger(v)&&v>=0&&v<=255?lut[v]:decode(v);
  const f=t=>t>epsilon?Math.cbrt(t):(kappa*t+16)/116;
  function fromRgb(R,G,B){
    const r=linear(R),g=linear(G),b=linear(B);
    const x=f((.4124564*r+.3575761*g+.1804375*b)/white[0]);
    const y=f(.2126729*r+.7151522*g+.0721750*b);
    const z=f((.0193339*r+.1191920*g+.9503041*b)/white[2]);
    const L=116*y-16,a=500*(x-y),bb=200*(y-z);
    return {L,a,b:bb,C:Math.hypot(a,bb)};
  }
  const specification=Object.freeze({space:'CIELAB',whitePoint:'D65',observer:'2 degree',referenceWhite:white,input:'encoded sRGB, inverse transfer function then XYZ then Lab',aggregation:'mean of per-pixel L*, a*, b*, C*ab (not Lab of mean RGB)',calibrated:false});
  return {fromRgb,specification};
});
