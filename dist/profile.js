(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./regions.js'):root.GlossRegions,typeof module==='object'&&module.exports?require('./color-lab.js'):root.GlossLab);if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossProfile=api;})(typeof window!=='undefined'?window:globalThis,function(Regions,Lab){
  'use strict';
  function median(v){const a=v.filter(Number.isFinite).sort((a,b)=>a-b),n=a.length;return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null;}
  function smooth(values,window){const radius=Math.floor(window/2);return values.map((v,i)=>{if(v===null)return null;let s=0,n=0;for(let j=Math.max(0,i-radius);j<=Math.min(values.length-1,i+radius);j++)if(Number.isFinite(values[j])){s+=values[j];n++;}return n?s/n:null;});}
  function buildProfile(image,area,exclude=true,window=9,metric='lab'){
    const {width:W,height:H,data:d}=image;const a={x:Math.round(area.x),y:Math.round(area.y),w:Math.round(area.w),h:Math.round(area.h),...(area.shape==='polygon'?{shape:'polygon',points:area.points.map(p=>p.slice())}:{})};
    if(![a.x,a.y,a.w,a.h].every(Number.isFinite)||a.x<0||a.y<0||a.w<1||a.h<12||a.x+a.w>W||a.y+a.h>H)throw new Error('髪の範囲を画像内に、高さ12画素以上で設定してください。');
    if(!Number.isInteger(window)||window<1||window>101||window%2!==1)throw new Error('平滑化幅は1〜101の奇数で指定してください。');
    const src=image.precision?.data||d,stride=image.precision?.channels||4,scale=image.precision?.scale||1;
    const mask=Regions.mask(a,W,H);
    if(!['lab','legacy-y'].includes(metric))throw new Error('未対応のプロファイル方式です。');
    const raw=[],counts=[],lightness=[],aStar=[],bStar=[],chroma=[];for(let y=a.y;y<a.y+a.h;y++){let s=0,n=0,total=0,sl=0,sa=0,sb=0,sc=0;const spans=mask.rows[y-a.y];for(let j=0;j<spans.length;j+=2){total+=spans[j+1]-spans[j];for(let x=spans[j];x<spans[j+1];x++){const p=y*W+x,i=p*stride,R=src[i]*scale,G=src[i+1]*scale,B=src[i+2]*scale,max=Math.max(R,G,B);if(d[p*4+3]<250||(exclude&&(max>=250||max<=5)))continue;s+=.30*R+.59*G+.11*B;const lab=Lab.fromRgb(R,G,B);sl+=lab.L;sa+=lab.a;sb+=lab.b;sc+=lab.C;n++;}}counts.push(n);const ok=n>=Math.max(1,total*.5);raw.push(ok?(metric==='lab'?sl:s)/n:null);lightness.push(ok?sl/n:null);aStar.push(ok?sa/n:null);bStar.push(ok?sb/n:null);chroma.push(ok?sc/n:null);}
    return {area:a,raw,smoothed:smooth(raw,window),validCounts:counts,window,exclude,metric,signal:metric==='lab'?'L*':'Y',range:metric==='lab'?[0,100]:[0,255],weights:metric==='lab'?null:[.30,.59,.11],color:Lab.specification,lab:{L:lightness,a:aStar,b:bStar,C:chroma,smoothedC:smooth(chroma,window)},coordinates:'original-image-pixels'};
  }
  // Locate reflections on strips wide enough to average adjoining strands.
  // Keep multiple peaks per strip so a local glint cannot break a wider arc.
  function locateBand(image,search,exclude,window,metric,widthFraction){
    const count=Math.min(129,search.w);
    if(count<2)return null;
    const step=(search.w-1)/(count-1);
    const radius=Math.floor(step/2);
    const contrast=metric==='lab'?5:12;
    const smoothing=Math.min(101,Math.max(window,2*Math.floor(search.h/120)+1));
    const reach=Math.max(smoothing*2,Math.round(search.h*.12));
    function peaksAt(x,halfWidth){
      const left=Math.max(search.x,x-halfWidth);
      const right=Math.min(search.x+search.w,x+halfWidth+1);
      const strip=Regions.clipRect(search,{x:left,y:search.y,w:right-left,h:search.h},image.width,image.height);
      if(!strip || strip.h<12)return [];
      const values=buildProfile(image,strip,exclude,smoothing,metric).smoothed;
      const peaks=[];
      for(let i=1;i<values.length-1;i++){
        const light=values[i];
        if(!Number.isFinite(light) || light<=values[i-1] || light<values[i+1])continue;
        let end=i;
        while(end+1<values.length && values[end+1]===light)end++;
        let before=light,after=light;
        for(let j=i-1;j>=Math.max(0,i-reach) && Number.isFinite(values[j]);j--)before=Math.min(before,values[j]);
        for(let j=end+1;j<=Math.min(values.length-1,end+reach) && Number.isFinite(values[j]);j++)after=Math.min(after,values[j]);
        const amplitude=light-Math.max(before,after);
        if(amplitude<contrast)continue;
        const half=light-amplitude/2;
        let top=i,bottom=end;
        while(top>0 && values[top-1]>=half)top--;
        while(bottom+1<values.length && values[bottom+1]>=half)bottom++;
        if(bottom-top<2)continue;
        const peak={x,light,amplitude,top:strip.y+top,bottom:strip.y+bottom};
        const last=peaks.at(-1);
        if(last && last.bottom>=peak.top){
          if(last.amplitude<amplitude)peaks[peaks.length-1]=peak;
        }else peaks.push(peak);
        i=end;
      }
      return peaks;
    }
    const overlaps=(a,b)=>a.top<=b.bottom && b.top<=a.bottom;
    // Follow each ridge independently across missing or specular strands.
    const groups=[];
    for(let i=0;i<count;i++){
      const x=search.x+Math.round(i*step);
      for(const probe of peaksAt(x,radius)){
        const group=groups.find(g=>{
          const last=g.at(-1);
          return last.x<x && x-last.x<=Math.ceil(5*step) && overlaps(last,probe);
        });
        if(group)group.push(probe);
        else groups.push([probe]);
      }
    }
    const longest=groups.reduce((n,g)=>Math.max(n,g.length),0);
    const supported=groups.filter(g=>{
      if(g.length<Math.min(3,count))return false;
      // A small, low-prominence patch above a wide ridge is usually texture.
      const prominence=median(g.map(p=>p.amplitude));
      return g.length>=longest*.2 || (g.length>=longest*.1 && prominence>=contrast*2);
    });
    if(!supported.length)return null;

    // Resolve coarse bin edges with single-column profiles, retaining the
    // original edge estimate where texture makes a column inconclusive.
    function edge(probe,direction){
      const matches=x=>peaksAt(x,0).some(p=>overlaps(probe,p));
      const start=probe.x,end=search.x+search.w-1;
      let inside=start;
      if(!matches(inside)){
        inside=Math.max(search.x,Math.min(end,start-direction*Math.ceil(step)));
        if(!matches(inside))return start;
      }
      let outside=direction<0?Math.max(search.x-1,start-Math.ceil(step)-1)
        :Math.min(end+1,start+Math.ceil(step)+1);
      while(Math.abs(outside-inside)>1){
        const x=Math.floor((outside+inside)/2);
        if(matches(x))inside=x;
        else outside=x;
      }
      return inside;
    }

    const top=Math.min(...supported.map(group=>median(group.map(p=>p.top))));
    const choices=[];
    for(const group of supported){
      const tolerance=Math.max(window,median(group.map(p=>p.bottom-p.top))/2);
      if(median(group.map(p=>p.top))>top+tolerance)continue;
      const leftX=edge(group[0],-1),rightX=edge(group.at(-1),1)+1;
      const width=rightX-leftX,centerX=(leftX+rightX)/2;
      const band={leftX,rightX,centerX,width,probeCount:count,
        top:median(group.map(p=>p.top)),bottom:median(group.map(p=>p.bottom))};
      const sampleWidth=Math.max(1,Math.round(width*widthFraction));
      const centers=[centerX,...group.map(p=>p.x+.5)];
      for(const center of centers){
        const x=Math.max(leftX,Math.min(rightX-sampleWidth,Math.floor(center-sampleWidth/2)));
        const inside=group.filter(p=>p.x>=x && p.x<x+sampleWidth);
        if(!inside.length)continue;
        const score=median(inside.map(p=>(p.light+p.amplitude)/2));
        const distance=Math.abs(x+sampleWidth/2-centerX);
        choices.push({band,x,width:sampleWidth,score,distance});
      }
    }
    const best=Math.max(...choices.map(c=>c.score));
    return choices.filter(c=>c.score>=best*.95)
      .sort((a,b)=>a.distance-b.distance || b.score-a.score || b.band.width-a.band.width)[0]??null;
  }
  function buildCentralProfile(image,area,exclude=true,window=9,metric='lab',widthFraction=.25){
    if(!Number.isFinite(widthFraction)||widthFraction<=0||widthFraction>1)throw new Error('測定幅は1〜100%で指定してください。');
    const search=Regions.normalize(area,image.width,image.height);
    if(!search||search.h<12)throw new Error('髪の範囲を画像内に、高さ12画素以上で設定してください。');
    const selection=locateBand(image,search,exclude,window,metric,widthFraction);
    if(!selection)throw new Error('光の輪の横幅を検出できません。髪の範囲を絞るか、ハイライトを手動で囲んでください。');
    const {band,x,width}=selection;
    const strip=Regions.clipRect(search,{x,y:search.y,w:width,h:search.h},image.width,image.height);
    if(!strip)throw new Error('測定範囲が髪の範囲に入りません。髪の範囲を囲み直してください。');
    const p=buildProfile(image,strip,exclude,window,metric);
    p.searchArea=search;
    p.sampling={method:'upper-ring-width-v4',widthBasis:'detected-ring',widthFraction,
      x,width,centerX:band.centerX,windowCenterX:x+width/2,band,
      rule:'nearest ring center within 95% of best upper-band window score'};
    return p;
  }
  function regress(points){const n=points.length;if(n<3)return null;const mx=points.reduce((s,p)=>s+p[0],0)/n,my=points.reduce((s,p)=>s+p[1],0)/n;let xx=0,xy=0,yy=0;for(const [x,y]of points){xx+=(x-mx)**2;xy+=(x-mx)*(y-my);yy+=(y-my)**2;}if(!xx)return null;const slope=xy/xx,intercept=my-slope*mx,r2=yy?Math.max(0,Math.min(1,xy*xy/(xx*yy))):0;return {slope,intercept,r2,n};}
  function selectBrightBand(profile,baseline,baselineFrom,baselineTo){
    const a=profile.area,s=profile.smoothed,searchTo=baselineFrom-a.y;
    let peak=-1;for(let i=0;i<searchTo;i++)if(Number.isFinite(s[i])&&(peak<0||s[i]>s[peak]))peak=i;
    if(peak<0||s[peak]-baseline<(profile.metric==='lab'?5:12))throw new Error('ピークと暗部の差が小さすぎます。髪の範囲や基準線の範囲を見直してください。');
    const isLab=profile.metric==='lab',c=profile.lab?.smoothedC;
    const baselineC=isLab?median(profile.lab.C.slice(baselineFrom-a.y,baselineTo-a.y+1)):null;
    // Distinct bright bands, not each small local maximum: merge shoulders
    // unless a meaningful valley and separation exist between the maxima.
    const minContrast=isLab?5:12;
    // A bright background touching the upper crop edge has no rising side.
    // It should not set the relative threshold for real bands below it.
    let minimum=Infinity, strongest=0;
    for(let i=0;i<searchTo;i++){
      if(!Number.isFinite(s[i]))continue;
      minimum=Math.min(minimum,s[i]);
      if(s[i]-minimum>=minContrast)strongest=Math.max(strongest,s[i]-baseline);
    }
    const floor=baseline+Math.max(minContrast,strongest*.25),candidates=[];
    let seenLow=Infinity;
    for(let i=1;i<searchTo-1;i++){
      if(Number.isFinite(s[i-1]))seenLow=Math.min(seenLow,s[i-1]);
      if(!Number.isFinite(s[i]) || s[i]<floor || s[i]-seenLow<minContrast ||
         s[i]<s[i-1] || s[i]<s[i+1])continue;
      let l=i,r=i;const half=baseline+(s[i]-baseline)*.5;
      while(l>0&&i-l<2&&Number.isFinite(s[l-1])&&s[l-1]>=half)l--;
      while(r+1<searchTo&&r-l<2&&Number.isFinite(s[r+1])&&s[r+1]>=half)r++;
      if(r-l+1<3)continue;
      const score=s[i]-baseline+(isLab?.5*(baselineC-c[i]):0),last=candidates.at(-1);
      if(last){let valley=Infinity,continuous=true;for(let j=last.y;j<=i;j++){if(!Number.isFinite(s[j])){continuous=false;break;}valley=Math.min(valley,s[j]);}
        const drop=Math.min(s[last.y],s[i])-valley,required=Math.max(minContrast*.4,.2*Math.min(s[last.y]-baseline,s[i]-baseline));
        if(continuous && (i-last.y<Math.max(3,profile.window||1)||drop<required)){if(score>last.score)candidates[candidates.length-1]={y:i,score};continue;}
      }
      candidates.push({y:i,score});
    }
    const band=profile.sampling?.band;
    if(band){
      const matches=candidates.filter(p=>a.y+p.y>=band.top && a.y+p.y<=band.bottom);
      if(!matches.length)throw new Error('光の輪の中に明部を特定できません。ハイライトを手動で囲んでください。');
      peak=matches.reduce((best,p)=>p.score>best.score?p:best).y;
    }else if(candidates.length)peak=candidates[0].y;
    const peakSelection={method:'uppermost-distinct-bright-band-v2',bandCount:candidates.length||1,bandYs:candidates.length?candidates.map(p=>a.y+p.y):[a.y+peak],selectedY:a.y+peak,relativeAmplitudeThreshold:.25,minContrast,minHalfHeightRows:3,minSeparationRows:Math.max(3,profile.window||1),valleyDropRule:'max(0.4*minContrast, 0.2*smaller-peak-amplitude)',withinBandRule:isLab?'L*-baselineL* + 0.5*(baselineC*-C*)':'highest Y'};
    return {peak,peakSelection,isLab,c,baselineC};
  }
  function buildHighlightProfile(image,area,highlight,exclude=true,window=9,metric='lab'){
    if(!highlight)throw new Error('先にハイライトを囲んでください。');
    const {width,height}=image;
    const h=Regions.normalize(highlight,width,height);
    const search=area || {x:0,y:0,w:width,h:height};
    if(h.x<search.x || h.x+h.w>search.x+search.w || h.y<search.y || h.y+h.h>search.y+search.h){
      throw new Error('ハイライト全体を髪の範囲に含めてください。');
    }
    if(search.shape==='polygon'){
      const hair=Regions.mask(search,width,height),mask=Regions.mask(h,width,height);
      for(let y=h.y;y<h.y+h.h;y++){
        const row=mask.rows[y-h.y];
        for(let i=0;i<row.length;i+=2){
          for(let x=row[i];x<row[i+1];x++)if(!hair.has(x,y))throw new Error('ハイライトが髪の範囲からはみ出しています。');
        }
      }
    }
    const strip=Regions.clipRect(search,{x:h.x,y:search.y,w:h.w,h:search.h},width,height);
    if(!strip || strip.h<12)throw new Error('髪の範囲を下に広げてください。');
    const profile=buildProfile(image,strip,exclude,window,metric);
    profile.searchArea=search;
    profile.manualHighlight=h;
    return profile;
  }

  function selectedPeak(profile,baseline,baselineFrom,baselineTo){
    const {area,manualHighlight:h,smoothed:s,lab}=profile;
    if(!h)return selectBrightBand(profile,baseline,baselineFrom,baselineTo);
    const isLab=profile.metric==='lab';
    let peak=-1;
    for(let i=h.y-area.y;i<h.y+h.h-area.y;i++){
      if(Number.isFinite(s[i]) && (peak<0 || s[i]>s[peak]))peak=i;
    }
    if(peak<0 || s[peak]-baseline<(isLab?5:12))throw new Error('指定した明部と暗部の差が小さすぎます。明るい帯を囲み直してください。');
    const baselineC=isLab?median(lab.C.slice(baselineFrom-area.y,baselineTo-area.y+1)):null;
    return {peak,isLab,c:lab?.smoothedC,baselineC,
      peakSelection:{method:'manual-highlight-v1',bandCount:1,bandYs:[area.y+peak],selectedY:area.y+peak}};
  }

  // Stop at the first sustained return to brightness. Never fit across
  // the next reflection or count it as part of the 40 dark rows.
  function nextRise(profile,peak,baseline){
    const s=profile.smoothed;
    const contrast=profile.metric==='lab'?5:12;
    let low=s[peak],start=-1;
    for(let i=peak+1;i<s.length;i++){
      if(!Number.isFinite(s[i])){start=-1;continue;}
      low=Math.min(low,s[i]);
      const rise=Math.max(contrast,.2*(s[peak]-baseline));
      if(s[peak]-low>=contrast && s[i]-low>=rise){
        if(start<0)start=i;
        if(i-start>=2){
          while(start>peak+1 && s[start-1]>low+contrast*.4)start--;
          return start;
        }
      }else start=-1;
    }
    return s.length;
  }

  function estimate(profile,options={}){
    const a=profile.area,s=profile.smoothed,height=Number(options.height??40),end=a.y+a.h;
    if(!Number.isInteger(height)||height<1)throw new Error('D1の高さは1以上の整数で指定してください。');
    const baselineFrom=Number(options.baselineFrom??a.y+Math.floor(a.h*.8)),baselineTo=Number(options.baselineTo??end-1);
    if(!Number.isInteger(baselineFrom)||!Number.isInteger(baselineTo)||baselineFrom<a.y||baselineTo>=end||baselineTo-baselineFrom<2)throw new Error('基準線の範囲は髪の範囲内で3行以上にしてください。');
    const bRows=profile.raw.slice(baselineFrom-a.y,baselineTo-a.y+1),baseline=median(bRows);if(baseline===null||bRows.filter(Number.isFinite).length<3)throw new Error('暗部の基準線を求める有効画素が足りません。');
    const searchTo=baselineFrom-a.y;if(searchTo<5)throw new Error('基準線の範囲より上に、ハイライトのピークを含めてください。');
    const {peak,peakSelection,isLab,c,baselineC}=selectedPeak(profile,baseline,baselineFrom,baselineTo);
    const rise=nextRise(profile,peak,baseline);
    const fitLimit=Math.min(rise,profile.manualHighlight?s.length:searchTo);
    const amplitude=s[peak]-baseline,auto=options.autoFit!==false;let fitFrom=Number(options.fitFrom),fitTo=Number(options.fitTo);
    // H is a candidate plateau >=90% of the peak-to-baseline amplitude. This
    // explicit operational rule supplements the paper's manually chosen H.
    const threshold=baseline+amplitude*.9,chromaLimit=isLab?c[peak]+Math.max(1,.25*Math.max(0,baselineC-c[peak])):null;
    const inH=i=>Number.isFinite(s[i])&&s[i]>=threshold&&(!isLab||(Number.isFinite(c[i])&&c[i]<=chromaLimit));let hs=peak,he=peak;while(hs>0&&inH(hs-1))hs--;while(he+1<s.length&&inH(he+1))he++;
    if(profile.manualHighlight){
      hs=profile.manualHighlight.y-a.y;
      he=hs+profile.manualHighlight.h-1;
    }
    const highlight=profile.manualHighlight||Regions.clipRect(a,{x:a.x,y:a.y+hs,w:a.w,h:he-hs+1},a.x+a.w,end);
    if(highlight)options.onHighlight?.(highlight,profile.sampling);
    if(auto){let from=-1,to=-1;for(let i=peak+1;i<fitLimit;i++){if(!Number.isFinite(s[i]))continue;if(from<0&&s[i]<=baseline+amplitude*.75)from=i;if(from>=0&&s[i]<=baseline+amplitude*.25){to=i;break;}}if(from<0||to<from+2)throw new Error('ピーク下降部の75〜25%区間を取得できません。基準線の範囲を下側に広げるか、近似区間を手動指定してください。');fitFrom=a.y+from;fitTo=a.y+to;}
    if(!Number.isInteger(fitFrom)||!Number.isInteger(fitTo)||fitFrom<=a.y+peak||fitTo>=end||fitTo-fitFrom<2)throw new Error('下降部の近似区間はピークより下で3行以上にしてください。');
    const points=[];for(let y=fitFrom;y<=fitTo;y++)if(Number.isFinite(s[y-a.y]))points.push([y,s[y-a.y]]);const fit=regress(points);
    if(!fit||fit.slope>=-.001)throw new Error('下降する近似線を求められません。ピークの下り坂を指定してください。');
    const intersection=(baseline-fit.intercept)/fit.slope;if(!Number.isFinite(intersection)||intersection<=a.y+peak||intersection>=end)throw new Error('近似線と基準線の交点が髪の範囲外です。近似区間や基準線を見直してください。');
    const adjusted=options.boundary!==null&&options.boundary!==undefined,boundary=adjusted?Number(options.boundary):Math.ceil(intersection-1e-7);
    if(!Number.isInteger(boundary)||boundary<=a.y+peak||boundary+height>end)throw new Error(`D1の${height}行分を髪の範囲内に確保できません。髪の範囲を下に広げるか、境界・高さを調整してください。`);
    if(profile.manualHighlight && boundary<profile.manualHighlight.y+profile.manualHighlight.h)
      throw new Error('暗部と重なります。明部の下端を上げてください。');
    if(!adjusted && boundary+height>a.y+rise)
      throw new Error('次の明るい帯までに暗部を'+height+'行確保できません。D1の高さを調整するか暗部を手動で囲んでください。');
    const warnings=[];if(fit.r2<.8)warnings.push('下降部の直線への当てはまりが弱いため、近似区間を確認してください。');if(he+a.y>=boundary)warnings.push('H候補とD1が重なります。Hを手動選択してください。');const bv=bRows.filter(Number.isFinite);let bMin=Infinity,bMax=-Infinity;for(const v of bv){bMin=Math.min(bMin,v);bMax=Math.max(bMax,v);}if(bMax-bMin>amplitude*.2)warnings.push('基準線の区間に明るさの変動があります。暗部が平坦か確認してください。');
    const dark=Regions.clipRect(a,{x:a.x,y:boundary,w:a.w,h:height},a.x+a.w,end);
    if(!highlight||!dark||dark.y!==boundary||dark.h!==height||Regions.mask(dark,a.x+a.w,end).rows.some(row=>!row.length))throw new Error('D1の全行が髪の範囲に含まれるよう、範囲・境界を調整してください。');
    const colorEvidence=isLab?{baselineC,peakC:c[peak],highlightC:median(profile.lab.C.slice(hs,he+1)),darkC:median(profile.lab.C.slice(boundary-a.y,boundary-a.y+height)),chromaLimit,peakScoreRule:'uppermost distinct bright band; within band: L*-baselineL* + 0.5*(baselineC*-C*)',highlightRule:'contiguous L* >=90% amplitude and C* <= peakC* + max(1,0.25*(baselineC*-peakC*))'}:null;
    if(isLab && profile.manualHighlight){
      colorEvidence.highlightRule='user-selected ROI';
      colorEvidence.peakScoreRule='maximum smoothed L* within selected rows';
      colorEvidence.chromaLimit=null;
    }
    if(isLab&&colorEvidence.darkC-colorEvidence.highlightC<1)warnings.push('Hの彩度がD1より十分低くありません。無彩色の髪・照明の色・地肌混入などを確認し、必要なら手動選択してください。');
    return {peakSelection,colorEvidence,profile,baseline:{value:baseline,from:baselineFrom,to:baselineTo,estimator:'median-of-row-means'},peak:{y:a.y+peak,value:s[peak]},fit:{...fit,from:fitFrom,to:fitTo,auto,rule:'descending-75-to-25-percent-of-peak-above-baseline'},intersection,boundary,manualBoundary:adjusted,height,highlight,dark,warnings,method:profile.manualHighlight?profile.metric+'-manual-h-d1-v1':
      profile.sampling?(isLab?'lab-d65-reflection-profile-v8':'legacy-y-reflection-profile-v7'):(isLab?'lab-d65-profile-intersection-v4':'vertical-profile-linear-intersection-v3')};
  }
  function toCsv(r){const p=r.profile;const rows=[['y_px','signal','mean_signal','smoothed_signal','mean_L_star','mean_a_star','mean_b_star','mean_C_star','smoothed_C_star','valid_pixels','fit_signal','baseline_signal','D1_boundary_y','D1_height','manual_boundary','method','bright_band_count','selected_peak_y','sample_x','sample_width','central_width_fraction','reflection_center_x','window_center_x','width_basis','ring_width_px','white_point']];
    for(let i=0;i<p.raw.length;i++){const y=p.area.y+i;rows.push([y,p.signal,p.raw[i]??'',p.smoothed[i]??'',p.lab?.L[i]??'',p.lab?.a[i]??'',p.lab?.b[i]??'',p.lab?.C[i]??'',p.lab?.smoothedC[i]??'',p.validCounts[i],r.fit.slope*y+r.fit.intercept,r.baseline.value,r.boundary,r.height,r.manualBoundary,r.method,r.peakSelection?.bandCount,r.peak.y,p.area.x,p.area.w,p.sampling?.widthFraction??1,p.sampling?.band?.centerX??'',p.sampling?.windowCenterX??'',p.sampling?.widthBasis??'',p.sampling?.band?.width??'',p.color?.whitePoint||'']);}return rows.map(row=>row.join(',')).join('\r\n');}
  return {buildHighlightProfile,buildCentralProfile,buildProfile,estimate,regress,toCsv};
});
