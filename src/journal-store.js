;(()=>{
 'use strict'
 const key='scoutleaf.whitefly.v1'
 const station=value=>value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
 // Match the CSV importer so a saved label can be imported again.
 const textLine=s=> typeof s==='string'&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s)&&
   (!s.trim()||!/^[\s\p{M}\p{Default_Ignorable_Code_Point}]+$/u.test(s))
 const validId=id=>textLine(id)&&id.trim().length>0
 const normalize=r=>({
   id:r.id,station:r.station.trim(),from:r.from,to:r.to,count:r.count,
   leaf:r.leaf||'none',note:r.note||'',confirmed:true,
   spray:r.spray?{date:r.spray.date,name:(r.spray.name||'').trim(),cost:r.spray.cost??null}:null,
   source:['camera','import','manual'].includes(r.source)?r.source:'manual'
 })
 function invalid(r) {
   const day=s=>typeof s==='string'&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)&&!s.startsWith('0000')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
   if(!r||!textLine(r.station)||!station(r.station)||r.station.length>80)return 'Give the station a short name, like House 3.'
   if(!day(r.from)||!day(r.to)||r.from>=r.to)return 'The card needs a start date before its collection date.'
   if(!Number.isSafeInteger(r.count)||r.count<0||r.count>1000000||(r.confirmed!==undefined&&r.confirmed!==true))return 'Check the whitefly count. Enter a whole number, including zero.'
   if(!['none','unsure','fewer','same','more'].includes(r.leaf))return 'Choose a plant observation.'
   if(r.note!=null&&(typeof r.note!=='string'||r.note.length>2000))return 'Keep notes under 2,000 characters.'
   if(r.spray!=null){
     const s=r.spray
     if(!day(s.date)||s.date>r.to)return 'Enter the date you sprayed, on or before collection.'
     if(!textLine(s.name??'')||(s.name||'').length>100)return 'Use a shorter spray name on one line.'
     if(s.cost!=null&&(!Number.isFinite(s.cost)||s.cost<0||s.cost>1e8||Math.round(s.cost*100)/100!==s.cost))return 'Enter a nonnegative cost in dollars and cents.'
   }
   return ''
 }
 function open(storage) {
   let values=[],snapshot=null,session=false
   if(!storage)session=true
   else{
     try{
       snapshot=storage.getItem(key)
       const raw=JSON.parse(snapshot??'[]')
       if(!Array.isArray(raw)||raw.some(v=>invalid(v)||!validId(v.id))||
          new Set(raw.map(v=>v.id)).size!==raw.length)throw Error()
       values=raw.map(normalize)
     }catch{session=true}
   }
   function assertCurrent(){
     if(session)return
     let saved
     try{saved=storage.getItem(key)}
     catch{throw Error('This browser could not read the journal. Check storage and try again.')}
     if(saved!==snapshot)throw Error('The journal changed in another tab. Reload this page and try again.')
   }
   // Serialize the whole read/check/write operation, including a backup's
   // trap list. Don't queue a second write against a potentially stale tab.
   // Plain HTTP phone previews may lack Web Locks. Keep the snapshot check.
   async function write(action){
     if(session||!globalThis.navigator?.locks)return action()
     return navigator.locks.request(key,{ifAvailable:true},async lock=>{
       if(!lock)throw Error('Another tab is saving. Try again in a moment.')
       // WebKit can grant the lock before it delivers the previous writer's
       // storage event. Give pending updates a frame before rechecking.
       await new Promise(done=>setTimeout(done,16))
       return action()
     })
   }
   function commit(changes,remove=[]){
     // Check local dates only on writes. Reading a journal after travel and
     // previewing a fictional card must work independently of the device clock.
     const now=new Date()
     const today=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
     const ids=new Set()
     for(const id of remove){
       if(!validId(id)||ids.has(id))throw Error('Check which entries to remove.')
       ids.add(id)
     }
     for(const r of changes){
       const problem=invalid(r)
       if(problem)throw Error(problem)
       if(r.to>today)throw Error('The collection date cannot be in the future.')
       if(!validId(r.id))throw Error('This check needs an ID.')
       if(ids.has(r.id))throw Error('This check appears more than once.')
       ids.add(r.id)
     }
     const next=values.filter(r=>!ids.has(r.id)).concat(changes.map(normalize))
     if(!session){
       const data=JSON.stringify(next)
       assertCurrent()
       try{storage.setItem(key,data)}catch{throw Error('This browser could not save the entry. Check your storage and try again.')}
       snapshot=data
     }
     values=next
     return !session
   }
   return {get rows(){return values.map(normalize)},session,commit,write,assertCurrent}
 }
 globalThis.JournalStore={key,station,invalid,open}
})()
