"""Render a self-contained, local photo audit from the scored browser scans."""
from base64 import b64encode
import json
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parent.parent
def data(path):
    return b64encode(path.read_bytes()).decode()

def embed(obj):
    return json.dumps(obj, separators=(',',':')).replace('<',r'\u003c')

def build(lab, docs, out):
    cards = json.loads((lab/'gallery.json').read_text())
    metrics = json.loads((docs/'accuracy.json').read_text())
    page = (ROOT/'tools/audit.html').read_text()
    brand = (ROOT/'src/brand.html').read_text().replace('#intro','#top').replace('Scoutleaf home','Back to top')
    notices = '\n'.join(path.read_text() for path in sorted((ROOT/'assets').glob('LICENSE*.txt')))
    page = page.replace('@@BRAND@@',brand).replace('@@LICENSES@@',notices.replace('</','<\\/'))
    for font in ('sans','serif','pencil'):
        page = page.replace('@@'+font+'@@',data(ROOT/'assets'/f'{font}.woff2'))
    for key, path in [('DETECT','model/detect.js'),('WEIGHTS','model/weights.json'),('LENS','src/lens.js'),('OWN','tools/personal.js')]:
        code = (ROOT/path).read_text()
        page = page.replace('@@'+key+'@@',code.replace('</script','<\\/script'))
    if len({p['id'] for p in cards})!=256:
        raise ValueError("Expected 256 unique photos")
    for card in cards:
        if not re.fullmatch(r'\w+',str(card['id'])) or card['source'] not in ('primary','independent'):
            raise ValueError('Unexpected source')
        card['jpg'] = data(lab/card['source']/'previews'/(str(card['id'])+'.jpg'))
    page = page.replace('@@SCORES@@',embed(metrics)).replace('@@CARDS@@',embed(cards))
    if '@@' in page:
        raise ValueError("Unresolved template")
    out.parent.mkdir(exist_ok=True,parents=True)
    out.write_text(page)
    print(len(cards),'photos and two overlaid browser scans in',out)

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--lab',type=Path,default=ROOT/'.check'/'accuracy')
    parser.add_argument('--docs',type=Path,default=ROOT/'docs')
    parser.add_argument('--out',type=Path,default=ROOT/'out/Scoutleaf-accuracy.html')
    build(**vars(parser.parse_args()))
