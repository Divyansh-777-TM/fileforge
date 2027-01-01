import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const icons={
shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z M8 12l3 3 5-6',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2.2 M12 17h.01',
moon:'M20.9 13.4A9 9 0 0 1 10.6 3.1 9 9 0 1 0 20.9 13.4Z',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
down:'m6 9 6 6 6-6',bookmark:'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5Z',
photos:'M8 3h12q2 0 2 2v11q0 2-2 2H8q-2 0-2-2V5q0-2 2-2ZM2 7v12q0 3 3 3h13M6 16l5-5 3 3 3-4 5 5M11 7h.2',
folder:'M3 19 1 6q0-2 2-2h6l2 3h8q2 0 2 2v1M3 19l2-9h18l-2 9q0 1-2 1H5q-2 0-2-1Z',
plus:'M12 5v14M5 12h14',reset:'M3 4v6h6M3 10a9 9 0 1 1 1 6',
resize:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6m4 4 6 6',
type:'M4 7V4h16v3M12 4v16M8 20h8',bolt:'M14 2 3 14h8l-1 8 11-13h-9Z',
lock:'M5 10h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2v-8q0-2 2-2ZM7 10V7a5 5 0 1 1 10 0v3M12 15v2',
download:'M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4',x:'M6 6l12 12M6 18 18 6',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
};
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
let html=read('template.html').replace(/@([a-z]+)/g,(_,name)=>{
 if(!icons[name])throw Error(name);
 return '<svg class="i" aria-hidden="true"><use href="#i-'+name+'"></use></svg>';
}).replace('ICONS',Object.entries(icons).map(([id,d])=>'<symbol id="i-'+id+'" viewBox="0 0 24 24"><path d="'+d+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"/></symbol>').join('')).replace('/*CSS*/',()=>read('app.css'));
const js='"use strict";\n'+read('worker.js')+'\n'+read('app.js')+'\n';
html=html.replace('HASH',createHash('sha256').update(js).digest('base64')).replace('</body>',()=>'<script>'+js+'</script></body>');
writeFileSync(process.argv[2]||'index.html',html);

