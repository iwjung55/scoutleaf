const selectPhoto=(take=false,callback=beginPhoto)=>{
 const input=$(take&&keyPhoto()?'#camera':'#photos')
 input.value=''
 input.onchange=()=>{const file=input.files?.[0];if(file)callback(file);input.value=''}
 input.click()
}
function startDemo(){
 practiceReturn=mode==='journal'?'journal':'home'
 mockRoster=['House 3 / B4','House 3 / C2'];demo=true;sampleSeed();demoPhoto=null;draft=null
 openLens(SAMPLE,null,exitDemo,data=>{
  demoPhoto=data
  const r=sampleCard(data.count)
  if(data.manual)r.source='manual'
  samples.push(r);result(r,data)
 })
}
function exitDemo(){
 demo=false;samples=[];demoPhoto=null;draft=null;active=null
 if(practiceReturn==='journal')book()
 else home()
}
function confirmEarlier(data){
 draft.beforeScan=data
 draft.earlier.count=data.count
 draft.earlier.source=data.manual?'manual':'camera'
 entry()
 const focus=$('#duplicatePhoto').textContent?$('#oldPhoto'):$('#inspectEarlier')
 if(focus){
  focus.focus({preventScroll:true})
  focus.scrollIntoView({block:'center'})
 }
}
function revisitPhoto(side){
 if(side==='earlier'&&(!draft.beforeScan||!draft.earlier))return entry(true)
 if(side==='earlier'){
  openLens(null,draft.beforeScan,()=>entry(),confirmEarlier,'earlier')
 }else if(draft.scan){
  openLens(null,draft.scan,()=>entry(),data=>{
   draft.scan=data;draft.card.count=data.count;draft.card.source=data.manual?'manual':'camera';entry()
  })
 }else entry()
}
function choosePracticePhoto(back,done,side){
 const buttons=keyPhoto()?`${primary('tryCamera','Take a photo')}${button('tryFile','Choose photo','image')}`:primary('tryFile','Choose photo','image')
 popup('Try another card',`<p>Use a photo with the demo’s fictional spray history. The photo and count stay out of your real journal.</p>
 <div class="actions">${buttons}</div>
 <div class="tools">${link('resetPhoto','Use sample photo','replay')}${link('ownCheck','Start a real check','arrow')}</div>`,()=>{
  const choose=take=>{
   sheet.close()
   selectPhoto(take,file=>openLens(file,null,back,done,side))
  }
  const camera=$('[data-go=tryCamera]')
  if(camera)camera.onclick=()=>choose(true)
  $('[data-go=tryFile]').onclick=()=>choose(false)
  $('[data-go=resetPhoto]').onclick=()=>openLens(SAMPLE,null,back,done,side)
  $('[data-go=ownCheck]').onclick=()=>{
   sheet.close()
   selectPhoto(true,file=>{demo=false;demoPhoto=null;samples=[];beginPhoto(file)})
  }
 })
}
function openLens(file,initial,back,done,side='current'){
 lensSide=side
 change('lens','', 'Check the circles')
 function replace(){
  if(demo)return choosePracticePhoto(back,done,side)
  selectPhoto(false,f=>openLens(f,null,back,done,side))
 }
 dispose=Lens.mount(main,{file,initial,onReplace:replace,onConfirm:done,onCancel:back})
}
function beginPhoto(file){
 fromScreen=mode==='journal'?'journal':'home'
 draft=null
 openLens(file,null,returnToStart,data=>startEntry(data))
}
function returnToStart(){
 draft=null
 if(fromScreen==='round')roundReview()
 else if(fromScreen==='journal')book()
 else home()
}
const actions={print:()=>window.print(),
 home:()=>home(),guide:()=>guide(),close:()=>sheet.close(),journal:()=>{query='';showNeeds=false;book()},exit:exitDemo,
 capture:()=>selectPhoto(true),pick:()=>selectPhoto(),sample:startDemo,
 manual:()=>{fromScreen=mode==='journal'?'journal':'home';startEntry()},
 learn:()=>window.scrollTo({behavior:reduced.matches?'instant':'smooth',top:$('#firstTurn').getBoundingClientRect().top+scrollY-(matchMedia('(max-width:760px)').matches?$('.plateZone').offsetHeight:Math.max(0,(innerHeight-$('#firstTurn').offsetHeight)/2))}),
 top:()=>window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-go]')
 if(!b||!actions[b.dataset.go])return
 e.preventDefault()
 const run=()=>{if(sheet.open&&b.dataset.go!=='close')sheet.close();actions[b.dataset.go]()}
 if((mode==='details'||mode==='lens')&&!demo&&['journal','home'].includes(b.dataset.go)){
  ask('Leave this check?','Changes to this entry will be lost.','Leave check',run)
 }else run()
})
sheet.addEventListener('click',e=>{
 if(e.target!==sheet)return
 const r=sheet.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()
})
const drop=$('.drop')
window.addEventListener('dragover',e=>{
 e.preventDefault()
 if(!demo&&!sheet.open&&(mode==='home'||mode==='journal')&&e.dataTransfer.types.includes('Files'))drop.hidden=false
})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)drop.hidden=true})
window.addEventListener('drop',e=>{
 e.preventDefault()
 const file=e.dataTransfer.files[0]
 if(!drop.hidden&&file)beginPhoto(file)
 drop.hidden=true
})
// The skip link moves focus within the current screen, not to a new route.
$('.skip').onclick=e=>{
 e.preventDefault()
 main.focus({preventScroll:true})
 main.scrollIntoView({block:'start'})
}
if('scrollRestoration' in history)history.scrollRestoration='manual'
// Use the existing history entries. No photos, field values or extra Back
// stops. Cancel keeps the mounted editor, including the crop and undo stack.
let leaveRequest=null
function inCheck(state){
 return Boolean(state.demo)===demo && state.position>=checkStart && ['lens','details'].includes(state.view)
}
function requestLeave(state){
 const request=leaveRequest={state}
 const returning=mode==='lens'&&draft&&inCheck(state)
 ask(returning?'Discard photo changes?':'Leave this check?',
  returning?'Your entry will keep its previous count.':'Changes to this entry will be lost.',
  returning?'Discard changes':'Leave check',()=>{
   leaveRequest=null
   visit(request.state)
  })
 function closed(){
  if(sheet.open)return
  sheet.removeEventListener('close',closed)
  if(leaveRequest!==request)return
  const delta=position-request.state.position
  if(Number.isSafeInteger(delta)&&delta)history.go(delta)
  else leaveRequest=null
 }
 sheet.addEventListener('close',closed)
}
function visit(state){
 const v=state.view
 if(sheet.open)sheet.close()
 if(mode==='details'&&draft)draft.collect()
 if(v==='round'||(['lens','details'].includes(v)&&!inCheck(state)))draft=null
 traversing=true
 try{
  if(v==='home'||Boolean(state.demo)!==demo)return home(true)
  if(v==='journal')return book(true)
  if(v==='round')return roundReview(true)
  if(v==='details'&&draft)return entry(true)
  if(v==='result'){
   const record=journal().find(r=>r.id===state.id)
   if(record)return result(record,draft?.original?.id===record.id?draft.originalScan:null,true)
  }
  if(v==='lens'&&draft)return revisitPhoto(state.side)
  if(v==='lens'&&demo&&demoPhoto)return recheckDemo()
  if(journal().length)return book(true)
  home(true)
 }finally{traversing=false}
}
window.addEventListener('popstate',e=>{
 const state=e.state||{}
 if(leaveRequest){
  if(state.position===position){
   leaveRequest=null
   if(sheet.open)sheet.close()
   return
  }
  // A second gesture while deciding can change the destination.
  if(sheet.open)return requestLeave(state)
  leaveRequest=null
 }
 if(!demo&&(mode==='details'||mode==='lens')){
  const losingPhoto=mode==='lens'&&$('.lens-body[data-unsaved]')
  const losingDraft=!inCheck(state)&&draft?.hasChanges()
  if(losingPhoto||losingDraft)return requestLeave(state)
 }
 visit(state)
})
if(!__OFFLINE__&&'serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
const initialView=location.hash==='#journal'?'journal':'home'
try{history.replaceState({view:initialView,position},'','#'+initialView)}catch{}
if(initialView==='journal')book(true)
else home(true)
