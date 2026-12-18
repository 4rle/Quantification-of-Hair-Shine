(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./regions.js'):root.GlossRegions,typeof module==='object'&&module.exports?require('./profile.js'):root.GlossProfile);if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossAnalysis=api;})(typeof window!=='undefined'?window:globalThis,function(Regions,Profile){
  'use strict';
  const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
  function rect(r,w,h){const x=clip(Math.round(r.x),0,w-1),y=clip(Math.round(r.y),0,h-1);return {x,y,w:clip(Math.round(r.w),1,w-x),h:clip(Math.round(r.h),1,h-y)};}
  function valid(d,i,exclude){return d[i+3]>=250&&(!exclude||(Math.max(d[i],d[i+1],d[i+2])<250&&Math.max(d[i],d[i+1],d[i+2])>5));}
  function measure(image,r,exclude=true){
    if(!r)return null;const mask=Regions.mask(r,image.width,image.height);r=mask.rect;const d=image.precision?.data||image.data,stride=image.precision?.channels||4,scale=image.precision?.scale||1,s=[0,0,0],sq=[0,0,0];let n=0;
    for(let y=r.y;y<r.y+r.h;y++){const spans=mask.rows[y-r.y];for(let j=0;j<spans.length;j+=2)for(let x=spans[j];x<spans[j+1];x++){const p=y*image.width+x,i=p*stride,R=d[i]*scale,G=d[i+1]*scale,B=d[i+2]*scale,max=Math.max(R,G,B);if(image.data[p*4+3]<250||(exclude&&(max>=250||max<=5)))continue;n++;s[0]+=R;s[1]+=G;s[2]+=B;sq[0]+=R*R;sq[1]+=G*G;sq[2]+=B*B;}}
    return {rect:r,n,total:mask.total,excluded:mask.total-n,mean:s.map(v=>n?v/n:null),sd:s.map((v,c)=>n>1?Math.sqrt(Math.max(0,(sq[c]-v*v/n)/(n-1))):null)};
  }
  function ratio(a,b){return a&&b&&a.n&&b.n&&b.mean[0]>0?a.mean[2]/b.mean[0]:null;}
  const overlaps=Regions.overlaps;
  function summary(values){const v=values.filter(Number.isFinite),n=v.length;if(!n)return {n:0,mean:null,sd:null,cv:null};const mean=v.reduce((a,b)=>a+b,0)/n,sd=n>1?Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/(n-1)):null;return {n,mean,sd,cv:sd!==null&&mean!==0?sd/Math.abs(mean)*100:null};}
  function autoDetect(image,area,exclude=true,widthFraction=.25,options={}){
    area=Regions.normalize(area||{x:0,y:0,w:image.width,h:image.height},image.width,image.height);
    // One reproducible vertical Lab pipeline for both automatic ROI and D1 tab.
    // Never optimize B/R; that would bias the measured outcome upwards.
    try{
      const profile=Profile.buildCentralProfile(image,area,exclude,9,'lab',widthFraction);
      return Profile.estimate(profile,{height:40,onHighlight:options.onHighlight});
    }catch(error){
      options.onError?.(error);
      return null;
    }
  }

  function splitChannel(image,channel,mono=false){const out=new Uint8ClampedArray(image.data.length);for(let i=0;i<out.length;i+=4){const v=image.data[i+channel];if(mono)out[i]=out[i+1]=out[i+2]=v;else out[i+channel]=v;out[i+3]=image.data[i+3];}return out;}
  // SHA-256 fallback also permits the same local-only flow on HTTP previews.
  function sha256(buffer){
    const bytes=new Uint8Array(buffer),length=bytes.length,padded=new Uint8Array(Math.ceil((length+9)/64)*64);padded.set(bytes);padded[length]=128;const view=new DataView(padded.buffer);view.setUint32(padded.length-8,Math.floor(length/536870912));view.setUint32(padded.length-4,(length*8)>>>0);
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2],H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64),ro=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let o=0;o<padded.length;o+=64){for(let i=0;i<16;i++)w[i]=view.getUint32(o+i*4);for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(ro(a,7)^ro(a,18)^(a>>>3))+w[i-7]+(ro(b,17)^ro(b,19)^(b>>>10)))>>>0;}let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(ro(e,6)^ro(e,11)^ro(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((ro(a,2)^ro(a,13)^ro(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}[a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)>>>0);}return H.map(n=>n.toString(16).padStart(8,'0')).join('');
  }
  return {rect,measure,ratio,overlaps,summary,autoDetect,splitChannel,sha256};
});
