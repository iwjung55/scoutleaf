// Each plate has its own gesture order. Coordinates are in the original 1254px square.
const Pencil=(()=>{
 const chalk='#ede8d8',gold='#f2d778',sage='#bfca9c',rust='#d3b292'
 const pens={
  trap({line,series,ring,shade}){
   series(0,.32,[
    'M571 293L568 227C558 166 519 76 577 33C624-3 661 63 619 138Q581 192 570 226',
    'M566 222C556 146 531 85 559 53M597 30Q666 51 604 156',
    'M561 226q24-4 21 4t-23 7q27-4 20 5t-20 5q31-6 19 6t-15 5l4 36',
    'M572 263L358 236Q318 231 312 273Q249 649 210 925Q205 960 243 967L686 1028Q723 1032 731 991',
    'M728 1003Q784 623 818 335Q822 300 788 294L564 262',
    'M349 248Q317 240 314 289L261 621M227 953L565 1006'
   ],4,gold)
   ring(.21,568,304,19)
   line(.22,.45,'M713 972C802 855 828 774 888 645Q966 483 1024 330',5,sage)
   series(.31,.61,[
    'M888 645Q841 633 826 598L805 492L840 529L840 501L877 547L899 446L924 459L944 406L948 428L978 379L1025 328',
    'M1024 331L1041 411L1037 472L1065 456L1042 512L1010 540L1069 544L1034 574L973 600L1040 616L1001 644Q950 679 888 645',
    'M931 554L912 476M924 576L1022 484M904 613L978 570M889 632L848 553',
    'M835 759Q932 653 1124 882L1048 849L1052 866L967 812L976 831L886 757L932 791',
    'M885 723L950 681L946 699L981 689L973 702L1038 713L1022 724Q1097 755 1121 878L1058 803',
    'M767 880Q896 774 986 1039L925 995L919 1011L884 957L877 979L844 913L834 934L819 855Q887 774 936 871L919 866L964 935',
    'M733 939Q817 946 850 1191L815 1157L806 1167L782 1102L769 1134L754 1056L732 1071L741 948L806 937L792 955L850 986L832 991L889 1073L871 1068L872 1142L849 1184',
    'M554 1011Q423 1090 365 1240L449 1197L442 1218L530 1153L529 1176L586 1082L579 1124L655 1022'
   ],3.3,sage)
   ;[[446,333],[574,430],[477,500],[538,583],[626,634],[480,724],[756,467],[376,901],[457,748],[263,850],[739,377]].forEach(([x,y],i)=>{
    const t=.27+.021*i
    line(t,t+.035,'M'+x+' '+y+'q-21 1 -11 17q9 1 11-17q0 20 12 13q6-8-12-13',3.8)
   })
   shade([420,0,310,272],.09,.31,-.22)
   shade([145,210,693,839],.27,.79,-.38)
   shade([790,248,450,460],.49,.76,.44)
   shade([689,630,560,611],.66,.96,-.6)
   shade([232,964,561,290],.78,1,.32)
  }
 }
 const cache=new Map(),size=1254
 function score(k){
  if(cache.has(k))return cache.get(k)
  const strokes=[],hatches=[],measure=document.createElementNS('http://www.w3.org/2000/svg','path')
  function line(a,b,d,w=4,c=chalk){
   // Split pen lifts so each new stroke starts when the last one arrives.
   const moves=d.split('M').slice(1)
   moves.forEach((part,i)=>{
    const D='M'+part
    measure.setAttribute('d',D)
    strokes.push({d:D,path:new Path2D(D),length:measure.getTotalLength(),w,c,a:a+(b-a)*i/moves.length,b:a+(b-a)*(i+1)/moves.length})
   })
  }
  function series(a,b,paths,w,c){
   const step=(b-a)/paths.length
   paths.forEach((d,i)=>line(a+i*step,a+(i+1.2)*step,d,w,c))
  }
  function ring(t,x,y,r,c){
   line(t,t+.04,'M'+(x-r)+' '+y+'c0 '+-r*1.6+' '+r*2.17+' '+-r*1.2+' '+r*2+' 0s'+-r*2+' '+r*1.45+' '+-r*2+' 0',3,c)
  }
  // Alternate the direction and pressure of each pass across the grain.
  function shade([x,y,w,h],a,b,tilt){
   const n=Math.ceil((h+Math.abs(w*tilt))/13)
   for(let i=0;i<n;i++){
    const left=x-15+Math.sin(i*27)*19,right=x+w+12+Math.cos(i*21)*15
    const u=y+i*13-Math.max(0,w*tilt),v=u+w*tilt
    const from=left+' '+u,to=right+' '+v
    const d='M'+(i%2?from:to)+'Q'+(x+w*.48)+' '+((u+v)/2+8*Math.cos(i*21))+' '+(i%2?to:from)
    const path=new Path2D(d)
    hatches.push({path,t:a+(b-a)*i/n,w:22+Math.sin(i)*3})
    hatches.push({path,t:a+(b-a)*Math.max(0,(i-8)/n),w:3})
   }
  }
  pens[k]({line,series,ring,shade})
  strokes.sort((a,b)=>a.b-b.b)
  const plan={strokes,hatches:hatches.sort((a,b)=>a.t-b.t)}
  cache.set(k,plan)
  return plan
 }
 const clamp=n=>Math.max(0,Math.min(n,1))
 let running=null
 function finish(){
  if(!running)return
  const {frame,host,page}=running
  cancelAnimationFrame(frame)
  host.classList.remove('drawing')
  page.remove()
  running=null
 }
 function play(host,photo,key,reduce,duration=2210){
  finish()
  if(reduce||typeof Path2D==='undefined'||!host.clientWidth)return
  const page=document.createElement('canvas'),layer=document.createElement('canvas')
  const px=Math.min(size,Math.ceil(host.clientWidth*Math.max(1.6,window.devicePixelRatio||1)))
  page.width=page.height=layer.width=layer.height=px
  const ctx=page.getContext('2d'),mask=layer.getContext('2d')
  if(!ctx||!mask)return
  const {strokes,hatches}=score(key)
  for(const c of [ctx,mask]){
   c.scale(px/size,px/size)
   c.lineCap=c.lineJoin='round'
  }
  page.className='plate '+key
  page.setAttribute('aria-hidden','true')
  host.insertBefore(page,host.querySelector('.glass'))
  host.classList.add('drawing')
  const job=running={host,page,frame:0}
  const start=performance.now()
  let cursor=0,inked=0
  function tick(now){
   if(running!==job)return
   const p=.028+Math.max(0,now-start)/duration
   if(p>=1||document.hidden){finish();return}
   ctx.clearRect(0,0,size,size)
   while(cursor<hatches.length&&hatches[cursor].t<=p){
    const h=hatches[cursor++]
    mask.lineWidth=h.w
    mask.stroke(h.path)
   }
   while(inked<strokes.length&&strokes[inked].b<=p-.075){
    mask.lineWidth=22
    mask.stroke(strokes[inked++].path)
   }
   if(photo.complete&&photo.naturalWidth){
    ctx.drawImage(layer,0,0,size,size)
    ctx.globalCompositeOperation='source-in'
    ctx.drawImage(photo,0,0,size,size)
    ctx.globalCompositeOperation='source-over'
    if(p>.85){
     ctx.globalAlpha=clamp((p-.85)/.15)
     ctx.drawImage(photo,0,0,size,size)
    }
   }
   for(const s of strokes){
    if(p<s.a||p>s.b+.48)continue
    const f=clamp((p-s.a)/(s.b-s.a))
    const opacity=clamp(1-(p-s.b)/.48)*clamp((1-p)*5)
    ctx.setLineDash(f<1?[f*s.length,s.length+2]:[])
    ctx.globalAlpha=.89*opacity
    ctx.lineWidth=s.w
    ctx.strokeStyle=s.c
    ctx.stroke(s.path)
    ctx.save()
    ctx.translate(3.4,-3)
    ctx.lineWidth=1.8
    ctx.globalAlpha=.43*opacity
    ctx.stroke(s.path)
    ctx.restore()
   }
   ctx.globalAlpha=1
   job.frame=requestAnimationFrame(tick)
  }
  tick(start)
 }
 // On scroll, retrace the same graphite contours on the original coordinate system.
 function outline(key){
  if(typeof Path2D==='undefined')return ''
  return '<svg class="retracing" viewBox="0 0 1254 1254" aria-hidden="true" fill="none" stroke-linecap="round">'+score(key).strokes.map(s=>'<path pathLength="1" stroke="'+s.c+'" stroke-width="'+(s.w*1.35)+'" d="'+s.d+'" data-a="'+s.a+'" data-b="'+s.b+'"/>').join('')+'</svg>'
 }
 return {play,finish,outline}
})()
