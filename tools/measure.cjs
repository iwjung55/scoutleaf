// Runs the shipping scan in an offline browser. No label enters the page.
const {readFileSync:read,writeFileSync:write,mkdirSync,renameSync,existsSync}=require('node:fs')
const {join,resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const pw=require('playwright')
const [engine='chromium',source='primary',mode='original']=process.argv.slice(2)
process.chdir(resolve(__dirname,'..'))
const split=require('../crops/audit-splits.json')
const variants=['original','rotate','small','medium','dim','wide','wide-crop','compressed','bright','glare','shadow']
assert.ok(['chromium','webkit'].includes(engine)&&['primary','independent'].includes(source)&&variants.includes(mode))
const group=process.env.SPLITS?.split(',') || (mode==='original'?['unseen','tail','test','extra','related']:['unseen','tail'])
const files=source==='primary'?group.flatMap(s=>split[s].map(id=>({id,split:s,file:`crops/images/${id}.jpg`}))):JSON.parse(read('.check/independent/manifest.json','utf8'))
assert.equal(new Set(files.map(v=>v.id)).size,files.length)
for(const item of files){
  assert.match(String(item.id),/^[\w.-]+$/)
  assert.ok(!split.train.includes(Number(item.id))||source!=='primary')
}
const sha=buf=>createHash('sha256').update(buf).digest('hex')
const app=resolve(process.env.BENCH_APP||'dist/offline/Scoutleaf.html')
const offline=pathToFileURL(app).href+'#journal'
const base=resolve(process.env.BENCH_DIR||'.check/accuracy',source)
const to=join(base,engine,mode),previews=join(base,'previews')
mkdirSync(to,{recursive:true})
mkdirSync(previews,{recursive:true})
function save(path,obj){write(path+'.part',obj);renameSync(path+'.part',path)}
async function run(){
 const browser=await pw[engine].launch({executablePath:process.env[engine.toUpperCase()+'_PATH']||undefined})
 const errors=[]
 try {
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',serviceWorkers:'block',isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const hash=sha(read(app)),ver=browser.version()
  async function init(){
   await page.goto('about:blank')
   await page.goto(offline,{waitUntil:'domcontentloaded'})
   await page.evaluate(()=>{
    const node=document.createElement('input')
    node.type='file';node.id='testPhoto'
    node.hidden=true;document.body.append(node)
    if(!globalThis.Lens?.scan||!globalThis.weights)throw Error('No local classifier')
   })
  }
  await init()
  const signature=sha(await page.evaluate(()=>[document.querySelector('#detector').textContent,JSON.stringify(weights),Lens.scan.toString()].join('\n')))
  let n=0,reused=0
  for(const {id,split:partition,file} of files){
   if(process.env.LIMIT&&n>=+process.env.LIMIT)break
   if(process.env.STOP_AT&&Date.now()>+process.env.STOP_AT)throw Error('End of scheduled run')
   const digest=sha(read(file)),path=join(to,id+'.json')
   const preview=mode==='original'&&engine==='chromium'
   if(existsSync(path)&&(!preview||existsSync(join(previews,id+'.jpg')))&&!process.env.FORCE_SCAN){
    const check=JSON.parse(read(path))
    if(check.input===digest&&check.signature===signature&&check.version===ver&&check.mode===mode&&check.engine===engine&&check.split===partition&&check.app===hash){reused++;continue}
   }
   if(n&&n%20===0)await init()
   await page.locator('#testPhoto').setInputFiles(file)
   const start=Date.now()
   const result=await page.evaluate(async({mode,preview})=>{
    const input=document.querySelector('#testPhoto')
    const im=new Image(),url=URL.createObjectURL(input.files[0])
    im.src=url
    await im.decode()
    URL.revokeObjectURL(url)
    input.value=''
    const w=im.naturalWidth,h=im.naturalHeight
    const rotate=mode==='rotate',wide=mode.startsWith('wide')
    let pic=im,region,inverse=([u,v])=>[u,v]
    if(mode!=='original'){
     const c=document.createElement('canvas')
     const size=mode==='small'?900:mode==='medium'?1600:2048
     const k=size/Math.max(w,h)
     const a=Math.round(w*k),b=Math.round(h*k)
     c.width=rotate?b:wide?a*2:a
     c.height=rotate?a:wide?b*2:b
     const ctx=c.getContext('2d')
     ctx.imageSmoothingQuality='high'
     if(rotate){ctx.translate(b,0);ctx.rotate(Math.PI/2);inverse=([u,v])=>[v,1-u]}
     if(wide){
      ctx.fillStyle='#927533';ctx.fillRect(0,0,a*2,b*2)
      ctx.translate(Math.floor(a/2),Math.floor(b/2))
      if(mode==='wide-crop')region=[Math.floor(a/2),Math.floor(b/2),a,b]
      else inverse=([u,v])=>[u*2-Math.floor(a/2)/a,v*2-Math.floor(b/2)/b]
     }
     ctx.drawImage(im,0,0,a,b)
     if(['dim','bright','shadow','glare'].includes(mode)){
      const p=ctx.getImageData(0,0,a,b),d=p.data
      for(let y=0;y<b;y++)for(let x=0;x<a;x++){
       const i=(y*a+x)*4
       const glow=mode==='glare'?.8*Math.exp(-(((x/a-.35)*5)**2+((y/b-.55)*2.5)**2)):0
       const gain=mode==='dim'?.7:mode==='bright'?1.23:mode==='shadow'?.52+.48*x/a:1
       for(let j=0;j<3;j++)d[i+j]=d[i+j]*gain*(1-glow)+255*glow
      }
      ctx.putImageData(p,0,0)
     }
     const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',mode==='compressed'?.45:.92))
     const tmp=URL.createObjectURL(blob)
     pic=new Image();pic.src=tmp;await pic.decode()
     URL.revokeObjectURL(tmp)
     c.width=c.height=1
    }
    const scan=await Lens.scan(pic,new AbortController().signal,region)
    const total=scan.marks.map(inverse)
    let jpg
    if(preview){
      const c=document.createElement('canvas')
      const k=Math.min(1,1100/Math.max(w,h))
      c.width=Math.round(w*k);c.height=Math.round(h*k)
      const ctx=c.getContext('2d')
      ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,c.width,c.height)
      jpg=c.toDataURL('image/jpeg',.81).split(',')[1]
      c.width=c.height=1
    }
    scan.canvas.width=scan.canvas.height=1
    return {width:w,height:h,manual:scan.manual,warning:scan.warning,marks:total,jpg}
   },{mode,preview})
   const {jpg,...record}=result
   if(preview)save(join(previews,id+'.jpg'),Buffer.from(jpg,'base64'))
   assert.ok(record.marks.flat().every(Number.isFinite))
   assert.deepEqual(errors,[])
   save(path,JSON.stringify({id,split:partition,source,engine,version:ver,app:hash,signature,input:digest,mode,...record}))
   if(++n%10===0||n===1)console.log(source,engine,mode,n,'/',files.length, id,record.manual?'manual':record.marks.length,Date.now()-start+'ms')
  }
  console.log('Complete',source,engine,mode,'measured',n,'resumed',reused)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
