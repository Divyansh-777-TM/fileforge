// Executed in an isolated browser worker. Process only one image at a time.
function forgeWorker(){
  'use strict';
  const fail=m=>{throw new Error(m)};
  const invalid=()=>fail('Corrupt or unsupported image');
  const animation=()=>fail('Animated images are not supported');
  function check(w,h){
    if(!w||!h)invalid();
    if(w>16384||h>16384||w*h>32000000)fail('Image exceeds 32 MP or 16,384 px per side');
  }
  // Inspect encoded dimensions before allocating a decoded pixel buffer.
  async function inspect(file){
    const b=new Uint8Array(await file.slice(0,1048576).arrayBuffer());
    const view=new DataView(b.buffer);
    const tag=p=>String.fromCharCode(...b.subarray(p,p+4));
    if(b.length<16)invalid();
    if(view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&tag(12)==='IHDR'){
      if(b.length<33||view.getUint32(8)!==13)invalid();
      check(view.getUint32(16),view.getUint32(20));
      for(let p=8;p+8<=b.length;p+=8+4+view.getUint32(p)){
        if(tag(p+4)==='acTL')animation();
        if(tag(p+4)==='IDAT')return 'png';
      }
      invalid();
    }
    if(tag(0)==='RIFF'&&tag(8)==='WEBP'){
      let seen=false;
      for(let p=12;p+13<=b.length;){
        const t=tag(p),n=view.getUint32(p+4,true),a=p+8;
        if(t==='ANIM'||t==='ANMF')animation();
        if(t==='VP8X'&&a+10<=b.length){
          if(b[a]&2)animation();
          check(1+b[a+4]+256*b[a+5]+65536*b[a+6],1+b[a+7]+256*b[a+8]+65536*b[a+9]);
        }
        if(t==='VP8 '&&a+10<=b.length){
          check(view.getUint16(a+6,true)&16383,view.getUint16(a+8,true)&16383);seen=true;
        }
        if(t==='VP8L'&&a+5<=b.length){
          let x=view.getUint32(a+1,true);check((x&16383)+1,((x>>>14)&16383)+1);seen=true;
        }
        p+=8+n+(n%2);
      }
      if(seen)return 'webp';
      invalid();
    }
    if(view.getUint16(0)===0xffd8){
      for(let p=2;p+8<b.length;){
        if(b[p]!==255)invalid();
        while(b[p]===255)p++;
        const id=b[p++];
        if(p+7>b.length)invalid();
        const len=view.getUint16(p);
        if(len<2||id===0xda||id===0xd9)invalid();
        if([192,193,194].includes(id)){
          check(view.getUint16(p+5),view.getUint16(p+3));return 'jpeg';
        }
        p+=len;
      }
      invalid();
    }
    fail('Use a still JPG, PNG or WebP');
  }
  async function image({file,settings}){
    const src=await inspect(file);
    const bmp=await createImageBitmap(file.slice(0,file.size,'image/'+src),{imageOrientation:'from-image'});
    const width=bmp.width,height=bmp.height;
    let canvas;
    try{
      check(width,height);
      const s=settings||{format:'png',resize:true,width:140,height:140,quality:90};
      const factor=s.resize?Math.min(1,s.width/width,s.height/height):1;
      const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
      const format=s.format==='keep'?src:s.format;
      canvas=new OffscreenCanvas(w,h);
      const ctx=canvas.getContext('2d');
      if(!ctx)fail('Canvas unavailable');
      if(format==='jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h)}
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(bmp,0,0,w,h);
      bmp.close();
      const type='image/'+format;
      const blob=await canvas.convertToBlob({type,quality:s.quality/100});
      if(blob.type!==type||!blob.size)fail('Encoder unavailable. Try a different format.');
      return {blob,width,height,src,w,h,format};
    } finally {bmp.close();if(canvas)canvas.width=1}
  }
  // ZIP32, stored entries. The image data is already compressed.
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let n=0;n<8;n++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
    return i>>>0;
  });
  async function zip(files){
    const chunks=[],dir=[],encoder=new TextEncoder();
    let offset=0,dirSize=0,index=0;
    const d=new Date(),time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
    const date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
    for(const {name,blob} of files){
      if(!name||/[\\/:]/.test(name)||!blob||blob.size>300000000)fail('Invalid archive entry');
      const filename=encoder.encode(name);
      let crc=0xffffffff;
      for(let i=0;i<blob.size;i+=1048576){
        const bytes=new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer());
        for(let j=0;j<bytes.length;j++)crc=(crc>>>8)^table[(crc^bytes[j])&255];
      }
      const header=new DataView(new ArrayBuffer(30));
      header.setUint32(0,0x04034b50,true);
      header.setUint16(4,20,true);header.setUint16(6,0x800,true);
      header.setUint16(10,time,true);header.setUint16(12,date,true);
      header.setUint32(14,crc^0xffffffff,true);
      header.setUint32(18,blob.size,true);header.setUint32(22,blob.size,true);
      header.setUint16(26,filename.length,true);
      const c=new DataView(new ArrayBuffer(46));
      c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);
      new Uint8Array(c.buffer,6,26).set(new Uint8Array(header.buffer,4,26));
      c.setUint32(42,offset,true);
      chunks.push(header,filename,blob);dir.push(c,filename);
      offset+=30+filename.length+blob.size;dirSize+=46+filename.length;
      self.postMessage({progress:++index});
    }
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);end.setUint16(8,index,true);end.setUint16(10,index,true);
    end.setUint32(12,dirSize,true);end.setUint32(16,offset,true);
    return {blob:new Blob([...chunks,...dir,end],{type:'application/zip'})};
  }
  self.onmessage=async({data})=>{
    try{self.postMessage(data.files?await zip(data.files):await image(data))}
    catch(e){self.postMessage({error:e.constructor===Error?e.message:'Unable to read or encode this image'})}
  };
}
