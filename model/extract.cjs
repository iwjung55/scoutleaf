const fs=require('node:fs'),sharp=require('sharp')
require('./detect.js')
const split=require('../crops/expanded.json')
;(async()=>{
const part=process.argv[2]||'train'
const dataset={}
split.extra=require('../crops/extra.json')
const group=['small','dim','medium'].includes(part)?'train':part
for(const id of split[group]){
  const path='../crops/images/'+id+'.jpg'
  if(!fs.existsSync(path)||!fs.existsSync('../crops/annotations/'+id+'.xml')){console.log('skip',id);continue}
  let input=path
  if(part==='small')input=await sharp(path).resize(1200).jpeg({quality:75}).toBuffer()
  if(part==='medium')input=await sharp(path).resize(1680).jpeg({quality:84}).toBuffer()
  if(part==='dim')input=await sharp(path).linear(.85,0).png({compressionLevel:1}).toBuffer()
  const {data,info}=await sharp(input).resize(2048,null,{kernel:'linear'}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const t=performance.now()
  const {candidates,coverage}=Whitefly.propose(data,info.width,info.height)
  console.log(id,candidates.length,coverage.toFixed(2),Math.round(performance.now()-t))
  dataset[id]=candidates
}
fs.writeFileSync(part+'.json',JSON.stringify(dataset))
})()
