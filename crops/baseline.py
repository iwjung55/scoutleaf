"""A deliberately simple, fixed-scale whitefly candidate count for controlled yellow-sticky-card shots."""
import json,cv2,numpy as np,xml.etree.ElementTree as ET,sys
from pathlib import Path
cv2.setNumThreads(1)
splits=json.load(open('expanded.json'))

def boxes(i):
 def box(p):return [int(p.find('bndbox/'+k).text)/2 for k in ['xmin','ymin','xmax','ymax']]
 return [box(p) for p in ET.parse(f'annotations/{i}.xml').findall('object') if p.find('name').text=='WF']

def features(i):
 im=cv2.imread(f'images/{i}.jpg',cv2.IMREAD_REDUCED_COLOR_2)
 b,g,r=cv2.split(im)
 y=((r>120)&(g>110)&(cv2.subtract(g,b)>75)).astype('uint8') * 255
 # B is low on a yellow card. Locate compact, blue-bright, non-shadowed marks relative to a 51x51 local mean.
 local=cv2.blur(b,(51,51)); contrast=cv2.subtract(b,local)
 mark=((contrast>40)&(r>132)&(g>127)).astype('uint8')
 n,_,stats,cent=cv2.connectedComponentsWithStats(mark,8)
 rows=[]
 for (l,t,w,h,a),(u,v) in zip(stats[1:],cent[1:]):
  if a<5 or w>38 or h>38:continue
  x,yc=round(float(u)),round(float(v))
  if min(x,yc,im.shape[1]-x,im.shape[0]-yc)<26:continue
  surround=y[yc-25:yc+26,x-25:x+26].mean()/255
  peak=contrast[t:t+h,l:l+w].max(); R=r[t:t+h,l:l+w].mean()
  rows.append([float(u),float(v),int(w),int(h),int(a),float(surround),int(peak),float(R)])
 return rows

def evaluate(images,filterargs,detail=False):
 amin,smin,pmin,rmin=filterargs
 out=[]
 for i, rows in images.items():
  true=boxes(i)
  pred=[(x,y) for x,y,w,h,a,surround,peak,R in rows if a>=amin and surround>=smin and peak>=pmin and R>=rmin]
  pairs=sorted([((x-(l+r)/2)**2+(y-(t+b)/2)**2,k,j) for k,(x,y) in enumerate(pred) for j,(l,t,r,b) in enumerate(true) if l<=x<=r and t<=y<=b])
  hit=set();matched=set()
  for _,k,j in pairs:
   if k not in hit and j not in matched:hit.add(k);matched.add(j)
  out.append([i,len(true),len(pred),len(hit)])
 a=np.array(out,dtype=int); actual,predicted,tp=a[:,1:].sum(axis=0)
 mae=abs(a[:,1]-a[:,2]).mean()
 if detail:
  print('file | actual | predicted | matched')
  print(a)
  print('sums actual, predicted, matched',actual,predicted,tp,'Precision',tp/max(predicted,1),'Recall',tp/max(actual,1),'F1',2*tp/(actual+predicted),'MAE',mae,'within ±2',np.sum(abs(a[:,1]-a[:,2])<=2),'exact count',np.sum(a[:,1]==a[:,2]),'no true',np.sum(a[:,1]==0))
 return 2*tp/(actual+predicted),mae
if __name__=='__main__':
 kind=sys.argv[1]
 f=Path(kind+'-features.json')
 if f.exists():images=json.load(f.open())
 else:
  images={str(i):features(i) for i in splits[kind]}
  json.dump(images,f.open('w'))
 if kind=='train':
  import itertools
  proposals=list(itertools.product([7,12,18,25],[.65,.8,.9],[60,80,100],[140,170,190]))
  scores=[(*evaluate(images,p),p) for p in proposals];print(sorted(scores,reverse=True)[:10])
  params=max(scores)[-1]
  json.dump(params,open('params.json','w'))
 else:params=json.load(open('params.json'))
 print(kind,params)
 evaluate(images,params,True)
