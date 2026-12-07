import {FlashRaw,init} from './vendor/flashraw/browser.js';
import './raw-core.js';
const C=globalThis.GlossRawCore;
self.onmessage=async({data:{file}})=>{
  let raw;
  try{
    self.postMessage({phase:'RAW現像モジュールを準備中…'});
    // A dedicated, single-threaded worker also works inside non-isolated Site frames.
    await init({threads:false,gpu:false,jpegxl:'auto'});
    raw=await FlashRaw.open(file,{limits:{maxSamples:C.MAX_PIXELS*3,maxDimension:30000}});
    const meta=raw.metadata;
    if(meta.format!=='DNG')throw new Error('DNGとして認識できませんでした。ファイル形式を確認してください。');
    C.validateDimensions(meta.width,meta.height);
    self.postMessage({phase:'DNGのRAW本体を16bit RGBに現像中…'});
    const frame=await raw.decode({...C.OPTIONS,limits:{maxSamples:C.MAX_PIXELS*3,maxDimension:30000}});
    if(frame.source!=='sensor'||frame.incomplete||frame.warnings?.length)throw new Error('不完全なRAW画像を検出したため、解析には使用できません。');
    C.validateDimensions(frame.width,frame.height);
    const preview=C.preview16(frame.data,frame.width,frame.height),development=C.metadata(meta,frame.width,frame.height,frame);
    self.postMessage({width:frame.width,height:frame.height,preview,precision:frame.data,development},[preview.buffer,frame.data.buffer]);
  }catch(e){let message=String(e?.message||'DNGの現像に失敗しました。');if(e?.kind==='unsupported-compression')message='このDNGの圧縮方式には対応できませんでした。DNGの種類を確認してください。';self.postMessage({error:message});}
  finally{raw?.close();}
};
