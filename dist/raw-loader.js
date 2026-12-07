window.GlossDngLoader=class{
  constructor(){this.active=null;}
  cancel(){this.active?.abort();}
  decode(file,onProgress){
    this.cancel();
    return new Promise((resolve,reject)=>{
      if(typeof Worker!=='function'||typeof WebAssembly!=='object'){reject(new Error('このブラウザーではDNG現像に必要な機能が利用できません。最新のChrome等で開いてください。'));return;}
      let worker,timer,done=false;
      const finish=(error,data)=>{if(done)return;done=true;clearTimeout(timer);worker?.terminate();if(this.active===job)this.active=null;error?reject(error):resolve(data);};
      const job={abort:()=>finish(new DOMException('読み込みを中止しました。','AbortError'))};this.active=job;
      try{
        worker=new Worker(new URL('raw-worker.js',document.baseURI),{type:'module'});
        worker.onmessage=({data})=>{if(data.phase){onProgress?.(data.phase);return;}if(data.error){finish(new Error(data.error));return;}finish(null,data);};
        worker.onerror=e=>{e.preventDefault();finish(new Error('RAW現像モジュールを読み込めませんでした。ページを再読み込みして試してください。'));};
        worker.onmessageerror=()=>finish(new Error('DNGの現像結果を受け取れませんでした。'));
        timer=setTimeout(()=>finish(new Error('DNGの現像が時間内に完了しませんでした。通常解像度のDNGで試してください。')),120000);
        worker.postMessage({file});
      }catch(e){finish(e);}
    });
  }
};
