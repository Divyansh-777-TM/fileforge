const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
const dir=process.env.OUT||__dirname;
(async()=>{
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,args:['--disable-background-networking']});
try{
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
page.setDefaultTimeout(30000);
let errors=[],requests=[];
page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}});
page.on('pageerror',e=>{console.log(e);errors.push(e.message)});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
const click=sel=>page.locator(sel).click(),show=sel=>page.locator(sel).waitFor(),shot=name=>page.screenshot({path:path.join(dir,name+'.png'),fullPage:true});
const download=async(sel,file)=>{const wait=page.waitForEvent('download');await click(sel);const dl=await wait;await dl.saveAs(path.join(dir,file));};
await page.goto(pathToFileURL(path.resolve(process.argv[2]||'index.html')).href);
await shot('empty');
await click('#samples');await page.waitForSelector('#run:enabled');
assert.equal(await page.locator('.item').count(),3);
await click('#resize');await page.fill('#width','500');await page.fill('#height','500');await click('#rename');await page.fill('#prefix','demo');
await click('#save');await page.fill('dialog input','My demo');await click('dialog .primary');
await click('#run');await show('#zip');await shot('done');await download('#zip','demo.zip');
await click('.item:first-child .thumb');await click('dialog .segments button:first-child');await page.waitForFunction(()=>document.querySelector('dialog img').naturalWidth>0);await click('#close');
await download('.item:first-child [title^="Download"]','one.webp');
await click('#clear');await click('#theme');await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await shot('mobile');
await page.reload();await click('#workflows');await click('.preset:first-of-type button:first-child');assert.equal(await page.inputValue('#prefix'),'demo');await click('#theme');
console.log('Sample, preview, download, saved preset passed.');
if(process.env.FIXTURES){
 const fixture=p=>path.resolve(process.env.FIXTURES,p);
 const upload=async names=>{await page.setInputFiles('#picker',names.map(fixture));await page.waitForSelector('#clear:enabled')};
 await page.setViewportSize({width:1280,height:820});
 await click('#reset');await click('[data-format=jpeg]');
 await upload(['one/same.png','two/same.png','oriented.jpg','anim.webp','bad.jpg','script.png','huge.png','bad.png','anim.png','too-large.png']);
 console.log(await page.locator('#queue').innerText());
 assert.equal(await page.locator('.item .status.err').count(),6);
 await click('#run');await show('#zip');await download('#zip','test.zip');
 await click('#clear');await upload(['one/same.png','oriented.jpg','sky.webp','हिंदी.png']);
 await click('[data-format=png]');await click('#run');await show('#zip');await download('#zip','png.zip');
 await click('[data-format=keep]');await click('#run');await show('#zip');await download('#zip','keep.zip');
 await click('#rename');await page.fill('#prefix','../../<b>');await click('#run');await show('#zip');await download('#zip','paths.zip');
 await click('#clear');await upload(Array(501).fill('one/same.png'));assert.equal(await page.locator('.item').count(),500);
 assert.match(await page.innerText('#alert'),/1 skipped/);
 await page.evaluate(()=>{document.querySelector('#run').click();document.querySelector('#cancel').click()});await page.waitForSelector('#run:enabled');
 await click('#run');await show('#zip');await download('#zip','bulk.zip');
 console.log('Invalid files, names, rotation, PNG, JPEG, original, cancellation and batch complete.');
 await click('#clear');await click('#reset');
 await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=640;c.height=480;
   const ctx=c.getContext('2d'),p=ctx.createImageData(c.width,c.height);
   for(let i=0;i<p.data.length;i++)p.data[i]=i%4===3?255:(i*31^(i>>11))%256;
   ctx.putImageData(p,0,0);
   const blob=await new Promise(r=>c.toBlob(r));
   const d=new DataTransfer();d.items.add(new File([blob],'demo.png'));
   window.dispatchEvent(new DragEvent('drop',{dataTransfer:d}));
 });
 await page.waitForSelector('#run:enabled');await click('#resize');await page.fill('#width','0');assert.ok(await page.isDisabled('#run'));await click('#resize');
 for(const q of [15,95]){
   await page.locator('#quality').fill(String(q));await click('#run');await show('#zip');await download('.item:first-child [title^="Download"]',q+'.webp');
 }
 assert.ok(fs.statSync(path.join(dir,'15.webp')).size<fs.statSync(path.join(dir,'95.webp')).size);
 await click('#clear');await click('#workflows');await click('[title="Delete My demo"]');await click('#close');
 await click('#workflows');await click('.preset:last-child button:first-child');assert.ok(await page.isChecked('#resize'));assert.equal(await page.inputValue('#width'),'320');
 await click('#help');await click('#close');console.log('Drop, validation, quality, help and built-in presets passed.');
}
assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log('No HTTP requests or browser errors.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
