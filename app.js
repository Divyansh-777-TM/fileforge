const $=id=>document.getElementById(id);
const defaults={format:'webp',quality:82,resize:false,width:1920,height:1080,rename:false,prefix:'image'};
let format='webp',items=[],busy=false,cancelled=false,worker,stopTask,zipBlob,noticeTimer,previewUrl;
const formats=[...document.querySelectorAll('[data-format]')];
const sizePresets=[...document.querySelectorAll('[data-size]')];
const el=(tag,text,cls)=>{const v=document.createElement(tag);if(text!==undefined)v.textContent=text;if(cls)v.className=cls;return v};
function symbol(id){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
  svg.setAttribute('class','i');svg.setAttribute('aria-hidden','true');use.setAttribute('href','#i-'+id);svg.append(use);return svg;
}
function action(title,id,fn){
  const b=el('button',undefined,'icon');b.title=title;b.setAttribute('aria-label',title);
  b.append(symbol(id));b.onclick=fn;return b;
}
function alertUser(text=''){$('alert').textContent=text;$('alert').hidden=!text}
function toast(text){
  clearTimeout(noticeTimer);$('toast').textContent=text;$('toast').hidden=false;
  noticeTimer=setTimeout(()=>$('toast').hidden=true,3000);
}
function storageGet(key){try{return localStorage.getItem('forge:'+key)}catch{return null}}
function storagePut(key,value){try{localStorage.setItem('forge:'+key,value);return true}catch{return false}}
function theme(dark){
  document.documentElement.classList.toggle('dark',dark);
  $('theme').replaceChildren(symbol(dark?'sun':'moon'));
}
theme(storageGet('dark')==='1');
$('theme').onclick=()=>{const on=!document.documentElement.classList.contains('dark');theme(on);storagePut('dark',on?'1':'0')};
const size=n=>n<1000?n+' B':n<1000000?(n/1000).toFixed(1)+' KB':(n/1000000).toFixed(2)+' MB';
const total=(list,key)=>list.reduce((n,row)=>n+(row[key]?.size||0),0);
const ext=t=>t==='jpeg'?'jpg':t;
function safe(value){
  let base=Array.from(value.normalize('NFC').replace(/[^\p{L}\p{N}\p{M} _.-]/gu,'_')).slice(0,60).join('').replace(/^[. ]+|[. ]+$/g,'');
  if(/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(base))base='_'+base;
  return base||'image';
}
function names(settings){
  const seen=new Set();let number=0;
  for(const row of items){
    if(row.invalid)continue;
    const base=settings.rename?safe(settings.prefix)+'-'+String(++number).padStart(3,'0'):safe(row.file.name.replace(/\.[^.]+$/,''));
    const suffix='.'+ext(settings.format==='keep'?row.src:settings.format);
    let n=1,name=base+suffix;
    while(seen.has(name.toLowerCase()))name=base+'-'+(++n)+suffix;
    row.name=name;seen.add(name.toLowerCase());
  }
}
function options(){
  return {format,quality:+$('quality').value,resize:$('resize').checked,width:+$('width').value,height:+$('height').value,rename:$('rename').checked,prefix:$('prefix').value.trim()};
}
function validate(s){
  if(s.resize&&![s.width,s.height].every(n=>Number.isInteger(n)&&n>=1&&n<=12000))return 'Enter whole pixel limits from 1 to 12,000.';
  if(s.rename&&!s.prefix)return 'Enter a file prefix.';
  return '';
}
function showOptions(){
  const s=options();
  for(const b of formats)b.setAttribute('aria-pressed',String(b.dataset.format===format));
  const curSize=s.width+'x'+s.height;
  for(const b of sizePresets)b.setAttribute('aria-pressed',String(b.dataset.size===curSize));
  $('percentage').textContent=s.quality+'%';$('quality').style.setProperty('--fill',(s.quality-1)/99*100+'%');
  $('qualityBlock').hidden=format==='png';$('dimensions').hidden=!s.resize;$('naming').hidden=!s.rename;
  $('example').textContent=safe(s.prefix)+'-001.'+ext(format==='keep'?'jpg':format)+', …';
  $('context').textContent=validate(s)||({jpeg:'Transparent areas become white.',png:'Lossless encoding. Files may get larger.',keep:'Re-encodes in the source format. Quality applies to JPG and WebP.'}[format]||'');
}
function invalidate(){
  zipBlob=null;
  for(const r of items){r.out=null;r.error='';r.pending=false}
  showOptions();render();
}
function setOptions(s){
  format=s.format;
  for(const id of ['width','height','quality','prefix'])$(id).value=s[id];
  for(const id of ['resize','rename'])$(id).checked=s[id];
  invalidate();
}
formats.forEach(b=>b.onclick=()=>{format=b.dataset.format;invalidate()});
sizePresets.forEach(b=>b.onclick=()=>{const [w,h]=b.dataset.size.split('x');$('width').value=w;$('height').value=h;invalidate()});
$('controls').oninput=invalidate;$('reset').onclick=()=>{setOptions(defaults);toast('Output settings reset')};
function download(blob,name){
  const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),45000);
}
function remove(r){
  if(busy)return;
  if(r.url)URL.revokeObjectURL(r.url);
  items=items.filter(v=>v!==r);zipBlob=null;alertUser();render();
}
function itemNode(r){
  const line=el('div',undefined,'item'),thumb=el('button',undefined,'thumb');
  thumb.disabled=!r.url||busy;thumb.setAttribute('aria-label','Preview '+r.file.name);
  if(r.url){const img=el('img');img.src=r.url;img.alt='';thumb.append(img);thumb.onclick=()=>preview(r)}
  else thumb.append(symbol('photos'));
  const detail=el('div',undefined,'detail'),name=el('span',r.out?r.name:r.file.name,'truncate');
  name.title=r.file.name;detail.append(name);
  const error=r.invalid||r.error;
  const info=error||(r.out?r.w+' × '+r.h+'  ·  '+size(r.file.size)+' → '+size(r.out.size):r.url?r.width+' × '+r.height+'  ·  '+size(r.file.size):size(r.file.size));
  detail.append(el('small',info,error?'err':''));
  line.append(thumb,detail,el('span',error?'Skipped':r.pending?'Working…':r.out?'Done':r.url?'Ready':'Waiting',error?'status err':r.out?'status ok':'status'));
  if(r.out&&!busy)line.append(action('Download '+r.name,'download',()=>download(r.out,r.name)));
  if(!busy)line.append(action('Remove '+r.file.name,'x',()=>remove(r)));
  return line;
}
function render(){
  const count=items.length,ready=items.filter(r=>r.url),done=items.filter(r=>r.out);
  $('count').textContent=count;$('queue').hidden=$('summary').hidden=$('listActions').hidden=!count;
  $('empty').hidden=$('samples').hidden=!!count;
  $('queue').replaceChildren(...items.map(itemNode));
  $('controls').disabled=busy;
  for(const id of ['reset','clear','add','samples','choose','workflows','save'])$(id).disabled=busy;
  $('run').disabled=busy||!ready.length||!!validate(options());
  $('run').hidden=busy||!!done.length;$('zip').hidden=busy||!done.length;$('progress').hidden=!busy;
  $('run').replaceChildren(symbol('bolt'),ready.length?'Process '+ready.length+' image'+(ready.length===1?'':'s'):'Process images');
  const summary=$('summary');summary.replaceChildren();
  if(done.length){
    const before=total(done,'file'),after=total(done,'out'),pct=Math.round((1-after/before)*100);
    summary.append(el('b',done.length+' of '+count+' processed'),el('span',size(before)+' → '+size(after)+(pct>0?'  ·  '+pct+'% smaller':pct<0?'  ·  '+(-pct)+'% larger':''),pct>0?'ok':''));
    if(!busy){const again=el('button','Start over','bare violet');again.onclick=invalidate;summary.append(again)}
  }else summary.append(el('b',ready.length+' ready  ·  '+size(total(items,'file'))),el('span',count-ready.length&&!busy?(count-ready.length)+' skipped':'Up to 500 images'));
  $('live').textContent=summary.textContent;
}
function job(data,onprogress){
  return new Promise((resolve,reject)=>{
    if(!worker){
      const src=URL.createObjectURL(new Blob(['('+forgeWorker.toString()+')()'],{type:'text/javascript'}));
      try{worker=new Worker(src)}finally{URL.revokeObjectURL(src)}
    }
    stopTask=()=>{worker.terminate();worker=null;reject(Error('Cancelled'))};
    worker.onerror=e=>{e.preventDefault();worker.terminate();worker=null;reject(Error('Processing stopped. Try a smaller batch in a current browser.'))};
    worker.onmessage=({data})=>{if(data.progress)onprogress(data.progress);else resolve(data)};
    worker.postMessage(data);
  }).finally(()=>stopTask=null);
}
function start(){busy=true;cancelled=false;alertUser();render()}
function progress(title,n,max){
  $('activity').textContent=title+' '+n+' / '+max;$('meter').max=max;$('meter').value=n;
}
function finish(){
  busy=false;items=items.filter(r=>r.url||r.invalid);
  items.forEach(r=>r.pending=false);
  if(cancelled)toast('Cancelled. Completed images kept.');
  render();
}
$('cancel').onclick=()=>{cancelled=true;stopTask?.()};
async function addFiles(list){
  if(busy||!list.length)return;
  start();
  let rejected=0,bytes=total(items,'file');const added=[];
  for(const file of list){
    if(items.length>=500||!file.size||file.size>25000000||bytes+file.size>250000000){rejected++;continue}
    const row={file};added.push(row);items.push(row);bytes+=file.size;
  }
  if(rejected)alertUser(rejected+' skipped. Use nonempty files up to 25 MB each, 500 files and 250 MB total.');
  if(added.length)invalidate();
  try{
    for(const [i,r] of added.entries()){
      progress('Checking',i+1,added.length);
      const res=await job({file:r.file});
      if(res.error)r.invalid=res.error;
      else{r.url=URL.createObjectURL(res.blob);r.width=res.width;r.height=res.height;r.src=res.src}
      $('queue').children[items.indexOf(r)]?.replaceWith(itemNode(r));
    }
  }catch(e){if(!cancelled)alertUser(e.message)}
  finally{finish()}
}
$('run').onclick=async()=>{
  if(busy)return;
  const s=options(),list=items.filter(r=>r.url);
  if(validate(s)||!list.length)return;
  names(s);start();let bytes=0;
  try{
    for(const [i,r] of list.entries()){
      progress('Processing',i+1,list.length);
      const index=items.indexOf(r);r.pending=true;$('queue').children[index].replaceWith(itemNode(r));
      const result=await job({file:r.file,settings:s});r.pending=false;
      if(result.error)r.error=result.error;
      else if(result.blob.size+bytes>300000000)r.error='300 MB output limit. Try a smaller batch.';
      else{r.out=result.blob;r.w=result.w;r.h=result.h;bytes+=r.out.size}
      $('queue').children[index].replaceWith(itemNode(r));
    }
  }catch(e){if(!cancelled)alertUser(e.message)}
  finally{finish()}
};
$('zip').onclick=async()=>{
  if(busy)return;
  if(zipBlob)return download(zipBlob,'FileForge.zip');
  const files=items.filter(r=>r.out).map(r=>({blob:r.out,name:r.name}));
  if(!files.length)return;
  start();const update=n=>progress('Packaging',n,files.length);update(0);
  try{
    const res=await job({files},update);
    if(res.error)throw Error(res.error);
    zipBlob=res.blob;download(zipBlob,'FileForge.zip');
  }catch(e){if(!cancelled)alertUser(e.message)}
  finally{finish()}
};
$('clear').onclick=()=>{for(const r of items)if(r.url)URL.revokeObjectURL(r.url);items=[];zipBlob=null;alertUser();render()};
$('empty').onclick=$('add').onclick=()=>{if(!busy)$('picker').click()};
$('picker').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';addFiles(files)};
window.ondragover=e=>{e.preventDefault();if(!busy&&!$('modal').open)$('files').classList.add('dragging')};
window.ondragleave=e=>{if(!e.relatedTarget)$('files').classList.remove('dragging')};
window.ondrop=e=>{e.preventDefault();$('files').classList.remove('dragging');if(!$('modal').open)addFiles(Array.from(e.dataTransfer.files))};

const modal=$('modal'),body=$('body');
function open(title,cls=''){
  modal.className=cls;$('dialogTitle').textContent=title;body.replaceChildren();modal.showModal();
}
$('close').onclick=()=>modal.close();
modal.onclose=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;body.replaceChildren()};
function preview(r){
  open(r.file.name,'preview');
  const image=el('img'),caption=el('p'),tabs=el('div',undefined,'segments');
  image.alt=r.file.name;
  function display(output){
    if(previewUrl)URL.revokeObjectURL(previewUrl);
    previewUrl=URL.createObjectURL(output?r.out:r.file.slice(0,r.file.size,'image/'+r.src));
    image.src=previewUrl;
    caption.textContent=output?r.name+' · '+r.w+' × '+r.h+' · '+size(r.out.size):r.width+' × '+r.height+' · '+size(r.file.size);
    for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.textContent===(output?'Processed':'Original')));
  }
  if(r.out){
    for(const label of ['Original','Processed']){
      const tab=el('button',label);tab.onclick=()=>display(label==='Processed');tabs.append(tab);
    }
    body.append(tabs);
  }
  display(!!r.out);body.append(image,caption);
}
$('help').onclick=()=>{
  open('How FileForge works');
  for(const text of [
    '1. Choose or drop still JPG, PNG or WebP images. Use up to 500 files, 25 MB per file and 250 MB total. Each image must be at most 32 megapixels and 16,384 pixels per side.',
    '2. Choose an output format. Original keeps the file type but re-encodes the pixels. Camera metadata is not copied. JPG uses white behind transparent areas. PNG is lossless and can be larger.',
    '3. Optionally set a bounding box or a filename prefix. Save your settings as a reusable workflow in this browser.',
    '4. Process the batch, then click a thumbnail to compare. Download individual images or a ZIP of successful results. Output is limited to 300 MB per batch.',
    'Files stay in your browser. Closing or reloading discards the queue. Changing settings or adding more images clears processed results. Your source files are untouched.'
  ])body.append(el('p',text));
};
const builtins=[
  {name:'Web optimised',s:{...defaults,resize:true,width:1600,height:1600}},
  {name:'Email attachments',s:{...defaults,format:'jpeg',quality:74,resize:true,width:1280,height:1280}},
  {name:'PNG thumbnails',s:{...defaults,format:'png',resize:true,width:320,height:320,rename:true,prefix:'thumb'}}
];
let saved=[];
try{
  const parsed=JSON.parse(storageGet('workflows')||'[]');
  if(Array.isArray(parsed))saved=parsed.filter(v=>{
    const s=v?.s;
    return typeof v?.name==='string'&&v.name.length<=40&&s&&['png','webp','keep','jpeg'].includes(s.format)&&
      typeof s.resize==='boolean'&&typeof s.rename==='boolean'&&typeof s.prefix==='string'&&s.prefix.length<=60&&
      [s.width,s.height,s.quality].every(Number.isInteger)&&s.quality>=1&&s.quality<=100&&!validate(s);
  }).slice(0,40);
}catch{}
$('save').onclick=()=>{
  const s=options();if(validate(s))return alertUser(validate(s));
  open('Save workflow');
  const form=el('form'),label=el('label','Workflow name'),field=el('input'),submit=el('button','Save workflow','primary'),message=el('p');
  field.type='text';field.required=true;field.maxLength=40;field.placeholder='e.g. Product photos';
  label.append(field);form.append(label,el('p','Only settings are saved on this browser. Your images are never included.'),message,submit);body.append(form);field.focus();
  form.onsubmit=e=>{
    e.preventDefault();const name=field.value.trim();
    if(!name){message.textContent='Enter a workflow name.';return}
    if([...saved,...builtins].some(v=>v.name.toLowerCase()===name.toLowerCase())){message.textContent='Choose a unique name.';return}
    if(saved.length>=40){message.textContent='Remove a saved workflow first (40 maximum).';return}
    saved.push({name,s});modal.close();
    toast(storagePut('workflows',JSON.stringify(saved))?'Workflow saved':'Storage unavailable. Saved for this session only.');
  };
};
$('workflows').onclick=()=>{
  open('Workflows');
  function list(){
    body.replaceChildren();
    for(const [title,entries] of [['Saved on this device',saved],['Built-in workflows',builtins]]){
      if(!entries.length)continue;
      body.append(el('p',title));
      for(const v of entries){
        const {name,s}=v,wrap=el('div',undefined,'preset'),b=el('button',name);
        b.append(el('small',[(s.format==='keep'?'Original':ext(s.format).toUpperCase()),s.format==='png'?'':s.quality+'%',s.resize?s.width+' × '+s.height+' max':'Full size',s.rename?s.prefix+'-001':''].filter(Boolean).join(' · ')));
        b.onclick=()=>{setOptions(s);modal.close();toast('Workflow applied')};wrap.append(b);
        if(entries===saved)wrap.append(action('Delete '+name,'trash',()=>{
          saved=saved.filter(row=>row!==v);
          if(!storagePut('workflows',JSON.stringify(saved)))toast('Browser storage unavailable');
          list();
        }));
        body.append(wrap);
      }
    }
  }
  list();
};
// Original small landscapes for trying the workflow offline.
function sample(i){
  const canvas=el('canvas');canvas.width=[1600,1000,1420][i];canvas.height=[1000,1300,950][i];
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const palette=[['#7378e7','#ffcdad','#ffebcc','#b566a2','#703f93','#3b316d','#211e4e'],['#ff9b74','#ffe9ae','#fff3c5','#e7834a','#bc5849','#873743','#452039'],['#75bacd','#e2ffe4','#fffde0','#5daba2','#3c8d8b','#136371','#11364b']][i];
  const sky=c.createLinearGradient(0,0,0,h*.65);sky.addColorStop(0,palette[0]);sky.addColorStop(1,palette[1]);c.fillStyle=sky;c.fillRect(0,0,w,h);
  c.fillStyle=palette[2];c.beginPath();c.arc(w*(.7-i*.2),h*.37,w*.105,0,Math.PI*2);c.fill();
  for(let j=0;j<4;j++){
    c.fillStyle=palette[j+3];c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w;x++){
      const t=x/w*8+j*3+i*4,y=h*(.48+j*.134+.08*Math.sin(t)+.035*Math.cos(t*2)+.012*Math.cos(t*6)+.002*Math.sin(t*31));
      c.lineTo(x,y);
    }
    c.lineTo(w,h);c.fill();
  }
  const type=['jpeg','png','webp'][i];
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],['Twilight','Amber valley','Evergreen'][i]+'.'+ext(blob.type.split('/')[1]),{type:blob.type})):reject(Error('Sample generation failed')),'image/'+type,.94));
}
$('samples').onclick=async()=>{
  start();progress('Preparing',0,3);
  let files;
  try{files=await Promise.all([0,1,2].map(sample))}
  catch(e){alertUser(e.message)}
  finally{finish()}
  if(files&&!cancelled)addFiles(files);
};
$('help').setAttribute('aria-label','How it works');
setOptions(defaults);
if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)alertUser('Open FileForge in a current version of Chrome or Edge to process images.');

