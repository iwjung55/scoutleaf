const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { mkdirSync,writeFileSync } = require('node:fs')
const { spawn,execFileSync } = require('node:child_process')
const { once } = require('node:events')
const fps=30,seconds=24
const captures=new Map([
 [1,['Opening and scroll story','src/index.html 13-24, src/brand.html 1, src/home.js 1-44 and 86-106']],
 [200,['Review circles','src/lens.js 215-705, src/common.js 47-68, model/detect.js 1-95, assets/card.jpg']],
 [345,['Card comparison','src/report.js 9-158, src/common.js 83-91, src/evidence.js 90-147']],
 [490,['Hypothetical 30 plants','src/report.js 26-81, README.md 12, video/render.cjs scenario input']],
 [605,['Demo journal','src/journal.js 42-112, src/evidence.js 39-148, src/common.js 83-88']]
])
async function run(){
 mkdirSync('out',{recursive:true})
 const facts=['# Scoutleaf walkthrough','All words below come from the rendered app, including its own simulated greenhouse records. A hypothetical input of 30 plants is from the README walkthrough. The recording contains no external pages or invented metrics.']
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined})
 let ff
 try{
  const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1.5,offline:true})
  p.on('pageerror',e=>{throw e})
  await p.addInitScript(()=>{
   let serial=0,now=0
   const pending=new Map(),started=new WeakMap()
   window.requestAnimationFrame=fn=>{pending.set(++serial,fn);return serial}
   window.cancelAnimationFrame=id=>pending.delete(id)
   Object.defineProperty(performance,'now',{value:()=>now})
   window.advance=ms=>{
    now=ms
    const todo=[...pending.values()]
    pending.clear()
    todo.forEach(fn=>fn(now))
    for(const anim of document.getAnimations()){
      if(!started.has(anim)){anim.pause();started.set(anim,now)}
      anim.currentTime=now-started.get(anim)
    }
   }
  })
  await p.goto(pathToFileURL(resolve('dist/offline/Scoutleaf.html')).href)
  await p.evaluate(()=>document.fonts.ready)
  const ready=selector=>p.waitForFunction(sel=>!!document.querySelector(sel),selector,{polling:35,timeout:12000})
  await ready('#circles path')
  await p.evaluate(()=>{
    const ptr=document.createElement('div')
    ptr.innerHTML='<div style="position:absolute;width:44px;height:44px;left:-22px;top:-22px;border:2px solid #f1d478;border-radius:50%;opacity:0"></div><svg viewBox="0 0 21 26" width="20" height="25" style="filter:drop-shadow(0 2px 2px #0008)"><path stroke-linejoin="round" stroke="#1a211b" stroke-width="1.6" fill="#fffcf4" d="M1 1L2 21L7 16L12 25L16 23L11 14L19 14Z"/></svg>'
    ptr.style='position:fixed;inset:0 auto auto 0;z-index:999;pointer-events:none;opacity:0'
    document.body.appendChild(ptr)
    const $=sel=>document.querySelector(sel)
    const pos=sel=>{
      const r=$(sel).getBoundingClientRect()
      return [r.x+r.width*.65,r.y+r.height*.58]
    }
    const mix=(t,a,b)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)}
    const walk=(t,a,b,A,B)=>{
      const m=mix(t,a,b)
      const [x,y]=typeof A==='string'?pos(A):A,[xx,yy]=typeof B==='string'?pos(B):B
      return [x+(xx-x)*m,y+(yy-y)*m-Math.sin(m*Math.PI)*29]
    }
    const target=$('#firstTurn').getBoundingClientRect().top-(innerHeight-$('#firstTurn').offsetHeight)/2
    let height=0
    window.draw=frame=>{
     const t=frame/30
     let location=[840,623],show=0
     if(frame<180){
       scrollTo(0,target*mix(t,2.65,4.8))
       window.dispatchEvent(new Event('scroll'))
       location=walk(t,4.7,5.84,[488,602],'#firstTurn button')
       show=mix(t,4.68,4.95)
     }else if(frame<300){
       location=walk(t,6.58,8.2,[185,482] ,[534,338])
       if(t>8.2)location=walk(t,8.2,9.87,[534,338],'.lens-confirm')
       show=1
     }else if(frame<570){
       if(frame===300)height=$('.reportGrid').getBoundingClientRect().top+scrollY-14
       const max=Math.max(0,document.documentElement.scrollHeight-innerHeight)
       const offset=height*mix(t,12.4,14.45)+(max-height)*mix(t,17.35,18.43)
       scrollTo(0,offset)
       location=walk(t,10.5,12.3,[979,528],'.metric')
       if(t>12.3)location=walk(t,12.3,15.1,[340,342],'#protected')
       if(t>15.86)location=walk(t,15.86,17.03,'#protected',[1096,440])
       if(t>17.03)location=walk(t,17.03,18.86,[1096,440],'.reportFoot [data-go=journal]')
       show=1
     }else if(frame<636){
       location=walk(t,19.48,21.07,[1090,641],'#practice [data-go=exit]')
       show=1
     }else{
       location=walk(t,21.3,22.66,[1114,112],[1140,176])
       show=1-mix(t,21.45,22.2)
     }
     const ring=ptr.firstElementChild
     const hit=[6,10,15.23,19,21.2].find(beat=>t>=beat-.17&&t<beat+.22)
     const f=hit?mix(t,hit-.17,hit+.22):0
     ring.style.transform='scale('+(f+.15)+')'
     ring.style.opacity=hit?1-f:0
     ptr.style.opacity=show
     ptr.style.transform='translate('+location[0]+'px,'+location[1]+'px)'
     window.advance(t*1000)
    }
  })
  const click=sel=>p.evaluate(s=>document.querySelector(s).click(),sel)
  ff=spawn('ffmpeg',['-loglevel','error','-y','-framerate',String(fps),'-f','image2pipe','-c:v','mjpeg','-i','pipe:0','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','fast','-threads','3','-crf','16','-movflags','+faststart','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','out/launch.mp4'],{stdio:['pipe','inherit','inherit']})
  const closed=once(ff,'close')
  for(let i=0;i<fps*seconds;i++){
    if(i===180){await click('#firstTurn button');await ready('.lens-frame')}
    if(i===300){await click('.lens-confirm');await ready('.report');await p.evaluate(()=>document.querySelector('.photoPiece img').decode())}
    if(i===457)await p.evaluate(()=>document.querySelector('#protected').focus({preventScroll:true}))
    if(i===469||i===475)await p.keyboard.type(i===469?'3':'0')
    if(i===498)await p.evaluate(()=>document.activeElement.blur())
    if(i===570)await click('.reportFoot [data-go=journal]')
    if(i===636){await click('#practice [data-go=exit]');await ready('.pencilArt canvas')}
    await p.evaluate(frame=>window.draw(frame),i)
    if(captures.has(i)){
      const [stage,location]=captures.get(i)
      const content=await p.evaluate(()=>document.body.innerText)
      facts.push('## '+stage,location, '```text\n'+content+'\n```')
      writeFileSync('video/facts.md',facts.join('\n\n')+'\n')
    }
    const buffer=await p.screenshot({type:'jpeg',quality:96,scale:'device',caret:'hide'})
    if(!ff.stdin.write(buffer))await once(ff.stdin,'drain')
    if(i%120===0)console.log('Recorded through frame',i)
  }
  ff.stdin.end()
  if((await closed)[0]!==0)throw new Error('MP4 encoding failed')
 } finally {if(ff&&!ff.stdin.writableEnded)ff.stdin.end();await b.close()}
 execFileSync('ffmpeg',['-y','-loglevel','error','-i','out/launch.mp4','-vf','fps=12,scale=896:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=80[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle','out/launch.gif'])
}
run().catch(err=>{console.error(err);process.exitCode=1})
