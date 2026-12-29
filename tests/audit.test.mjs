import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const file=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const load=name=>JSON.parse(file(name))
const summary=load('docs/accuracy.json'), splits=load('crops/audit-splits.json')
const groups={unseen:'fresh',tail:'fresh',related:'related',test:'repeat',extra:'repeat'}
const engines=['chromium','webkit']
// Every field before "warning" is either a number, Boolean or a plain identifier.
// A warning can have commas. Leave the remaining free text to a CSV reader.
function table(fileName){
 const [header,...lines]=file('docs/'+fileName).trim().split(/\r?\n/)
 const fields=header.split(',').slice(0,14)
 assert.equal(fields.at(-1),'missed')
 return lines.map(line=>{
  const values=line.split(',',14)
  const r=Object.fromEntries(fields.map((k,i)=>[k,values[i]]))
  assert.ok(engines.includes(r.engine))
  assert.ok(['True','False'].includes(r.automatic))
  r.automatic=r.automatic==='True'
  for(const field of ['labels','marks','signed_error','absolute_error','matched','extra','missed']){
   assert.match(r[field],/^(?:-?\d+)?$/)
   r[field]=r[field]===''?null:Number(r[field])
  }
  return r
 })
}
const cards=table('accuracy.csv'), changes=table('conditions.csv')
test('The browser audit keeps the training and evaluation photos separate',()=>{
 const train=load('crops/expanded.json').train
 assert.deepEqual(new Set(splits.train),new Set(train))
 assert.ok(train.includes(1241))
 const blocks=new Set(train.map(x=>Math.floor(x/10)))
 assert.equal(train.length,56)
 const seen=new Set(train)
 for(const split in groups)for(const id of splits[split]){
  assert.equal(blocks.has(Math.floor(id/10)),split==='related')
  assert.ok(!seen.has(id))
  seen.add(id)
 }
 assert.equal(seen.size,284)
 assert.equal(cards.length,512)
 assert.equal(new Set(cards.map(r=>r.photo)).size,256)
 for(const engine of engines){
  const orig=cards.filter(r=>r.engine===engine)
  assert.equal(new Set(orig.map(r=>r.photo)).size,256)
  for(const row of orig){
   assert.equal(row.mode,'original')
   if(row.group==='external'){
    assert.match(row.photo,/^pst_/)
    assert.equal(row.source,'independent')
   }else{
    assert.equal(row.source,'primary')
    assert.ok(splits[row.split].includes(+row.photo))
    assert.equal(row.group,groups[row.split])
   }
  }
 }
})
test('Manual requests remain blank and point labels have no box metrics',()=>{
 for(const r of [...cards,...changes]){
  assert.ok(Number.isInteger(r.labels)&&r.labels>=0)
  if(!r.automatic){
   for(const key of ['marks','matched','extra','missed','signed_error','absolute_error'])assert.equal(r[key],null)
   continue
  }
  assert.ok(Number.isInteger(r.marks)&&r.marks>=0)
  assert.equal(r.signed_error,r.marks-r.labels)
  assert.equal(r.absolute_error,Math.abs(r.signed_error))
  if(r.group==='external'){
   assert.equal(r.matched,null)
   assert.equal(r.extra,null)
   assert.equal(r.missed,null)
  }else{
   assert.ok(Number.isInteger(r.matched)&&r.matched>=0)
   assert.ok(r.extra>=0&&r.missed>=0)
   assert.equal(r.matched+r.extra,r.marks)
   assert.equal(r.matched+r.missed,r.labels)
  }
 }
})
test('Each simulated condition reuses the same 74 real inputs per browser',()=>{
 assert.equal(changes.length,1480)
 for(const e of engines){
  const inputs=cards.filter(r=>r.engine===e&&r.group==='fresh')
  const modes=new Set(changes.filter(r=>r.engine===e).map(r=>r.mode))
  assert.equal(modes.size,10)
  assert.ok(!modes.has('original'))
  const refs=rows=>rows.map(r=>[r.photo,r.labels]).sort()
  for(const mode of modes)assert.deepEqual(refs(changes.filter(r=>r.engine===e&&r.mode===mode)),refs(inputs))
 }
})
test('Published error, match and coverage figures reproduce from per-photo counts',()=>{
 for(const engine of engines)for(const [key,size] of Object.entries({fresh:74,external:28,related:84,repeat:70})){
  const totals=summary.scores[engine][key]
  assert.equal(Object.keys(totals).length,key==='fresh'?11:1)
  for(const [mode,m] of Object.entries(totals)){
   const all=[...cards,...changes].filter(r=>r.engine===engine&&r.group===key&&r.mode===mode)
   assert.equal(all.length,size)
   assert.equal(m.total,size)
   const valid=all.filter(r=>r.automatic)
   const sum=k=>valid.reduce((n,r)=>n+r[k],0)
   assert.equal(m.manual,size-valid.length)
   assert.equal(m.automatic,valid.length)
   assert.equal(m.allLabels,all.reduce((n,r)=>n+r.labels,0))
   assert.equal(m.labels,sum('labels'))
   assert.equal(m.marks,sum('marks'))
   assert.equal(m.withinTwo,valid.filter(r=>r.absolute_error<=2).length)
   assert.equal(m.exact,valid.filter(r=>!r.absolute_error).length)
   assert.equal(m.mae,sum('absolute_error')/valid.length)
   assert.equal(m.maximum,Math.max(...valid.map(r=>r.absolute_error)))
   assert.equal(m.falseAlerts,valid.filter(r=>!r.labels&&r.marks).length)
   assert.equal(m.blanks,valid.filter(r=>!r.labels).length)
   assert.equal(m.within20,valid.filter(r=>r.labels>0&&r.absolute_error*5<=r.labels).length)
   if(key!=='external'){
    assert.equal(m.matches,sum('matched'))
    assert.equal(m.precision,m.matches/m.marks)
    assert.equal(m.recall,m.matches/m.labels)
   }
  }
 }
})
