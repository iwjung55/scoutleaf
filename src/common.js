const $=(s,root=document)=>root.querySelector(s)
const $$=(s,root=document)=>Array.from(root.querySelectorAll(s))
const main=$('#main'),sheet=$('#sheet'),practice=$('#practice')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const local=JournalStore.open((()=>{try{return localStorage}catch{return null}})())
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch])
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
const today=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const plus=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
const date=(day,year=false)=>new Date(day+'T12:00:00').toLocaleDateString('en-GB',{month:'short',day:'numeric',...(year?{year:'numeric'}:{})})
const period=r=>date(r.from,r.from.slice(0,4)!==r.to.slice(0,4))+' – '+date(r.to,true)
const price=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',minimumFractionDigits:Number.isInteger(n)?0:2}).format(n).replace('$','C$')
const decimal=n=> n==null?'—':n!==0&&n<.01?'<0.01':Number(n.toFixed(2)).toString()
const percent=n=> Math.abs(n)<1&&n!==0?'under 1%':Math.abs(n)>99&&Math.abs(n)<100?'over 99%':Math.round(Math.abs(n))+'%'
const byDate=(a,b)=>b.to.localeCompare(a.to)||a.station.localeCompare(b.station)
const same=(a,b)=>JournalStore.station(a)===JournalStore.station(b)
const leafName={none:'Not checked',unsure:'Unsure',fewer:'Fewer',same:'Same',more:'More'}
let drawingId=0
const art=which=>{
 const prefix='study'+(++drawingId)+'-'
 return `<span class="smallArt" aria-hidden="true">${SKETCHES[which].replace(/(id="|href="#)([^"]+)/g,'$1'+prefix+'$2').replace(/<path /g,'<path pathLength="1" ')}</span>`
}
const line=text=>`<span class="inkline">${esc(text)}<svg viewBox="0 0 350 15" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.1" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M1 11 Q140 -3 347 6 Q237 3 112 11"/></svg></span>`
const button=(go,label,icon='',cls='btn')=>`<button type="button" data-go="${go}" class="${cls}">${icon?ico(icon):''}${esc(label)}</button>`
const primary=(go,label,icon='camera')=>button(go,label,icon,'btn primary')
const link=(go,label,icon='')=>button(go,label,icon,'subtle')
const keyPhoto=()=>matchMedia('(pointer:coarse)').matches
const photoCTA=()=>primary('capture',keyPhoto()?'Take a photo':'Add trap photo')
let traversing=false,lensSide='current',lastEstimate=null
let position=history.state?.position??0,checkStart=position
let mode='home',demo=false,samples=[],active=null,draft=null,dispose=null,toastTimer=0,
    currentStation='',demoPhoto=null,fromScreen='home',query='',practiceReturn='home',showNeeds=false
const journal=()=> (demo?samples.slice():local.rows).sort(byDate)
function toast(text){
 const el=$('#toast')
 clearTimeout(toastTimer);el.textContent=text;el.classList.add('on')
 toastTimer=setTimeout(()=>el.classList.remove('on'),3300)
}
function popup(title,body,init){
 if(sheet.open)sheet.close()
 sheet.innerHTML=`<div class="dialogTop"><h2 id="dialogTitle">${esc(title)}</h2><button class="iconBtn" aria-label="Close" data-go="close">${ico('x')}</button></div>${body}`
 if(init)init(sheet)
 sheet.showModal()
}
function ask(title,desc,action,fn){
 popup(title,`<p>${esc(desc)}</p><div class="actions"><button class="btn primary" id="accept">${esc(action)}</button>${button('close','Cancel')}</div>`,()=>$('#accept').onclick=()=>{sheet.close();fn()})
}
function change(name,html,title,replace=false){
 dispose?.();dispose=null
 if(sheet.open)sheet.close()
 const old=mode
 if(name!=='result')lastEstimate=null
 mode=name
 main.innerHTML=html
 document.body.dataset.page=name
 document.title=(demo?'Demo / ':'')+title+' • Scoutleaf'
 practice.hidden=!demo
 $('#journalLink').innerHTML=ico('journal')+(demo?'Demo journal':'Journal')
 $('#volatile').hidden=!local.session||demo
if(location.protocol!=='about:'){
  // Keep photos, draft values and grower notes out of browser history.
  const overwrite=replace||old===name||traversing
  position=(history.state?.position??position)+(overwrite?0:1)
  if(!['lens','details'].includes(old))checkStart=position
  const state={view:name,demo,position}
  if(name==='result')state.id=active.id
  if(name==='lens')state.side=lensSide
  try{history[overwrite?'replaceState':'pushState'](state,'','#'+name)}catch{}
 }
 window.scrollTo({top:0,behavior:'instant'})
 main.focus({preventScroll:true})
}
async function writeJournal(write){
 // A lock request yields to the browser. Ignore double submits and abandon
 // the request if the user changed the form, closed the dialog or navigated.
 const dialog=()=>sheet.open?sheet.firstElementChild:null
 const view=main.firstElementChild,panel=dialog(),owner=panel||view
 if(owner.getAttribute('aria-busy')==='true')return false
 const region=panel?sheet:main
 let edited=false
 const cancel=()=>{edited=true}
 const current=()=>!edited&&view.isConnected&&dialog()===panel
 owner.setAttribute('aria-busy','true')
 region.addEventListener('input',cancel)
 try{
  const saved=await local.write(()=>{
   if(!current())return false
   write()
   return true
  })
  return saved&&current()
 }catch(error){
  if(current())throw error
  return false
 }finally{
  owner.removeAttribute('aria-busy')
  region.removeEventListener('input',cancel)
 }
}
async function saveRows(add,remove=[]){
 try{
  if(demo){
   const skip=new Set([...add.map(r=>r.id),...remove])
   samples=samples.filter(r=>!skip.has(r.id)).concat(add)
   return true
  }
  return await writeJournal(()=>local.commit(add,remove))
 }catch(e){popup('Couldn’t save',`<p>${esc(e.message)}</p>${button('close','Back to my entry')}`);return false}
}
function download(name,content,type='text/csv;charset=utf-8'){
 const a=document.createElement('a'),href=URL.createObjectURL(new Blob([content],{type}))
 a.href=href;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(href),30000)
}
function sampleSeed(){
 samples=[{id:'before',station:'House 3 / B4',from:'2026-08-31',to:'2026-09-07',count:38,confirmed:true,leaf:'none',note:'First card on the tomato bench.',spray:null,source:'manual'}]
}
function sampleCard(n){
 return {id:'after',station:'House 3 / B4',from:'2026-09-09',to:'2026-09-16',count:n,confirmed:true,leaf:'fewer',note:'Same bench as the first card.',spray:{date:'2026-09-08',name:'Whitefly spray',cost:84},source:'camera'}
}
function marked(photo,marks=[],alt='Whitefly marks on this card'){
 return `<span class="marked"><span class="markSurface"><img src="${photo}" alt="${esc(alt)}"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${marks.map(([x,y],i)=>`<g transform="translate(${x*1000} ${y*1000})"><path class="scribble" style="animation-delay:${Math.min(.55,.09+i*.025)}s" pathLength="1" d="M-1 -22C-21 -28 -22 25 1 22C22 21 23 -25 -4 -23" vector-effect="non-scaling-stroke"/></g>`).join('')}</svg></span></span>`
}
