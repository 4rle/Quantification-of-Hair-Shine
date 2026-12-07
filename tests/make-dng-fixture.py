"""Produce deterministic CFA DNG fixtures for decoder integration tests, not real measurements."""
import math, struct, sys, zlib
from pathlib import Path

def make_dng(path, orientation=1, compressed=False):
    w,h=640,480
    pixels=bytearray()
    for y in range(h):
        band=1700*math.exp(-((y-165)/36)**2)
        for x in range(w):
            value=round(350+band+20*math.sin(x*.8)+8*math.sin(y*.2))
            pixels+=struct.pack('<H',value)
    payload=zlib.compress(pixels) if compressed else pixels
    tags={}
    def put(tag,kind,values):
        if kind==2:
            b=values.encode()+b'\0'; tags[tag]=(kind,len(b),b);return
        if not isinstance(values,(tuple,list)): values=[values]
        if kind in (5,10):
            fmt='<'+('I' if kind==5 else 'i')*2*len(values)
            args=[v for pair in values for v in pair];b=struct.pack(fmt,*args)
        else:b=struct.pack('<'+{1:'B',3:'H',4:'I'}[kind]*len(values),*values)
        tags[tag]=(kind,len(values),b)
    for t,k,v in [(254,4,0),(256,4,w),(257,4,h),(258,3,16),(259,3,8 if compressed else 1),(262,3,32803),(271,2,'Synthetic'),(272,2,'DNG Test Fixture'),(273,4,0),(274,3,orientation),(277,3,1),(278,4,h),(279,4,len(payload)),(284,3,1),(33421,3,[2,2]),(33422,1,[0,1,1,2]),(50706,1,[1,4,0,0]),(50707,1,[1,1,0,0]),(50708,2,'Synthetic DNG Fixture'),(50710,1,[0,1,2]),(50711,3,1),(50713,3,[1,1]),(50714,5,[(0,1)]),(50717,4,4095),(50719,3,[0,0]),(50720,4,[w,h]),(50721,10,[(1,1),(0,1),(0,1),(0,1),(1,1),(0,1),(0,1),(0,1),(1,1)]),(50728,5,[(1,1),(1,1),(1,1)]),(50778,3,21),(50829,4,[0,0,h,w])]:put(t,k,v)
    def build():
        extra=bytearray();entries=[];base=8+2+12*len(tags)+4
        for tag,(kind,count,b) in sorted(tags.items()):
            if len(b)<=4:val=b.ljust(4,b'\0')
            else:
                if len(extra)%2:extra+=b'\0'
                val=struct.pack('<I',base+len(extra));extra+=b
            entries.append(struct.pack('<HHI',tag,kind,count)+val)
        return b'II'+struct.pack('<HIH',42,8,len(tags))+b''.join(entries)+struct.pack('<I',0)+extra
    head=build();put(273,4,len(head));head=build();Path(path).write_bytes(head+payload)

if __name__=='__main__':
    out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
    make_dng(out/'dng-test-fixture.dng')
    make_dng(out/'dng-test-rotated.dng',6)
    make_dng(out/'dng-test-deflate.dng',1,True)
