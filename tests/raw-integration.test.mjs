import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {FlashRaw,init} from '../dist/vendor/flashraw/browser.js';
import C from '../dist/raw-core.js';
const root=fileURLToPath(new URL('..',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'gloss-dng-'));
const hash=data=>createHash('sha256').update(new Uint8Array(data.buffer,data.byteOffset,data.byteLength)).digest('hex');
try{
  const fixture=spawnSync('python',[path.join(root,'tests/make-dng-fixture.py'),dir],{encoding:'utf8'});assert.equal(fixture.status,0,fixture.stderr);
  await init({threads:false,wasm:await readFile(path.join(root,'dist/vendor/flashraw/flashraw_simd.wasm'))});
  let first;
  for(const name of ['dng-test-fixture.dng','dng-test-rotated.dng','dng-test-deflate.dng']){
    const raw=await FlashRaw.open(await readFile(path.join(dir,name)));try{
      assert.equal(raw.metadata.format,'DNG');const frame=await raw.decode(C.OPTIONS);assert.equal(frame.source,'sensor');assert.ok(!frame.incomplete);assert.equal(frame.channels,3);assert.ok(frame.data instanceof Uint16Array);C.preview16(frame.data,frame.width,frame.height);
      if(name==='dng-test-fixture.dng'){assert.equal(frame.width,640);assert.equal(frame.height,480);first=frame;}
      if(name==='dng-test-deflate.dng')assert.equal(hash(frame.data),hash(first.data));
      if(name==='dng-test-rotated.dng'){assert.equal(frame.width,480);assert.equal(frame.height,640);for(const [x,y]of [[0,0],[319,239],[639,479],[100,180]]){const a=(y*640+x)*3,b=(x*480+(479-y))*3;assert.deepEqual([...frame.data.slice(b,b+3)],[...first.data.slice(a,a+3)]);}}
    }finally{raw.close();}
  }
  const broken=(await readFile(path.join(dir,'dng-test-fixture.dng'))).subarray(0,1000);let failed=false,raw;
  try{raw=await FlashRaw.open(broken);await raw.decode(C.OPTIONS);}catch{failed=true;}finally{raw?.close();}assert.ok(failed,'Truncated sensor data must be rejected rather than silently recovered.');
  console.log('Vendored WASM decoded uncompressed and deflate CFA DNGs, preserved 16-bit RGB, applied EXIF orientation, and rejected a truncated RAW.');
}finally{await rm(dir,{recursive:true,force:true});}
