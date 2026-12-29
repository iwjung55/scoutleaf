/* This proposal generator is shared by the browser, training and evaluation. 
 * Input is an RGBA image, long edge 2048. Detector proposes pale components
 * on a yellow surround, then a small boosted tree model ranks each component. */
(function(root){
'use strict'
function propose(data,w,h) {
  const size=w*h, stride=w+1, sums=new Uint32Array((h+1)*stride), mask=new Uint8Array(size)
  let yellow=0,minX=w,minY=h,maxX=0,maxY=0
  for (let y=0;y<h;y++) {
    let s=0, idx=(y+1)*stride+1
    for (let x=0,i=4*y*w;x<w;x++,i+=4,idx++){
      const r=data[i],g=data[i+1],b=data[i+2]
      s+=b
      sums[idx]=s+sums[idx-stride]
      if(r>110&&g>85&&g-b>45&&r-b>60&&g<1.2*r){
        yellow++
        if(x<minX)minX=x
        if(x>maxX)maxX=x
        if(y<minY)minY=y
        if(y>maxY)maxY=y
      }
    }
  }
  const rad=14, area=(2*rad+1)**2
  for(let y=rad;y<h-rad;y++){
    let t=(y-rad)*stride, d=(y+rad+1)*stride, end=rad*2+1
    for(let x=rad, j=y*w+rad;x<w-rad;x++,j++,t++,d++){
      if(data[j*4+2]<22||data[j*4]<100||data[j*4+1]<80) continue
      const diff=data[j*4+2]-(sums[d+end]-sums[d]-sums[t+end]+sums[t])/area
      if(diff>19) mask[j]=1
    }
  }
  const q=new Uint32Array(size), near=[-1,1,-w,w,-w-1,-w+1,w-1,w+1], candidates=[]
  let overflow=false
  for(let i=0;i<size;i++) {
    if(!mask[i]) continue
    mask[i]=0;q[0]=i
    let n=1,x0=w,x1=0,y0=h,y1=0,sx=0,sy=0,sxx=0,syy=0,sxy=0
    let r=0,g=0,b=0, peak=0, low=255,g2=0,b2=0
    for(let j=0;j<n;j++){
      const z=q[j], y=(z/w)|0, x=z-y*w, f=z*4
      sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y
      if(x<x0)x0=x
      if(x>x1)x1=x
      if(y<y0)y0=y
      if(y>y1)y1=y
      r+=data[f];g+=data[f+1];b+=data[f+2];peak=Math.max(peak,data[f+2]);low=Math.min(low,data[f+1]);g2+=data[f+1]**2;b2+=data[f+2]**2
      for(const off of near) if(mask[z+off]){mask[z+off]=0;q[n++]=z+off}
    }
    if(n<3||n>1250||x1-x0>58||y1-y0>58)continue
    const cx=sx/n,cy=sy/n,a=sxx/n-cx*cx,c=syy/n-cy*cy,m=sxy/n-cx*cy
    const root=Math.sqrt((a-c)**2+4*m*m), major=Math.sqrt(Math.max(.01,(a+c+root)/2)),minor=Math.sqrt(Math.max(.01,(a+c-root)/2))
    let rb=0,gb=0,bb=0,yl=0,cnt=0,dim=0,edge=0, high=0
    const ring=Math.min(32,Math.max(10,Math.ceil(major*3.0+4)))
    for(let yy=Math.max(0,Math.round(cy)-ring);yy<=Math.min(h-1,cy+ring);yy+=2){
      for(let xx=Math.max(0,Math.round(cx)-ring);xx<=Math.min(w-1,cx+ring);xx+=2){
        const offset=(yy*w+xx)*4, R=data[offset],G=data[offset+1],B=data[offset+2]
        if(G<120)dim++
        if((yy-cy)**2+(xx-cx)**2<ring*ring*.6)continue
        cnt++;rb+=R;gb+=G;bb+=B
        if(R>95&&G>75&&G-B>35&&R-B>40&&G<1.25*R)yl++
        if(B>120)high++
        edge=Math.max(edge,B)
      }
    }
    if(yl<cnt*.53)continue
    r/=n;g/=n;b/=n;rb/=cnt;gb/=cnt;bb/=cnt
    const dx=x1-x0+1,dy=y1-y0+1
    const feats=[n,Math.min(dx,dy),Math.max(dx,dy),n/(dx*dy),major,minor,minor/major,n/(major*minor),
      r,g,b,r-g,g-b,peak,low,Math.sqrt(Math.abs(g2/n-g*g)),Math.sqrt(Math.abs(b2/n-b*b)),
      r-rb,g-gb,b-bb,peak-bb,low-gb,yl/cnt,dim/cnt,edge-bb,high/cnt,(b-bb)/Math.max(25,gb-bb), (g-gb)/Math.max(5,b-bb)]
    candidates.push({x:(cx+.5)/w,y:(cy+.5)/h,f:feats})
    if(candidates.length>3500){overflow=true;break}
  }
  return {candidates,coverage:yellow/size,overflow,bounds:[minX/w,minY/h,(maxX+1)/w,(maxY+1)/h]}
}
function score(features,model){
  let value=model.bias
  for(const tree of model.trees){
    let node=tree
    while(Array.isArray(node))node=features[node[0]]<=node[1]?node[2]:node[3]
    value+=node
  }
  return 1/(1+Math.exp(-value))
}
function predict(scan,model){
  const ranked=scan.candidates.map(c=>({x:c.x,y:c.y,score:score(c.f,model)})).filter(c=>c.score>=model.cutoff).sort((a,b)=>b.score-a.score)
  const kept=[]
  for (const c of ranked) if(!kept.some(t=>(t.x-c.x)**2+((t.y-c.y)*.75)**2<.004**2))kept.push(c)
  return kept
}
root.Whitefly={propose,score,predict}
})(globalThis)
