import json,sys,os,subprocess,math
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.model_selection import GroupKFold
def boxes(id):
    id=str(id).split('-')[0]
    doc=ET.parse(f'../crops/annotations/{id}.xml')
    return np.array([[int(o.findtext('bndbox/'+k)) for k in ['xmin','ymin','xmax','ymax']] for o in doc.findall('object') if o.findtext('name')=='WF']).reshape(-1,4)
def match(points,gt):
    used=set()
    tp=[]
    for point in points:
        x,y=point['x']*5184,point['y']*3456
        opts=[((x-(a+c)*0.5)**2+(y-(b+d)*0.5)**2,i) for i,(a,b,c,d) in enumerate(gt) if a<=x<=c and b<=y<=d and i not in used]
        tp.append(bool(opts))
        if opts:used.add(min(opts)[1])
    return tp
def summary(data,verbose=False):
    rows=[]
    for id,points in data.items():
        gt=boxes(id)
        tp=sum(match(points,gt))
        rows.append([int(id.split('-')[0]),len(gt),len(points),tp,len(points)-tp,len(gt)-tp,abs(len(gt)-len(points))])
    m=np.array(rows)
    _,g,p,t,f,n,e=m.sum(axis=0)
    if verbose:
        print('id WF marked matched FP FN error')
        for row in rows:print(*row)
    print('n=%d annotated=%d candidates=%d TP=%d FP=%d FN=%d precision=%.3f recall=%.3f F1=%.3f MAE=%.3f median=%.1f blank false alerts=%d/%d'%(len(rows),g,p,t,f,n,t/max(1,p),t/g,2*t/(p+g),e/len(rows),np.median(m[:,-1]),np.sum((m[:,1]==0)&(m[:,2]>0)),np.sum(m[:,1]==0)))
    return rows
def train():
    data={i+'-'+k: pts for k in ['train','small','dim','medium'] for i,pts in json.load(open(k+'.json')).items()}
    X=[];Y=[];groups=[];im=[];dots=[]
    for id,pts in data.items():
        gt=boxes(id)
        for p in pts:
            x=p['x']*5184;y=p['y']*3456
            X.append(p['f']); Y.append(any(a<=x<=c and b<=y<=d for a,b,c,d in gt))
            groups.append(int(id.split('-')[0])//10);im.append(id);dots.append(p)
    X=np.array(X);Y=np.array(Y,dtype=int)
    pred=np.zeros(len(Y))
    print(X.shape,Y.sum(), len(set(groups)))
    model=GradientBoostingClassifier(n_estimators=95,max_depth=4,min_samples_leaf=15,learning_rate=.085,random_state=24,subsample=.78,max_features=.65)
    for train,valid in GroupKFold(n_splits=5).split(X,Y,groups):
        model.fit(X[train],Y[train])
        pred[valid]=model.predict_proba(X[valid])[:,1]
    best=-1;cutoff=.5
    for th in [.15,.20,.25,.30,.35,.4,.45,.50,.55,.6,.65,.7,.75,.80,.85]:
        out={i:[] for i in data}
        for j in np.argsort(-pred):
            if pred[j]<th:break
            p=dots[j];group=out[im[j]]
            if not any((p['x']-d['x'])**2+(.75*(p['y']-d['y']))**2<.004**2 for d in group):group.append(p)
        print('threshold',th,end=' ')
        rows=np.array(summary(out))
        t=rows[:,3].sum(); f=2*t/(rows[:,1:3].sum())
        obj=f-.003*rows[:,-1].mean()
        if obj>best:best=obj;cutoff=th
    model.fit(X,Y)
    def export(t,i):
        if t.children_left[i]<0:return round(float(t.value[i][0][0]*model.learning_rate),7)
        return [int(t.feature[i]),round(float(t.threshold[i]),7),export(t,t.children_left[i]),export(t,t.children_right[i])]
    weights={'bias':float(math.log(Y.mean()/(1-Y.mean()))),'cutoff':cutoff,'trees':[export(t[0].tree_,0) for t in model.estimators_]}
    print('chosen',cutoff);json.dump(weights,open('weights.json','w'),separators=(',',':'))
if __name__=='__main__':
    if sys.argv[1]=='fit':train()
    else:
        mode=sys.argv[1]
        data=json.loads(subprocess.check_output(['node','-e',"""require('./detect.js');const w=require('./weights.json'),d=require('./"""+mode+""".json');console.log(JSON.stringify(Object.fromEntries(Object.keys(d).map(id=>[id,Whitefly.predict({candidates:d[id]},w)]))))"""]))
        rows=summary(data,True)
        np.savetxt(mode+'-results.csv',np.array(rows),header='Image,Whiteflies,Proposals,Matched,False positives,Missed,Absolute count error',fmt='%d',delimiter=',',comments='')
