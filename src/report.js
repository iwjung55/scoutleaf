function recheckDemo(){
 const old=samples.find(s=>s.id==='after')
 if(!old||!demoPhoto)return startDemo()
 openLens(SAMPLE,demoPhoto,()=>result(old,demoPhoto),async data=>{
  const revised={...old,count:data.count,source:data.manual?'manual':'camera'}
  demoPhoto=data
  if(await saveRows([revised]))result(revised,data)
 })
}
function changeLabel(x){
 if(!x.previous||x.trend==='unknown')return ''
 if(x.trend==='flat')return 'Same daily catch'
 if(x.change==null)return 'Up from zero'
 const s=percent(x.change)
 return s[0].toUpperCase()+s.slice(1)+(x.trend==='down'?' fewer':' more')+' per day'
}
function showPair(x){return Boolean(x.previous)&&x.status!=='timing'}
function comparison(x,r){
 const pair=showPair(x),high=Math.max(.01,pair?x.previousRate:0,x.rate??0)
 const card=(v,rate,days,label,i)=>`<div class="compareRow">
 <div class="pair"><div><b>${label}</b><span>${period(v)}</span></div>
 <span class="hand">${esc(decimal(rate))} / day</span></div>
 <div class="strokeLine" aria-hidden="true"><svg width="${rate===0?0:Math.max(.85,100*rate/high)}%" height="13" viewBox="0 0 300 14" preserveAspectRatio="none">
 <path class="scribble" style="animation-delay:${.16+.27*i}s" pathLength="1" d="M2 6 Q70 3 101 6 T296 5Q214 9 142 8 T5 8 M24 6Q160 10 297 6"/></svg></div>
 <p>${v.count} adult${v.count===1?'':'s'} over ${days} day${days===1?'':'s'}</p></div>`
 return `<div class="catchChart">${pair?card(x.previous,x.previousRate,x.previousDays,'Earlier card',0):''}${card(r,x.rate,x.days,'This card',pair?1:0)}</div>`
}
function breakEven(spray){
 const cost=spray.cost
 if(cost==null)return `<div class="economic"><h3>Cost unknown</h3><p>Add total product and labor cost to estimate what it would take to break even.</p>${link('editCost','Add a cost','edit')}</div>`
 if(cost===0)return `<div class="economic"><h3>Cost entered as C$0</h3><p>Include labor and materials if you want a break-even estimate.</p>${link('editCost','Review cost','edit')}</div>`
 return `<div class="economic">
 <div class="pair"><h3>Was it worth ${price(cost)}?</h3></div>
 <p id="covered" aria-live="polite">The spray would need to protect ${price(cost)} in crop margin to break even. Trap counts can’t tell us how much crop you saved.</p>
 <details id="estimate" ${demo?'open':''}><summary>Break-even estimate</summary>
 <label for="margin">Margin per saleable plant in C$</label>
 <input id="margin" type="number" min=".01" max="100000000" step=".01" inputmode="decimal" value="${demo?'4':''}" placeholder="e.g. 4">
 <p class="mininote">Sale price minus variable costs, excluding this spray.</p>
 <div id="whatIf" hidden>
 <label for="protected">What if the spray protected this many plants?</label>
 <input id="protected" type="number" inputmode="numeric" min="0" max="100000" step="1" placeholder="Optional">
 </div>
 <p class="mininote">${demo?'Fictional example. ':''}Estimates clear when you leave this review.</p></details>
 <p id="scenario" class="scenario" aria-live="polite" hidden></p></div>`
}
function updateEstimate(cost){
 const value=$('#margin'),assumed=$('#protected'),scenario=$('#scenario'),strip=$('#costJump')
 if(!value)return
 const fallback=$('#covered').textContent
 if(lastEstimate?.id===active.id&&lastEstimate.demo===demo){
  value.value=lastEstimate.margin;assumed.value=lastEstimate.assumed;$('#estimate').open=lastEstimate.open
 }
 function update(){
  lastEstimate={id:active.id,demo,margin:value.value,assumed:assumed.value,open:$('#estimate').open}
  const n=value.valueAsNumber
  const marginCents=Math.round(n*100),costCents=Math.round(cost*100)
  const valid=value.validity.valid&&Number.isFinite(n)&&marginCents>0
  const plants=valid?Math.ceil(costCents/marginCents):null
  // Keep cents exact even when exploring a very large planting.
  const maxPlants=valid?Math.min(1e10,Math.floor(2**50/marginCents)):1e10
  assumed.max=String(maxPlants)
  const units=plants===1?'plant':'plants'
  $('#covered').textContent=!value.value&&!value.validity.badInput?fallback:!valid?'Enter a positive margin in dollars and cents.':
   `At ${price(n)} per plant, the spray would need to protect ${plants.toLocaleString('en-CA')} saleable ${units} to cover its cost. The count can’t tell us how many it saved.`
  if(strip)$('span',strip).textContent=price(cost)+' spent · '+(valid?`${plants.toLocaleString('en-CA')} ${units} to break even`:'Check break-even')
  $('#whatIf').hidden=!valid
  scenario.hidden=!valid||(!assumed.value&&!assumed.validity.badInput)
  if(scenario.hidden){scenario.textContent='';return}
  const quantity=assumed.valueAsNumber
  const net=quantity*marginCents-costCents
  const offset=net===0?'exactly cover the cost':`leave you ${price(Math.abs(net)/100)} ${net>0?'above':'below'} break-even`
  scenario.textContent=assumed.validity.valid&&Number.isInteger(quantity)?
   `Protecting ${quantity.toLocaleString('en-CA')} ${quantity===1?'plant':'plants'} would ${offset}.`:`Enter a whole number from 0 to ${maxPlants.toLocaleString('en-CA')}.`
 }
 value.oninput=assumed.oninput=update
 $('#estimate').ontoggle=()=>{if(value.isConnected)update()}
 if(strip)strip.onclick=()=>{
  $('#estimate').open=true
  $('.economic').scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'})
  value.focus({preventScroll:true})
 }
 update()
}
function downloadMarks(scan,r){
 const im=new Image()
 im.onload=()=>{
  const c=document.createElement('canvas')
  const k=Math.min(2048/Math.max(im.naturalWidth,im.naturalHeight),1)
  c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k)
  const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height)
  ctx.strokeStyle='#15385d';ctx.lineWidth=3
  for(const [x,y] of scan.marks){ctx.beginPath();ctx.arc(c.width*x,c.height*y,Math.max(c.width,c.height)*.014,0,Math.PI*2);ctx.stroke()}
  c.toBlob(b=>{if(b)download((demo?'Demo-':'')+'Scoutleaf-'+r.to+'-marked.jpg',b,'image/jpeg');else toast('Image export failed.')},'image/jpeg',.95)
 }
 im.onerror=()=>toast('Image unavailable.');im.src=scan.photo
}
function result(r,scan=null,replace=false){
 draft=null
 active=r
 if(demo&&r.id==='after'&&!scan)scan=demoPhoto
 const history=journal()
 const latest=!demo&&history.find(v=>same(v.station,r.station))?.id===r.id
 const x=Evidence.review(r,history),canCompare=showPair(x),spray=r.spray
 const subtitle=canCompare?changeLabel(x):`${r.count} ${r.count===1?'whitefly':'whiteflies'}`
 const title=canCompare&&spray?x.title:canCompare?'Two cards compared':x.title
 const source=({import:'Imported count',camera:'Photo count checked',manual:'Hand count'})[r.source]||'Recorded count'
 const receipt=scan?`<div class="photoPiece">${marked(scan.photo,scan.marks)}<span>${esc(r.station)}</span></div>`:art('trap')
 const demonstration=demo?'<p class="noteSmall demoNote">Practice review with fictional history, plant checks and cost.</p>':''
 change('result',`<article class="report enter" data-status="${x.status}">
 <div class="pair toolbar">${!demo&&fromScreen==='round'?link('stations','Stations','back'):link('journal',demo?'Demo journal':'Journal','back')}
 <div class="tools">${button('edit','Edit entry','edit','subtle')}${button('saveNote','Save review','down','subtle')}</div></div>
 <div class="reportHeading">
 <div><p class="location">${esc(r.station)} <span>${date(r.to,true)}</span></p>
 <h1>${esc(title)}</h1><div class="metric">${line(subtitle)}</div>
 </div>${receipt}</div>
 ${spray?.cost>0?`<button id="costJump" class="subtle"><span></span>${ico('downArrow')}</button>`:''}
 <div class="reportGrid">
 <div class="results">
 <p class="finding">${esc(x.detail)}</p>
 ${comparison(x,r)}
 <div class="leafLine">${art('leaf')}<p><b>On the leaves</b><span>${leafName[r.leaf]}${['fewer','more','same'].includes(r.leaf)?' than last time'.replace(/^ than/,r.leaf==='same'?' as':' than'):''}</span></p>
 ${link('plants','Update')}</div>
 </div>
 <div class="conclusion">
 ${spray?`<div class="sprayLine"><div><b>${esc(spray.name||'Spray logged')}</b> <span>${date(spray.date,true)}</span></div><b>${spray.cost==null?'Cost unknown':price(spray.cost)}</b></div>${breakEven(spray)}`:`
 <div class="economic"><h3>${x.previous?'Was there a spray?':'Keep this starting point.'}</h3><p>${x.previous?'Add the spray date to check whether the timing fits.':'Come back with a new card from this spot. If you already sprayed, add the details and an earlier count.'}</p>${link('editCost','Add spray details','plus')}</div>`}
 <div class="next"><span class="hand">Next check</span><p>${esc(x.next)}</p></div>
 ${x.status==='timing'?button('dates','Review dates','edit','btn minor'):x.status==='missing'?button('baseline','Add earlier card','plus','btn minor'):x.status==='uncertain'?button('plants','Record plant check','leaf','btn minor'):''}
 ${latest&&['baseline','trend','support','zero'].includes(x.status)?link('nextCard','Add next card here','camera'):''}
 ${r.note?`<blockquote>${esc(r.note)}</blockquote>`:''}
 </div></div>
 <div class="reportFoot">
 <div class="reportSource"><p class="noteSmall">${esc(demo&&scan?.example?'Illustrative photo count':source)}${demo?'':local.session?' / Session only':' / Saved in this browser'}</p>${demonstration}
 ${scan?.marks?.length?link('saveImage','Download marked photo','down'):''}</div>
 <div class="actions">${demo?button('again','Try a real card','camera'):link('delete','Delete entry','trash')}${primary('journal',demo?'See demo journal':'Open journal','journal')}</div>
 </div></article>`,title,replace)
 if(spray)updateEstimate(spray.cost)
 const handlers={
  edit:()=>editEntry(r,scan),editCost:()=>editEntry(r,scan,'spray'),dates:()=>{editEntry(r,scan);$('#from').focus()},
  baseline:()=>{editEntry(r,scan);if(!$('#hasBefore').checked)$('#hasBefore').click();$('#oldCount').focus()},
  nextCard:()=>selectPhoto(true,file=>{
   currentStation=r.station
   openLens(file,null,()=>result(r,scan),data=>{fromScreen='journal';startEntry(data)})
  }),
  stations:()=>roundReview(),
  saveNote:()=>saveNote(r,x,title,subtitle),
  saveImage:()=>downloadMarks(scan,r),
  plants:()=>popup('What changed on the leaves?',`<p>Compare the same plants with the previous visit. Keep the leaf check separate from your card count.</p>
  <div class="picklist">${Object.entries(leafName).map(([key,label])=>`<button data-leaf="${key}">${label}${r.leaf===key?ico('check'):''}</button>`).join('')}</div>`,
  ()=>$$('[data-leaf]').forEach(b=>b.onclick=async()=>{
   const updated={...r,leaf:b.dataset.leaf}
   if(await saveRows([updated]))result(updated,scan,true)
  })),
  again:()=>selectPhoto(true,file=>{demo=false;demoPhoto=null;samples=[];beginPhoto(file)}),
  delete:()=>ask('Delete this card?','Other comparisons at this station may change. This can’t be undone.','Delete card',async()=>{
   if(await saveRows([],[r.id])){active=null;book();toast('Card removed.')}
  })
 }
 for(const [key,fn] of Object.entries(handlers))for(const b of $$(`[data-go="${key}"]`,main))b.onclick=fn
}
