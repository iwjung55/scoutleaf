"""Score browser scans without feeding annotations into the detector."""
from pathlib import Path
from hashlib import sha256
from statistics import mean, median
import argparse
import csv
import json
import math
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
CROPS = ROOT/'crops'
LAB = ROOT/'.check'/'accuracy'
GROUPS = {'unseen':'fresh','tail':'fresh','test':'repeat','extra':'repeat','related':'related'}
MODES = ('original','rotate','small','medium','dim','wide','wide-crop','compressed','bright','glare','shadow')
BROWSERS = ('chromium','webkit')


def validate(ok, message):
    if not ok:
        raise ValueError(message)


def truth():
    ids = json.loads((CROPS/'audit-splits.json').read_text())
    train = set(ids['train'])
    validate(train == set(json.loads((CROPS/'expanded.json').read_text())['train']), 'Training manifest changed')
    study = set(train)
    hashes = {}
    for filename in ['SHA256SUMS','SHA256SUMS.additional']:
        for line in (CROPS/filename).read_text().splitlines():
            h,f = line.split()
            hashes[f] = h
    photos = []
    for split,group in GROUPS.items():
        for num in ids[split]:
            validate(num not in study, 'Repeated or training photo')
            if group != 'related':
                validate(num//10 not in {i//10 for i in train}, 'Training block in main results')
            study.add(num)
            label = 'annotations/'+str(num)+'.xml'
            b = (CROPS/label).read_bytes()
            validate(sha256(b).hexdigest() == hashes[label], 'Annotation checksum')
            xml = ET.fromstring(b)
            w,h = [int(xml.findtext('size/'+s)) for s in ('width','height')]
            boxes = [[int(o.findtext('bndbox/'+k)) for k in ('xmin','ymin','xmax','ymax')]
                     for o in xml.findall('object') if o.findtext('name') == 'WF']
            validate(all(0<=a<c<=w and 0<=b<d<=h for a,b,c,d in boxes), 'Invalid label')
            photos.append(dict(id=num,source='primary',split=split,group=group,width=w,height=h,
                               digest=hashes['images/'+str(num)+'.jpg'],labels=boxes))
    validate(len(train)==56 and len(photos)==228 and len(study)==284, 'Wrong split sizes')
    pst = json.loads((ROOT/'.check/independent/manifest.json').read_text())
    validate(len(pst)==28 and sum(len(x['points']) for x in pst)==17005, 'Independent dataset incomplete')
    for row in pst:
        digest = sha256((ROOT/row['file']).read_bytes()).hexdigest()
        photos.append(dict(id=row['id'],source='independent',split=row['split'],group='external',
                           digest=digest,labels=row['points']))
    validate(len({x['digest'] for x in photos})==len(photos), 'Repeated input')
    return photos


def match(boxes,marks,width,height):
    used=set()
    hits=[]
    for u,v in marks:
        x,y=u*width,v*height
        overlap=[((x-(a+c)/2)**2+(y-(b+d)/2)**2,i)
                 for i,(a,b,c,d) in enumerate(boxes) if a<=x<=c and b<=y<=d and i not in used]
        j=min(overlap)[1] if overlap else None
        if j is not None:
            used.add(j)
        hits.append(j)
    return hits


def evaluate(photo,raw,engine,mode):
    w,h = raw['width'],raw['height']
    validate((raw['engine'],raw['mode'],raw['input'])==(engine,mode,photo['digest']), 'Wrong scan version')
    for key in ['source','id','split']:
        validate(raw[key]==photo[key], 'Scan/label manifest disagreement')
    primary=photo['source']=='primary'
    if primary:
        validate((w,h)==(photo['width'],photo['height']), 'Image and XML sizes differ')
    else:
        validate(all(0<=x<w and 0<=y<h for x,y in photo['labels']), 'Point outside source photo')
    n=len(photo['labels'])
    marks=raw['marks']
    validate(all(math.isfinite(a) and math.isfinite(b) for a,b in marks), 'Invalid coordinates')
    manual=raw['manual']
    validate(not manual or not marks, 'Unexpected output on manual fallback')
    k=None if manual else len(marks)
    # Count abstentions separately. Neither a zero count nor a correct identification.
    delta=None if manual else k-n
    hits=match(photo['labels'],marks,w,h) if primary and not manual else None
    tp=None if hits is None else sum(j is not None for j in hits)
    summary=dict(engine=engine,mode=mode,source=photo['source'],group=photo['group'],split=photo['split'],
                 photo=photo['id'],labels=n,automatic=not manual,marks=k,signed_error=delta,
                 absolute_error=None if manual else abs(delta),matched=tp,
                 extra=None if tp is None else k-tp,missed=None if tp is None else n-tp,
                 warning=raw['warning'],width=w,height=h,version=raw['version'])
    return summary,dict(n=k,points=[[round(x*w,2),round(y*h,2)] for x,y in marks],hits=hits,warning=raw['warning'])


def metrics(rows):
    valid=[r for r in rows if r['automatic']]
    zero=[r for r in valid if not r['labels']]
    pos=[r for r in valid if r['labels']]
    negative=[r for r in valid if r['signed_error']<0]
    n=len(valid)
    lab=sum(r['labels'] for r in valid)
    marks=sum(r['marks'] for r in valid)
    errors=[r['absolute_error'] for r in valid]
    summary=dict(total=len(rows),automatic=n,manual=len(rows)-n,allLabels=sum(r['labels'] for r in rows),
                 labels=lab,marks=marks,exact=errors.count(0),withinTwo=sum(e<=2 for e in errors),
                 positive=len(pos),within20=sum(r['absolute_error']*5<=r['labels'] for r in pos),
                 under=len(negative),over=n-len(negative)-errors.count(0),
                 blanks=len(zero),falseAlerts=sum(r['marks']>0 for r in zero),
                 silentZero=sum(r['marks']==0 for r in pos),mae=mean(errors) if n else None,
                 median=median(errors) if n else None,maximum=max(errors,default=None),
                 weightedError=sum(errors)/lab if lab else None)
    if n and all(r['matched'] is not None for r in valid):
        tp=sum(r['matched'] for r in valid)
        summary.update(matches=tp,extra=marks-tp,missed=lab-tp,precision=tp/marks if marks else None,
                       recall=tp/lab if lab else None,f1=2*tp/(marks+lab) if lab+marks else None)
    return summary


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--stress',action='store_true')
    p.add_argument('--lab',type=Path,default=LAB)
    p.add_argument('--out',type=Path,default=ROOT/'docs')
    cfg=p.parse_args()
    photos=truth()
    rows=[]
    summary={}
    gallery=[]
    builds=set()
    signatures=set()
    versions=set()
    for photo in photos:
        key=photo['id']
        card=dict(id=key,group=photo['group'],source=photo['source'],labels=photo['labels'])
        for engine in BROWSERS:
            for mode in MODES if photo['group']=='fresh' and cfg.stress else ['original']:
                f=cfg.lab/photo['source']/engine/mode/(str(key)+'.json')
                raw=json.loads(f.read_text())
                signatures.add(raw['signature'])
                builds.add(raw['app'])
                versions.add((engine,raw['version']))
                r,points=evaluate(photo,raw,engine,mode)
                rows.append(r)
                if mode=='original':
                    card.update(width=r['width'],height=r['height'])
                    card[engine]=points
        gallery.append(card)
    validate(len(builds)==1,'Mixed application builds. Repeat the scan with the same app file.')
    validate(len(signatures)==1 and len(versions)==2,'Mixed detectors or browser versions')
    cfg.out.mkdir(parents=True,exist_ok=True)
    for engine in BROWSERS:
        summary[engine]={}
        for group in ('fresh','external','repeat','related'):
            selected=[r for r in rows if r['engine']==engine and r['group']==group]
            summary[engine][group]={}
            for mode in MODES if cfg.stress and group=='fresh' else ['original']:
                result=metrics([r for r in selected if r['mode']==mode])
                summary[engine][group][mode]=result
                if mode=='original':
                    print(engine,group,json.dumps(result))
    for filename,stress in [('accuracy.csv',False),('conditions.csv',True)]:
        if not cfg.stress and stress:
            continue
        with (cfg.out/filename).open('w',newline='') as handle:
            writer=csv.DictWriter(handle,fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(r for r in rows if (r['mode']!='original')==stress)
    (cfg.out/'accuracy.json').write_text(json.dumps(dict(app=builds.pop(),signature=signatures.pop(),versions=dict(versions),scores=summary),indent=2)+'\n')
    (cfg.lab/'gallery.json').write_text(json.dumps(gallery,separators=(',',':')))


if __name__=='__main__':
    main()
