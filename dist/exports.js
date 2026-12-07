(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GlossExports=api;})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  // A prepared file remains available for genuine user-initiated downloads.
  // Only replacing it, changing source images, or unloading releases its URL.
  function store(urls=URL){let serial=0,file=null,state='idle',error='';
    function release(){if(file)urls.revokeObjectURL(file.url);file=null;}
    function begin(){serial++;release();state='working';error='';return serial;}
    function commit(ticket,blob,name,meta={}){if(ticket!==serial)return null;if(!blob||!blob.size)throw new Error('空のファイルが生成されました。もう一度作成してください。');release();file={blob,name,url:urls.createObjectURL(blob),...meta};state='ready';return file;}
    function fail(ticket,message){if(ticket!==serial)return;release();state='error';error=message;}
    function clear(){serial++;release();state='idle';error='';}
    return {begin,commit,fail,clear,current:ticket=>ticket===serial,get file(){return file;},get state(){return state;},get error(){return error;}};
  }
  function encodePng(canvas,{timeoutMs=45000,timers=globalThis}={}){return new Promise((resolve,reject)=>{let done=false;const finish=(fn,value)=>{if(done)return;done=true;timers.clearTimeout(timer);fn(value);};const timer=timers.setTimeout(()=>finish(reject,new Error('画像の生成が時間内に終わりませんでした。「標準サイズ」で作り直してください。')),timeoutMs);try{canvas.toBlob(blob=>{if(blob?.size)finish(resolve,blob);else finish(reject,new Error('PNGを生成できませんでした。「標準サイズ」で作り直してください。'));},'image/png');}catch(e){finish(reject,new Error('画像を書き出せませんでした。'+(e.message||'「標準サイズ」で作り直してください。')));}});}
  function bytes(n){return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';}
  return {store,encodePng,bytes};
});
