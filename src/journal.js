const rosterKey='scoutleaf.stations.v1'
let mockRoster=['House 3 / B4','House 3 / C2'],temporaryRoster=[]
function expected(){
 if(demo)return mockRoster
 if(local.session)return temporaryRoster
 try{
  const data=JSON.parse(localStorage.getItem(rosterKey)||'[]')
  return Array.isArray(data)&&data.every(v=>typeof v==='string')?data:[]
 }catch{return []}
}
function editRoster(){
 const stations=expected()
 popup('Trap locations',`<p>Enter one location per line, even for traps you haven’t checked. The review will show gaps in this list. Existing journal entries stay intact.</p>
 <form id="rosterForm"><textarea aria-label="Expected stations" id="locations" placeholder="House 3 / B4&#10;House 3 / C2" rows="6" maxlength="81000">${esc(stations.join('\n'))}</textarea>
 <p class="fieldError" role="alert"></p>
 <div class="actions"><button type="submit" class="btn primary">Save locations</button>${button('close','Cancel')}</div></form>`,()=>{
  $('#rosterForm').onsubmit=async e=>{
   e.preventDefault()
   const raw=$('#locations').value.split('\n').map(s=>s.trim()).filter(Boolean)
   const values=[...new Map(raw.map(s=>[JournalStore.station(s),s])).values()]
   if(values.length>1000||values.some(s=>s.length>80||/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s)||/^[\s\p{M}\p{Default_Ignorable_Code_Point}]+$/u.test(s))){
    $('.fieldError',sheet).textContent='Enter up to 1,000 visible location names, each 80 characters or less.';return
   }
   if(demo)mockRoster=values
   else if(local.session)temporaryRoster=values
   else try{
    if(!await writeJournal(()=>{
     if(JSON.stringify(expected())!==JSON.stringify(stations))throw Error()
     localStorage.setItem(rosterKey,JSON.stringify(values))
    }))return
   }catch{$('.fieldError',sheet).textContent='Couldn’t save the locations. Check storage or reopen the list.';return}
   sheet.close();roundReview(true)
  }
 })
}
function viewRecord(id){
 const r=journal().find(r=>r.id===id)
 if(r)result(r)
}
let reviewSpan=7
function roundCapture(station){
 popup('Add a card',`<p>For <strong>${esc(station)}</strong></p>
 <div class="actions">
 ${keyPhoto()?primary('roundCamera','Take a photo')+button('roundFile','Choose photo','image'):primary('roundFile','Add trap photo')}
 ${link('roundManual','Enter a count','edit')}</div>`,()=>{
  function start(file){
   fromScreen='round'
   currentStation=station
   draft=null
   if(file)openLens(file,null,()=>roundReview(),data=>startEntry(data))
   else startEntry()
  }
  const pick=take=>{sheet.close();selectPhoto(take,start)}
  const camera=$('[data-go=roundCamera]',sheet)
  if(camera)camera.onclick=()=>pick(true)
  $('[data-go=roundFile]',sheet).onclick=()=>pick(false)
  $('[data-go=roundManual]',sheet).onclick=()=>{sheet.close();start()}
 })
}
function roundReview(replace=false){
 change('round','','Station review',replace)
 dispose=Round.mount(main,{
  records:journal(),roster:expected(),asOf:demo?'2026-09-16':today(),demo,
  onBack:()=>book(),onSelect:id=>{fromScreen='round';viewRecord(id)},onRoster:editRoster,
  onAdd:roundCapture,initialSpan:reviewSpan,onRange:n=>{reviewSpan=n}
 })
}
function book(replace=false){
 fromScreen='journal'
 draft=null
 const data=journal()
 const {results,stations:stationCount}=Evidence.reviews(data)
 const stats=data.map(r=>({r,x:results.get(r)}))
 const needs=x=>['missing','timing','uncertain','concern','mixed'].includes(x.status)
 const flags=stats.filter(v=>needs(v.x)).length
 if(!flags)showNeeds=false
 const actions=demo?button('redo','Restart demo','replay'):photoCTA()
 const intro=demo?'Practice entries are separate from your saved cards.':'This browser keeps your records. Photos stay out of the journal.'
 change('journal',`<div class="journal enter">
 <div class="toolbar pair">${demo?link('exit','Leave demo','back'):'<button class="subtle journalHome" type="button" aria-label="Back to camera" data-go="home">'+ico('back')+'<span>Back to camera</span></button>'}
 <div class="tools fileTools">${demo?'':link('backup','Backup','journal')+link('import','Import CSV','upload')}${data.length?link('export','Export CSV','down'):''}</div></div>
 <div class="journalIntro"><div><h1>${demo?'Demo journal':'Field journal'}</h1>
 <p>${esc(intro)}</p></div>${data.length?`<div class="actions">${actions}${demo?'':link('manual','Enter count','edit')}</div>`:''}</div>
 ${data.length?`<div class="journalTools${stationCount===1&&data.length<=4&&!flags?' singleLine':''}">
 <div class="tools"><button id="allCards" aria-pressed="${!showNeeds}">All cards (${data.length})</button>${flags?`<button id="needs" aria-pressed="${showNeeds}">To review (${flags})</button>`:''}</div>
 <div class="tools">${stationCount>1||data.length>4?`<input type="search" id="filter" placeholder="Find a trap" aria-label="Search locations" value="${esc(query)}">`:''}${button('round','Station review','grid','subtle')}</div>
 </div>
 <div id="entries"></div>
 <div class="moreCards"><button id="showMore" class="subtle" hidden>Show more cards</button></div>
 <div class="pair ledgerFoot"><span class="caption">${stationCount} ${stationCount===1?'location':'locations'}</span>${link('round','Check for missing cards','pin')}</div>`:
 `<div class="empty">${art('trap')}<h2>${demo?'The sample journal is empty.':'Your first card goes here.'}</h2>
 <p>${demo?'Restart to try a second comparison.':'Start with a fresh yellow card or bring in your own counts. Each new check at the same spot builds on the last.'}</p>
 <div class="actions">${actions}${demo?'':button('sample','Try the demo','play')}</div>
 ${demo?'':`<div class="tools">${link('manual','Enter count','edit')}${link('round','Set up trap locations','pin')}</div>`}</div>`}
 </div>`,'Field journal',replace)
 const entries=$('#entries')
 let limit=30
 function show(more=false){
  if(!entries)return
  if(more!==true)limit=30
  const start=more===true?limit:0
  if(more===true)limit+=30
  if(!$('#filter'))query=''
  const rows=stats.filter(({r,x})=>(!showNeeds||needs(x))&&JournalStore.station(r.station).includes(JournalStore.station(query)))
  $('#allCards').setAttribute('aria-pressed',!showNeeds)
  $('#needs')?.setAttribute('aria-pressed',showNeeds)
  const visible=rows.slice(start,limit)
  const html=rows.length?visible.map(({r,x},i)=>`<button class="entry" style="--i:${Math.min(6,i)}" data-record="${esc(r.id)}">
  ${art(r.spray?'leaf':'trap')}
  <span class="stationName">${esc(r.station)}<small>${date(r.to,true)}</small></span>
  <span class="entryCount">${r.count} ${r.count===1?'whitefly':'whiteflies'}<small>${esc(decimal(x.rate))} per day</small></span>
  <span class="entryTitle ${needs(x)?'flag':''}">${esc(x.title)}<small>${r.spray?'Sprayed '+date(r.spray.date,true):'No spray logged'}</small></span>
  ${ico('right')}</button>`).join(''):'<p class="noResults">No cards match this search.</p>'
  if(start===0)entries.innerHTML=html
  else{
   entries.insertAdjacentHTML('beforeend',html)
   entries.children[start]?.focus({preventScroll:true})
   entries.children[start]?.scrollIntoView({block:'nearest'})
  }
  $('#showMore').hidden=rows.length<=limit
  $('#showMore').textContent='Show '+Math.min(30,Math.max(0,rows.length-limit))+' more'
 }
 if(entries){
  $('#showMore').onclick=()=>show(true)
  entries.onclick=e=>{const b=e.target.closest('[data-record]');if(b)viewRecord(b.dataset.record)}
  $('#allCards').onclick=()=>{showNeeds=false;show()}
  if($('#needs'))$('#needs').onclick=()=>{showNeeds=true;show()}
  if($('#filter'))$('#filter').oninput=e=>{query=e.target.value;show()}
  show()
 }
 const handlers={
  export:()=>{
   try{if(!demo)local.assertCurrent()}
   catch(e){popup('Export unavailable',`<p>${esc(e.message)}</p>${button('close','Close')}`);return}
   download((demo?'Demo-':'')+'Scoutleaf-'+today()+'.csv',Ledger.csv(data))
  },
  backup:()=>JournalBackup.open(),import:()=>importDialog(),round:()=>{reviewSpan=7;roundReview()},redo:()=>{demo=false;startDemo()}
 }
 for(const [id,fn] of Object.entries(handlers))for(const b of $$(`[data-go="${id}"]`,main))b.onclick=fn
}
function importDialog(kind='cards'){
 const sprays=kind==='sprays'
 const header=sprays?'station,date,name,cost':Ledger.csv([]).trim()
 popup('Import records',`<div class="choices">
 <label><input type="radio" name="kind" value="cards" ${sprays?'':'checked'}><span>Card counts</span></label>
 <label><input type="radio" name="kind" value="sprays" ${sprays?'checked':''}><span>Spray log</span></label>
 </div><div class="importHelp">
 <p>${sprays?'Import cards first. Each spray must match one gap between two cards at the same station. Ambiguous entries stay out.':'One row per fresh card. Include the station, date hung, date collected and confirmed adult whitefly count.'}</p>
 <code>${header}</code>
 <p class="mininote">Use YYYY-MM-DD dates and Canadian dollars. ${sprays?'Name and cost are optional.':'Leaf values can be fewer, same, more, unsure or none.'} Use only the listed columns. Up to 1,000 rows.</p>
 <input type="file" accept=".csv,text/csv" id="csvSource" hidden>
 <div class="actions"><button class="btn primary" id="chooseCsv">${ico('upload')}Choose CSV</button>
 <button class="subtle" id="template">${ico('down')}Blank template</button></div>
 <p class="fieldError" role="alert"></p></div>`,()=>{
  for(const radio of $$('[name=kind]',sheet))radio.onchange=()=>importDialog(radio.value)
  $('#template').onclick=()=>download('Scoutleaf-'+kind+'.csv',header+'\r\n')
  $('#chooseCsv').onclick=()=>$('#csvSource').click()
  $('#csvSource').onchange=async e=>{
   const file=e.target.files[0],field=e.target
   if(!file)return
   const err=$('.fieldError',sheet)
   if(file.size>3500000){err.textContent='Choose a CSV under 3.5 MB.';return}
   try{
    const text=await file.text()
    if(!field.isConnected||!sheet.open)return
    const prepared=Reconcile.preview(text,kind,journal(),today())
    previewImport(prepared,kind)
   }catch{err.textContent='Couldn’t read that CSV. Check the file and try again.'}
  }
 })
}
function previewImport({changes,errors,skipped},kind){
 const messages=(list,heading)=>list.length?`<p><strong>${heading}</strong></p><ul>${list.slice(0,25).map(msg=>`<li>${esc(msg)}</li>`).join('')}</ul>${list.length>25?`<p>And ${list.length-25} more</p>`:''}`:''
 const ok=changes.length>0&&!errors.length
 popup(errors.length?'Check the file':ok?'Review changes':'Nothing to add',`
 <div class="previewLog">
 ${messages(errors,'Fix these rows before importing. No changes were made.')}
 ${messages(skipped,`${skipped.length} skipped`)}
 ${ok?`<p>${changes.length} ${kind==='cards'?(changes.length===1?'new card entry':'new card entries'):(changes.length===1?'spray match':'spray matches')} ready. Check the details before saving.</p>
 <ul>${changes.map(({record:r,reason})=>`<li>${esc(reason)} <span>${r.count} counted${r.spray?' / '+esc(r.spray.name||'Spray')+' '+date(r.spray.date,true)+(r.spray.cost==null?'':' / '+price(r.spray.cost)):''}</span></li>`).join('')}</ul>`:''}
 </div>
 <div class="actions">${ok?primary('commit','Confirm import','check'):button('retry','Choose another file')}${button('close','Cancel')}</div>`,()=>{
 if(!ok){$('[data-go=retry]').onclick=()=>importDialog(kind);return}
 $('[data-go=commit]').onclick=async()=>{
  const add=changes.map(({record})=>({...record,id:record.id||uid(),source:record.source||'import',confirmed:true}))
  if(await saveRows(add)){
   query='';showNeeds=false;book(true)
   toast(`${add.length} ${add.length===1?'entry':'entries'} ${local.session?'imported for this session':'saved'}.`)
  }
 }
 })
}
function guide(){
 popup('Field guide',`<div class="dialogText">
 <p>Scoutleaf checks adult whiteflies on yellow sticky cards. ${demo?'The trial uses a real card photo with fictional history.':'Try the demo with a real photo and fictional history, or use your own card.'}</p>
 <h3>1. Photograph a fresh card</h3>
 <p>Write down when you hung it. At collection, fill the frame with one side in even light. Keep the camera square and avoid glare. Compare the same side, size and location each time.</p>
 <h3>2. Check the marks</h3>
 <p>If the card is small in the frame, choose Crop to card. Keep the whole card inside the corners and rescan. Choose Review in sections to move across the whole card. Tap a circle to remove it, or tap a missed whitefly. Glare and debris can fool the model. If a photo is poor, retake it or enter a count by hand.</p>
 <h3>3. Compare the cards</h3>
 <p>Each entry covers one fresh card. For a spray comparison, use one card that came down before the spray and a fresh one hung afterward. Record the spray date, cost and what changed on the same plants. Log other changes in your notes.</p>
 <details><summary>How to read the review</summary><p>Whiteflies per day equals the catch divided by days on the card. If a spray shares a date with a card change, check which came first. Overlapping treatments, beneficial insects and conditions can affect the result.</p><p>Adult catches can drop while immature whiteflies remain on plants. These records cannot establish cause, financial return or a need for pesticide use. <a href="https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/monitoring-with-sticky-traps/" rel="noopener noreferrer" target="_blank">UC IPM monitoring guide</a></p></details>
 <details><summary>Photo accuracy and privacy</summary><p>The demo photo was used in training. On 74 other photos from that collection, Scoutleaf came within two whiteflies on 57 in Chromium. It added marks to 11 of 31 photos with no labeled whiteflies.</p><p>On <a href="https://zenodo.org/records/7801239" rel="noopener noreferrer" target="_blank">28 photos from a second collection</a>, only 3 came within two. Crowded cards can be badly undercounted. Check each section or enter a hand count. Phone results can differ.</p><p>Photos are processed in this tab. Save the marked image yourself before leaving the review if you need it. Only records and trap locations are stored in this browser. Choose Backup in the field journal to save all entries and locations before changing devices or clearing site data.</p><p>Sample photo from the <a href="https://github.com/md-121/yellow-sticky-traps-dataset" target="_blank" rel="noopener noreferrer">yellow sticky trap dataset</a> by Deserno and Briassouli, based on Nieuwenhuizen et al. CC0.</p></details>
 ${!__OFFLINE__?`<details><summary>More field tools</summary><p>The previous <a href="./archive/Scoutleaf.html" target="_blank" rel="noopener">Scoutleaf notebook</a> includes green cover and soil texture. It keeps a separate journal.</p><a href="./offline/Scoutleaf.html" download>Download this offline spray notebook</a></details>`:''}
 </div>
 <div class="actions">${mode==='home'?photoCTA()+button('sample','Try the demo'):primary('close','Back to my check','check')}</div>`)
}
