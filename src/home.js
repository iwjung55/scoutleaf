function home(replace=false){
 demo=false;draft=null;active=null;demoPhoto=null;query='';showNeeds=false;currentStation=''
 const saved=local.rows.length
 change('home',`<div class="spread">
 <div class="plateZone">
 <div class="specimen">
 <div class="pencilArt" aria-hidden="true"><img id="trapDrawing" alt="" src="${TRAP}"><span class="glass"></span>
 <span class="annotation">yellow sticky trap<svg viewBox="0 0 90 54" fill="none" stroke="currentColor" stroke-width="1.5"><path pathLength="1" class="scribble" d="M83 3Q67 33 12 35L28 27M12 35l15 10"/></svg></span>
 </div>
 <div class="slip" aria-hidden="true">
 <div class="slipTop"><span>House 3 / B4</span><span>16 Sep</span></div>
 <div id="trapFrame"><img alt="" src="${SAMPLE}"><svg id="circles" viewBox="0 0 900 600" fill="none" stroke="#923017" stroke-width="4"></svg></div>
 <div class="sideNote"><span class="countWord">Checking the card…</span><small>7 days</small></div>
 <div class="slipEntry">Previous week <span>38 whiteflies</span></div>
 <div class="slipEntry">On the leaves <span>Fewer</span></div>
 <div class="penned">Fewer on both checks</div>
 </div>
 <button class="replay subtle" aria-label="Replay the sketch" title="Replay the sketch" data-go="replay">${ico('replay')}</button>
 </div>
 </div>
 <div class="storyText">
 <section class="heroText">
 <div class="enter"><h1>Was the spray<br>${line('worth it?')}</h1>
 <p>Photograph a yellow sticky trap. Compare whitefly counts before and after a spray, then see what it would take to break even.</p>
 <div class="actions">${photoCTA()}${button('sample','Try the demo','play','btn sample')}</div>
 <div class="tools">${keyPhoto()?link('pick','Choose photo','image'):''}${link('manual','Enter a count','edit')}${saved?link('journal','Open journal ('+saved+')','journal'):''}</div>
 </div>
 <button data-go="learn" class="subtle learn">${ico('downArrow')}See how it works</button>
 </section>
 <section id="firstTurn" class="turn"><div>
 <span class="annotationInline">from the greenhouse</span>
 <h2>Check the circles.</h2>
 <p>Scoutleaf marks likely whiteflies. Tap a missed insect or remove a stray circle. You decide which ones count.</p>
 <div class="actions">${button('sample','Try this photo','play')}</div>
 </div></section>
 <section class="turn" id="nextTurn"><div>
 <span class="annotationInline">in your journal</span>
 <h2>Read the two cards together.</h2>
 <p>We compare catches per day at the same spot, then look for a matching change on the plants. A lower count alone can’t prove the spray worked.</p>
 <div class="actions">${primary('sampleResult','See a sample review','journal')}</div>
 </div></section>
 </div></div>
 <div class="homefoot">${link('top','Back to top','replay')}<span>${ico('lock')} Photos stay on this device</span></div>`,
 'Was the spray worth it?',replace)
 const plate=$('.specimen'),pencil=$('.pencilArt'),photo=$('#trapFrame img'),slip=$('.slip'),frame=$('#trapFrame'),arrows=$('#circles')
 const play=()=>Pencil.play(pencil,$('#trapDrawing'),'trap',reduced.matches,1820)
 $('#trapDrawing').decode().then(()=>{if(plate.isConnected&&scrollY<60)play()}).catch(()=>{})
 $('.replay').onclick=play
 const controller=new AbortController()
 let disposeFrame=0,marks=[],last=-1,reading
 const mix=(p,a,b)=>Math.max(0,Math.min(1,(p-a)/(b-a)))
 const update=()=>{
  disposeFrame=0
  const mobile=matchMedia('(max-width:760px)').matches
  const align=mobile?$('.plateZone').offsetHeight:Math.max(0,(innerHeight-$('#firstTurn').offsetHeight)*.5)
  const offset=id=>$(id).getBoundingClientRect().top+scrollY-align
  const t1=Math.max(150,offset('#firstTurn')),t2=Math.max(t1+1,offset('#nextTurn'))
  let p=scrollY<t1?mix(scrollY,0,t1):1+mix(scrollY,t1,t2)
  if(reduced.matches)p=Math.round(p)
  if(p===last&&!reduced.matches)return
  last=p
  const fade=mix(p,.09,.73),flat=mix(p,.08,.84),stuck=mix(p,1.03,1.9)
  if(p>.11)Pencil.finish()
  pencil.style.opacity=1-fade
  pencil.style.transform=`scale(${1-.17*fade}) rotate(${-7*fade}deg)`
  $('.replay').hidden=reduced.matches||p>.25
  slip.style.setProperty('--paper-alpha',stuck)
  slip.style.opacity=flat
  slip.style.transform=`translateY(${(1-stuck)*13}%) rotate(${6-11*flat+8*stuck}deg) scale(${.68+.32*flat-(mobile ? .23 : .15)*stuck})`
  frame.style.clipPath=`inset(0 0 ${Math.round(100*(1-mix(p,.12,.73)))}% 0)`
  for(const [i,path] of marks.entries()){
   const a=.53+.29*i/Math.max(1,marks.length)
   path.style.strokeDashoffset=1-mix(p,a,a+.13)
  }
  $('.sideNote').style.opacity=mix(p,.78,.99)
  $('.penned').style.clipPath=`inset(-5% ${100*(1-mix(p,1.6,2))}% -20% 0)`
 }
 const refresh=()=>{if(!disposeFrame)disposeFrame=requestAnimationFrame(update)}
 function example(){
   if(!reading)reading=photo.decode().then(async()=>{
    if(!plate.isConnected)return
    const scan=await Lens.scan(photo,controller.signal)
    scan.canvas&&(scan.canvas.width=scan.canvas.height=1)
    if(!plate.isConnected)return
    const n=scan.marks.length
    arrows.innerHTML=scan.marks.map(([x,y],i)=>`<path d="M4 -14 C-16 -20 -21 13 -1 16 C17 18 23 -16 1 -15" transform="translate(${x*900} ${y*600}) rotate(${i*43})" pathLength="1" stroke-dasharray="1"/>`).join('')
    marks=$$('path',arrows)
    $('.countWord').textContent=n+' suggested marks'
    $('.penned').textContent=n<38?'Fewer on both checks':'Check the plant notes'
    last=-1;refresh()
    return scan.marks
   }).catch(()=>{if(plate.isConnected)$('.countWord').textContent='Whitefly check'})
   return reading
 }
 $('#nextTurn button').onclick=async e=>{
   e.stopPropagation()
   const points=await example()
   if(!plate.isConnected)return
   if(!points?.length){startDemo();return}
   mockRoster=['House 3 / B4','House 3 / C2'];demo=true;sampleSeed();demoPhoto={photo:SAMPLE,marks:points,count:points.length,example:true}
   const record=sampleCard(points.length)
   samples.push(record)
   result(record,demoPhoto)
 }
 const schedule=setTimeout(example,500)
 for(const evt of ['scroll','resize'])window.addEventListener(evt,refresh,{passive:true})
 reduced.addEventListener('change',refresh)
 dispose=()=>{controller.abort();clearTimeout(schedule);cancelAnimationFrame(disposeFrame);Pencil.finish()
   for(const evt of ['scroll','resize'])window.removeEventListener(evt,refresh)
   reduced.removeEventListener('change',refresh)
 }
 refresh()
}
