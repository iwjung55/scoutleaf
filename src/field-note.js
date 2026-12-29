// A compact copy the grower can keep. Draw only the fields shown in the
// preview. Raw photographs, spray names and private notes never enter the PNG.
function noteData(r,x,title,subtitle,practice) {
 const cards=[]
 const add=(label,v,days,rate)=>cards.push({label,range:period(v),days,count:v.count,rate})
 if(showPair(x))add('Earlier card',x.previous,x.previousDays,x.previousRate)
 add('This card',r,x.days,x.rate)
 const spray=r.spray
 const cost=spray?.cost
 const margin=$('#margin')?.valueAsNumber
 const hasEstimate=cost>0&&$('#margin')?.validity.valid&&Number.isFinite(margin)&&margin>0
 const count=hasEstimate?Math.ceil(Math.round(cost*100)/Math.round(margin*100)):null
 const projected=$('#protected')
 const scenario=count!=null&&projected?.validity.valid&&!$('#scenario')?.hidden?$('#scenario').textContent:''
 return {
  practice,title,subtitle,station:r.station,date:date(r.to,true),cards,
  leaf:leafName[r.leaf]+(['fewer','same','more'].includes(r.leaf)?(r.leaf==='same'?' as last time':' than last time'):''),
  spray:spray?date(spray.date,true)+'   /   '+(cost==null?'Cost unknown':price(cost)):'No spray logged',
  estimate:count!=null?`${count.toLocaleString('en-CA')} saleable ${count===1?'plant':'plants'} at ${price(margin)} margin each`:null,
  scenario,caption:['timing','missing','uncertain'].includes(x.status)?x.detail:
   x.previous && [x.previous.to,r.from].includes(spray?.date)?'Confirm that the spray came after the first card came down and before the next went up.':x.next
 }
}
const noteTotal=v=>`${v.count.toLocaleString('en-CA')} ${v.count===1?'adult whitefly':'adult whiteflies'} in ${v.days} ${v.days===1?'day':'days'}`
const noteRate=rate=>decimal(rate).replace(/^\d+/,n=>Number(n).toLocaleString('en-CA'))
const noteCaveat='Trap counts alone cannot prove a spray worked or measure crop saved.'
async function noteCanvas(info) {
 const ink='#18372c', soft='#53625a', sienna='#9e4e28', line='#afbcaa', paper='#fbf7ea'
 const serif='Instrument',hand='Caveat',sans='"DM Sans"'
 const leaf=new Image()
 leaf.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(SKETCHES.leaf.replaceAll('currentColor',ink))
 await Promise.all([leaf.decode().catch(()=>{}), ...[serif,hand,sans].map(f=>document.fonts.load('32px '+f).catch(()=>{}))])
 const canvas=document.createElement('canvas')
 const s=1.25,w=960,left=53,right=w-left,wide=right-left
 // Measure a first pass to fit long location names, missing records and
 // hypothetical values without cutting off the bottom of the page.
 let c=canvas.getContext('2d')
 const font=(size,f=sans,weight=400)=>{c.font=`${weight} ${size}px ${f}`}
 function label(value,x,y,color=ink,align='left'){
  c.textAlign=align;c.fillStyle=color;c.fillText(value,x,y)
 }
 function lines(value,x,y,max,spacing,color){
  let row=''
  const next=()=>{label(row,x,y,color);y+=spacing;row=''}
  for(const word of value.split(/\s+/)){
   let both=row?row+' '+word:word
   if(row&&c.measureText(both).width>max){next();both=word}
   if(c.measureText(both).width<=max){row=both;continue}
   for(const ch of both){
    if(row&&c.measureText(row+ch).width>max)next()
    row+=ch
   }
  }
  if(row)next()
  return y
 }
 // Balance short paragraphs across two lines when a full line would
 // leave a trailing word. Longer notes still use the ordinary line wrapper.
 function paragraph(value,y,spacing,color){
  const width=c.measureText(value).width
  let limit=wide
  if(width>wide&&width<wide*2){
   const words=value.split(/\s+/)
   for(let i=1;i<words.length;i++){
    const first=c.measureText(words.slice(0,i).join(' ')).width
    const rest=c.measureText(words.slice(i).join(' ')).width
    limit=Math.min(limit,Math.max(first,rest)+1)
   }
  }
  return lines(value,left,y,limit,spacing,color)
 }
 function rule(y,color=line){
  c.beginPath();c.strokeStyle=color;c.lineWidth=1.5;c.moveTo(left,y);c.lineTo(right,y+.4);c.stroke()
 }
 function pencil(x,y,width,color){
  if(!width)return
  c.beginPath();c.lineCap='round';c.lineJoin='round';c.strokeStyle=color;c.lineWidth=3.6
  c.moveTo(x,y);c.bezierCurveTo(x+width*.32,y-4,x+width*.77,y+3,x+width,y-1)
  c.quadraticCurveTo(x+width*.42,y+6,x+1,y+2)
  c.moveTo(x+width*.08,y-2);c.quadraticCurveTo(x+width*.63,y-5,x+width*.93,y+1);c.stroke()
 }
 function paint(){
  c.fillStyle=paper;c.fillRect(0,0,960,canvas.height)
  c.save();c.translate(left,40);c.scale(1.26,1.26);c.strokeStyle=ink;c.lineCap='round';c.lineJoin='round'
  for(const p of $$('.brand path')){c.lineWidth=Number(p.getAttribute('stroke-width'))||1.4;c.stroke(new Path2D(p.getAttribute('d')))}
  c.restore()
  font(53,serif);label('Scoutleaf',left+58,83)
  font(25,sans,520)
  label(info.practice?'Demo   /   Fictional records':'Whitefly field note',right,77,info.practice?sienna:soft,'right')
  rule(110,ink)
  font(30,sans,550)
  let y=lines(info.station,left,167,wide-240,39,ink)
  font(27);label(info.date,right,167,soft,'right')
  y+=44
  const top=y
  font(76,serif)
  y=lines(info.title,left,y,wide-178,80,ink)
  if(leaf.naturalWidth)c.drawImage(leaf,right-181,top-54,187,134)
  font(52,hand)
  y=lines(info.subtitle,left,y-10,wide-141,52,sienna)
  rule(y);y+=62
  const max=Math.max(0,...info.cards.map(v=>v.rate||0))
  for (const v of info.cards){
   const color=v===info.cards.at(-1)?sienna:ink
   // Keep each rate and its unit on one baseline, above the bar it measures.
   font(35,sans,580);label(v.label,left,y)
   font(34,sans,500);label('per day',right,y,color,'right')
   const unitWidth=c.measureText('per day').width
   font(53,sans,620);label(noteRate(v.rate),right-unitWidth-13,y,color,'right')
   c.fillStyle='#dedfce';c.fillRect(left,y+23,wide,4)
   pencil(left,y+25,max&&v.rate?wide*v.rate/max:0,color)
   const total=noteTotal(v)
   font(30)
   const stacked=c.measureText(v.range).width+c.measureText(total).width+28>wide
   label(v.range,left,y+70,soft)
   label(total,stacked?left:right,y+(stacked?109:70),ink,stacked?'left':'right')
   y+=stacked?196:157
  }
  rule(y-21);y+=34
  for(const [k,v] of [['On the leaves',info.leaf],['Spray',info.spray]]){
   font(32);label(k,left,y,soft)
   font(32,sans,550);label(v,right,y,ink,'right')
   y+=52
  }
  rule(y-6)
  if(info.estimate){
   y+=56;font(49,serif);label('To break even',left,y)
   y+=51;font(34,sans,540);y=paragraph(info.estimate,y,42,ink)
   if(info.scenario){
    font(31);y=paragraph(info.scenario,y+4,39,sienna)
   }
   rule(y+4);y+=14
  }
  font(33);y=paragraph(info.caption,y+45,42,ink)
  font(34,sans,530);y=paragraph(noteCaveat,y+15,43,ink)
  return Math.ceil(y+29)
 }
 const height=paint()
 canvas.width=w*s;canvas.height=Math.ceil(height*s)
 c=canvas.getContext('2d');c.scale(s,s);paint()
 return canvas
}
function saveNote(r,x,title,subtitle) {
 const info=noteData(r,x,title,subtitle,demo)
 const name=(demo?'Demo-':'')+'Scoutleaf-'+r.to+'-review.png'
 popup('Save review',`<div class="noteSheet">
  <div class="notePreview" aria-live="polite"><p>Preparing the field note…</p></div>
  <div class="actions"><button class="btn primary" id="saveNote" type="button" disabled>${ico('down')}Save image</button>${link('print','Print full review','print')}</div>
  <p class="mininote">The image shows the location and figures above. Printing also includes field notes and any visible photo.</p>
 </div>`,root=>{
  const area=$('.notePreview',root),save=$('#saveNote',root)
  noteCanvas(info).then(canvas=>{
   if(!area.isConnected||!sheet.open)return
   canvas.setAttribute('role','img')
   canvas.setAttribute('aria-label',[info.practice?'Fictional records':'Whitefly field note',info.station,info.date,info.title,info.subtitle,
     ...info.cards.map(v=>`${v.label} ${v.range}, ${noteTotal(v)}, ${noteRate(v.rate).replace(/^</,'less than ')} per day`),
     info.leaf,info.spray,info.estimate,info.scenario,info.caption,noteCaveat
   ].filter(Boolean).map(s=>/[.!?]$/.test(s)?s:s+'.').join(' '))
   area.replaceChildren(canvas)
   canvas.toBlob(blob=>{
    if(!area.isConnected||!sheet.open)return
    if(!blob){area.textContent='Image unavailable. Use the full printout instead.';return}
    save.disabled=false
    save.onclick=()=>download(name,blob,'image/png')
   },'image/png')
  }).catch(()=>{area.textContent='Image unavailable. Use the full printout instead.'})
 })
}
