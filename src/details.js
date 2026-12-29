function baseRecord(station){
 return {id:uid(),station,from:'',to:today(),count:null,confirmed:true,source:'manual',leaf:'none',spray:null,note:''}
}
function startEntry(scan){
 const station=currentStation||journal()[0]?.station||expected()[0]||'Trap 1'
 const card=baseRecord(station)
 if(scan){card.count=scan.count;card.source=scan.manual?'manual':'camera'}
 draft={card,scan,original:null,earlier:null}
 entry()
}
function editEntry(record,scan,focus){
 draft={card:structuredClone(record),original:record,scan,originalScan:scan,earlier:null}
 if(focus==='spray')draft.card.spray??={date:'',name:'',cost:null}
 entry()
 if(focus==='leaf')$('#plantGroup')?.scrollIntoView({block:'center'})
 if(focus==='spray')$('#sprayed')?.focus()
}
const dateInput=(id,title,value,max,required=true)=>`<label class="field">${title}<input id="${id}" type="date" max="${max}" min="0001-01-01" value="${esc(value)}" ${required?'required':''}></label>`
const numInput=(id,title,value)=>`<label class="field">${title}<input id="${id}" type="number" min="0" max="1000000" step="1" placeholder="0" value="${esc(value)}" required inputmode="numeric"></label>`
function entry(replace=false){
 const {card:r,scan,original}=draft
 const max=demo?'2026-09-30':today()
 const previousList=journal().filter(v=>v.id!==r.id)
 const spots=Array.from(new Set([...previousList.map(v=>v.station),...expected()]))
 const label=original?'Edit this check':scan?'One last check':'Log a card'
 change('details',`<div class="editPage enter">
 <button id="editBack" class="subtle">${ico('back')}${original?'Back to review':scan?'Back to photo':'Back'}</button>
 <div class="editGrid">
 <div class="specTitle">
 <div><h1>${label}</h1>
 <p>${scan?`${scan.count} ${scan.count===1?'whitefly':'whiteflies'} confirmed. `:''}Use one fresh card per check, in the same spot.</p></div>
 ${scan?`<div class="miniPrint">${marked(scan.photo,scan.marks)}<button id="adjustMarks" type="button" class="subtle">${ico('edit')}Review marks</button></div>`:art('trap')}
 </div>
 <form id="fields" autocomplete="off">
 <div class="fieldSet ${scan?'':'columns'}">
 <label class="field">Trap location<input id="station" required maxlength="80" value="${esc(r.station)}" list="spots" placeholder="House 3 / B4" autocapitalize="words"></label>
 <datalist id="spots">${spots.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist>
 ${scan?'':numInput('count','Adult whiteflies',r.count)}</div>
 <div id="timeHelp" class="mininote"></div>
 <div class="fieldSet columns">${dateInput('from','Card hung',r.from,max)}${dateInput('to','Collected',r.to,max)}</div>
 <div class="shortcuts" id="times">
 <button type="button" data-days="7">7 days</button><button type="button" data-days="14">14 days</button>
 <button type="button" id="last" hidden>Since last check</button></div>
 <label class="toggle"><input type="checkbox" id="hasSpray" ${r.spray?'checked':''}>Compare with a spray</label>
 <section id="chemical" class="toggleContent">
 <div class="fieldSet columns">${dateInput('sprayed','Spray date',r.spray?.date,max)}
 <label class="field">Cost in C$ <small>optional</small><input id="cost" type="number" min="0" step=".01" max="100000000" inputmode="decimal" placeholder="Total spent" value="${esc(r.spray?.cost)}"></label>
 </div>
 <div class="shortcuts"><button id="changed" type="button">When I changed cards</button></div>
 <label class="field">Product or reference <small>optional</small><input id="product" maxlength="100" value="${esc(r.spray?.name)}" placeholder="e.g. Spray log 18"></label>
 <div id="prevIntro" class="mininote"></div>
 </section>
 <div id="earlierArea">
 <label class="toggle"><input type="checkbox" id="hasBefore" ${draft.earlier?'checked':''}>Add an earlier card from this spot</label>
 <section class="toggleContent" id="earlier">
 <div class="fieldSet columns">${numInput('oldCount','Earlier count',draft.earlier?.count)}
 <button type="button" id="oldPhoto" class="btn minor">${ico('image')}${draft.beforeScan?'Change photo':'Count a photo'}</button></div>
 ${draft.beforeScan?`<div class="oldCheck">
  <button type="button" id="inspectEarlier">${marked(draft.beforeScan.photo,draft.beforeScan.marks,'Earlier card')}Review earlier photo</button>
  <button type="button" id="clearEarlier" class="subtle">Use hand count</button></div>`:''}
 <p id="duplicatePhoto" class="fieldError" role="alert"></p>
 <div class="fieldSet columns">${dateInput('oldFrom','Hung',draft.earlier?.from,max)}${dateInput('oldTo','Collected',draft.earlier?.to,max)}</div>
 <div class="shortcuts"><button id="weekBefore" type="button">Previous 7 days</button></div>
 </section>
 </div>
 <fieldset id="plantGroup"><legend>Whiteflies on the leaves</legend>
 <p class="mininote">Compared with your last check of the same plants.</p>
 <div class="choices">${['fewer','same','more','unsure','none'].map(v=>`<label><input type="radio" name="leaf" value="${v}" ${r.leaf===v?'checked':''}><span>${leafName[v]}</span></label>`).join('')}</div></fieldset>
 <details class="notebox" ${r.note?'open':''}><summary>Field notes</summary>
 <textarea id="notes" rows="2" maxlength="2000" aria-label="Field notes" placeholder="Other changes, beneficial releases or follow-ups">${esc(r.note)}</textarea></details>
 <p role="alert" class="fieldError" id="entryError"></p>
 <button type="submit" class="btn primary" id="submitEntry">${original?'Save changes':'Save & see review'}${ico('arrow')}</button>
 <p class="mininote">${demo?'Practice entries clear when you leave the demo.':'Counts and notes stay in this browser. Photos aren’t saved.'}</p>
 </form></div></div>`,label,replace)
 const val=id=>$('#'+id).value
 const num=id=>val(id)===''?null:Number(val(id))
 function visible(group,state){
  const box=$(group)
  box.hidden=!state
  for(const v of $$('input,button',box))v.disabled=!state
 }
 function sync(){
  const from=val('from'),to=val('to')
  const candidates=previousList.filter(c=>same(c.station,val('station'))&&(!to||c.to<=to))
  const prior=candidates[0]
  const compare=$('#hasSpray').checked
  visible('#chemical',compare)
  $('#changed').disabled=!from||!compare
  $('#timeHelp').textContent=prior?`Last card collected ${date(prior.to,true)}. ${prior.count} counted.`:''
  $('#last').hidden=!prior||!to||prior.to>=to
  $('#earlierArea').hidden=Boolean(prior)&&!$('#hasBefore').checked
  visible('#earlier',$('#hasBefore').checked)
  $('#duplicatePhoto').textContent=scan?.photo&&scan.photo===draft.beforeScan?.photo?'This is the same image as the current card. Choose a photo of the earlier card or enter its count by hand.':''
  $('#prevIntro').textContent=from&&val('sprayed')>from?'This card was hanging during the spray. You can save it, but it can’t show a clear before and after.':prior?'The spray should fall between the old and new cards.':'You’ll need a card from before the spray for a comparison.'
  for(const b of $$('[data-days]'))b.setAttribute('aria-pressed',String(Boolean(to)&&from===plus(to,-Number(b.dataset.days))))
  $('#last').onclick=()=>{$('#from').value=prior.to;sync()}
 }
 // Date shortcuts update fields without firing input events.
 const edited=()=>$$('#fields input,#fields textarea').some(field=>
  field.matches('[type=radio],[type=checkbox]')?field.checked!==field.defaultChecked:
   field.validity.badInput||field.value!==field.defaultValue)
 draft.hasChanges=()=>draft.edited||draft.beforeScan||scan!==draft.originalScan||edited()
 function collect(){
  draft.edited=Boolean(draft.hasChanges())
  const s=$('#hasSpray').checked?{name:val('product').trim(),date:val('sprayed'),cost:num('cost')}:null
  if(!$('#hasBefore').checked)draft.beforeScan=null
  Object.assign(r,{station:val('station').trim(),count:scan?scan.count:num('count'),from:val('from'),to:val('to'),leaf:$('input[name=leaf]:checked').value,note:val('notes'),spray:s})
  if(original&&!scan&&r.count!==original.count)r.source='manual'
  draft.earlier=$('#hasBefore').checked?{...baseRecord(r.station),from:val('oldFrom'),to:val('oldTo'),count:num('oldCount'),source:draft.earlier?.source==='camera'&&num('oldCount')===draft.earlier.count?'camera':'manual'}:null
 }
 function clearError(){
  const el=$('#entryError')
  el.textContent=''
  for(const field of $$('#fields [aria-describedby=entryError]')){
   field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby')
  }
  $('#submitEntry').before(el)
 }
 function error(s,id='from'){
  clearError()
  const el=$('#entryError'),field=$('#'+id)
  field.setAttribute('aria-invalid','true')
  field.setAttribute('aria-describedby',el.id)
  const row=field.closest('.fieldSet')||field.closest('label')||field
  row.after(el);el.textContent=s
  field.focus({preventScroll:true});field.scrollIntoView({block:'center'})
 }
 for(const b of $$('[data-days]'))b.onclick=()=>{
  if(!val('to'))$('#to').value=max
  $('#from').value=plus(val('to'),-Number(b.dataset.days));sync()
 }
 $('#changed').onclick=()=>{$('#sprayed').value=val('from');sync()}
 $('#weekBefore').onclick=()=>{
  const until=[val('from'),$('#hasSpray').checked&&val('sprayed')].filter(Boolean).sort()[0]
  if(!until)return error('Set the current card or spray date first.')
  $('#oldFrom').value=plus(until,-7);$('#oldTo').value=until
 }
 $('#fields').oninput=e=>{
  if($('#entryError').textContent)clearError()
  if(e.target.matches('#from,#to,#station,#hasSpray,#hasBefore,#sprayed'))sync()
 }
 if(draft.beforeScan){
  $('#oldCount').readOnly=true
  $('#inspectEarlier').onclick=()=>{collect();revisitPhoto('earlier')}
  $('#clearEarlier').onclick=()=>{
   collect();draft.beforeScan=null;draft.earlier.count=null;draft.earlier.source='manual'
   entry(true);$('#oldCount').focus()
  }
 }
 $('#oldPhoto').onclick=()=>{
  selectPhoto(false,file=>{
   collect()
   openLens(file,null,()=>entry(),confirmEarlier,'earlier')
  })
 }
 draft.collect=collect
 const reviewAgain=()=>{collect();revisitPhoto('current')}
 $('#editBack').onclick=()=>original?result(original,draft.originalScan):scan?reviewAgain():returnToStart()
 if(scan)$('#adjustMarks').onclick=reviewAgain
 $('#fields').onsubmit=async e=> {
  e.preventDefault()
  collect()
  if(draft.earlier&&$('#duplicatePhoto').textContent){
   const earlier=$('#oldPhoto')
   earlier.setAttribute('aria-describedby','duplicatePhoto')
   earlier.focus({preventScroll:true});earlier.scrollIntoView({block:'center'})
   return
  }
  const entries=draft.earlier?[draft.earlier,r]:[r]
  for(const item of entries){
   const problem=JournalStore.invalid(item)
   const first=item===draft.earlier?'oldFrom':'from'
   if(problem){
    const field=/station/.test(problem)?'station':/spray name/.test(problem)?'product':/sprayed/.test(problem)?'sprayed':
     /cost/.test(problem)?'cost':/count/.test(problem)?(item===draft.earlier?'oldCount':'count'):first
    return error(problem,field)
   }
   if(item.to>max)return error('Use a collection date no later than today.')
   const conflict=previousList.find(x=>same(x.station,item.station)&&x.from<item.to&&x.to>item.from)
   if(conflict)return error(`This overlaps the card from ${period(conflict)}. Check the dates or use a different trap location.`,first)
  }
  if(draft.earlier&&draft.earlier.to>r.from)return error('The earlier card must end before this fresh card starts.','oldTo')
  if(!await saveRows(entries))return
  draft=null
  if(demo&&r.id==='after')demoPhoto=scan
  if(!demo)currentStation=r.station
  result(r,scan)
 }
 sync()
}
