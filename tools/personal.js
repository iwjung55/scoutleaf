;(()=>{
 const get=id=>document.getElementById(id)
 const button=get('tryOwn'),panel=get('panel'),ref=get('reference'),choose=get('chooseOwn'),pick=get('uploadOwn')
 const result=get('myResult'), table=get('myRows'), summary=get('mySummary'), clear=get('clearOwn')
 const trials=[]
 let busy=false
 const valid=()=>/^\d+$/.test(ref.value.trim())&&Number(ref.value)<=1000000
 const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
 function ready(){
  ref.disabled=clear.disabled=busy
  choose.disabled=busy||!valid()
  choose.textContent=busy?'Checking…':'Choose photo'
 }
 button.onclick=()=>{
  panel.hidden=!panel.hidden
  button.setAttribute('aria-expanded',String(!panel.hidden))
  button.textContent=panel.hidden?'Test my cards':'Close test'
  if(!panel.hidden)panel.scrollIntoView({block:'start'})
 }
 ref.value='';pick.value=''
 ref.oninput=()=>{
  ready()
  result.textContent=ref.value&&!valid()?'Enter a whole number from 0 to 1,000,000.':''
 }
 choose.onclick=()=>{if(!busy&&valid())pick.click()}
 function update(){
  const auto=trials.filter(t=>t.scan!==null)
  const sum=auto.reduce((a,r)=>a+Math.abs(r.delta),0)
  const exact=auto.filter(r=>r.delta===0).length
  const manual=trials.length-auto.length
  const text=auto.length?`${exact} of ${auto.length} automatic ${auto.length===1?'count was':'counts were'} exact. Average absolute error ${number(sum/auto.length)}.`:'No automatic counts yet.'
  summary.textContent=text+(manual?` The score excludes ${manual} ${manual===1?'photo':'photos'} that needed a hand count.`:'')
  get('mine').hidden=!trials.length
 }
 pick.onchange=async()=>{
  const file=pick.files?.[0]
  pick.value=''
  if(!file||busy||!valid())return
  const hand=Number(ref.value)
  if(file.size>30*1024*1024||!/^image\/(jpeg|png|webp|heif|heic)$/i.test(file.type)){
   result.textContent='Choose a card photo under 30 MB. JPEG, PNG or WebP works best.'
   return
  }
  busy=true;ready();result.textContent='Checking the photo on this device…'
  let url
  try{
   const img=new Image()
   url=URL.createObjectURL(file);img.src=url
   await img.decode()
   const w=img.naturalWidth,h=img.naturalHeight
   if(Math.max(w,h)>4*Math.min(w,h)){
    result.textContent='Crop the photo to one whole card and try again.'
    return
   }
   const data=await Lens.scan(img,new AbortController().signal)
   const scan=data.manual?null:data.marks.length
   data.canvas.width=data.canvas.height=1
   const id=trials.length+1
   const delta=scan===null?null:scan-hand
   trials.push({id,hand,scan,delta})
   const row=table.insertRow(0)
   for(const cell of [id,hand,scan??'Manual',delta==null?'—':delta>0?'+'+delta:delta])row.insertCell().textContent=cell
   result.textContent=scan===null?`Photo ${id} needs a manual count. ${data.warning}`:
    `Photo ${id} · ${scan} suggested, ${hand} by hand. `+(delta===0?'The totals match. Individual circles can still be wrong.':`${Math.abs(delta)} ${delta>0?'above':'below'} your count.`)+(data.warning?' '+data.warning:'')
   ref.value=''
   update()
  }catch{
   result.textContent='Couldn’t read this photo. Try a JPEG or PNG. Your results are unchanged.'
  }finally{
   if(url)URL.revokeObjectURL(url)
   busy=false;ready()
  }
 }
 get('saveOwn').onclick=()=>{
  if(!trials.length)return
  const lines=['photo,hand_count,automatic_count,signed_error,absolute_error',...trials.map(({id,hand,scan,delta})=>[id,hand,scan,delta,delta===null?'':Math.abs(delta)].join(','))]
  const a=document.createElement('a')
  const href=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  a.href=href;a.download='Scoutleaf-count-check.csv'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(href),30000)
 }
 clear.onclick=()=>{
  if(busy)return
  trials.length=0
  ref.value='';pick.value=''
  table.replaceChildren()
  result.textContent='Results cleared.'
  ready();update()
 }
 ready()
})()
