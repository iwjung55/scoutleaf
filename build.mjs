import { readFileSync as read, writeFileSync as write, mkdirSync, cpSync,existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const text = file => read(file,'utf-8')
const css=['style','home','work','round','lens','backup']
const lib=['icons','pencil','ledger','evidence','reconcile','round','lens','journal-store']
const pages=['common','home','details','field-note','report','journal','backup','app']
const partial=process.argv.includes('--preview')
function join(names,ext) {
 return names.map(x=>'src/'+x+'.'+ext).filter(p=>!partial||existsSync(p)).map(text).join(ext==='js'?'\n;\n':'\n')
}
const media={TRAP:'trap.webp',SAMPLE:'card.jpg',SANS:'sans.woff2',SERIF:'serif.woff2',HAND:'pencil.woff2'}
const link=file=>'data:'+({jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2'})[file.split('.').at(-1)]+';base64,'+read('assets/'+file).toString('base64')
const art=Object.fromEntries(['trap','lens','leaf'].map(name=>[name,text('assets/'+name+'.svg').replaceAll('#163926','currentColor')]))
const brand=text('src/brand.html').replace('href="#intro"','href="#home" data-go="home"')
mkdirSync('dist/offline',{recursive:true})
mkdirSync('dist/assets',{recursive:true})
const shared='globalThis.weights='+text('model/weights.json')+';\nglobalThis.SAMPLE="__SAMPLE__";\nglobalThis.TRAP="__TRAP__";\nglobalThis.SKETCHES='+JSON.stringify(art)+';\n'
const code=shared+join(lib,'js')+'\n;(()=>{\n"use strict";\n'+join(pages,'js')+'\n})();'
new Function(code)
const page=text('src/index.html').replace('__BRAND__',()=>brand).replace('__STYLES__',()=>join(css,'css')).replace('__ENGINE__',()=>text('model/detect.js')).replace('__BUNDLE__',()=>code.replace(/<\/script/gi,'<\\/script'))
const licenses=['LICENSE-Caveat.txt','LICENSE-DM-Sans.txt','LICENSE-Instrument-Serif.txt']
const notice=licenses.map(file=>text('assets/'+file)).join('\n\n')+'\n\n'+text('crops/LICENSE')
const files=['index.html']
for (const offline of [false,true]){
 const web=offline?'':'<link rel="manifest" href="manifest.webmanifest">'
 let result=page.replace('__WEB__',web).replaceAll('__OFFLINE__',String(offline))
 for (const [name,file] of Object.entries(media)){
  const path='assets/'+file
  if(!offline){cpSync(path,'dist/'+path);files.push(path)}
  result=result.replaceAll('__'+name+'__',offline?link(file):'./'+path)
 }
 if(offline)result=result.replace('</body>',()=>'<script type="text/plain" id="licenses">\n'+notice.replace(/<\/script/gi,'<\\/script')+'\n</script>\n</body>')
 write(offline?'dist/offline/Scoutleaf.html':'dist/index.html',result)
}
for(const file of licenses)cpSync('assets/'+file,'dist/assets/'+file)
cpSync('crops/LICENSE','dist/assets/LICENSE-dataset.txt')
if(existsSync('archive/Scoutleaf.html'))cpSync('archive','dist/archive',{recursive:true})
for(const file of ['icon.svg','manifest.webmanifest']){
 if(!existsSync('src/'+file)&&partial)continue
 cpSync('src/'+file,'dist/'+file)
 files.push(file)
}
if(existsSync('src/sw.js')){
 const hash=createHash('sha256')
 hash.update(read('src/sw.js'))
 // Only activate a cached release when every response matches this build.
 const manifest=JSON.stringify(Object.fromEntries(files.map(item=>[
  item,'sha256-'+createHash('sha256').update(read('dist/'+item)).digest('base64')
 ])))
 hash.update(manifest)
 write('dist/sw.js',text('src/sw.js').replace('__HASH__',hash.digest('hex').slice(0,16)).replace('__CACHE_LIST__',manifest))
}
console.log('Built website and offline notebook')
