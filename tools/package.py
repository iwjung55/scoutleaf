"""Create a demo kit using explicit source folders and no local or field records."""
import argparse
from hashlib import sha256
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, default=root.parent / 'outputs')
out = parser.parse_args().out.resolve()
out.mkdir(exist_ok=True,parents=True)
public = {
    'Scoutleaf.html': 'dist/offline/Scoutleaf.html',
    'Scoutleaf-accuracy.html': 'out/Scoutleaf-accuracy.html',
    'Scoutleaf-accuracy.csv': 'docs/accuracy.csv',
    'Scoutleaf-walkthrough.mp4': 'out/launch.mp4',
    'Scoutleaf-review.png': 'out/Scoutleaf-review.png',
    'Scoutleaf-field-guide.pdf': 'output/pdf/Scoutleaf-field-guide.pdf',
    'START HERE.txt': 'docs/START-HERE.txt',
    'sample-card.jpg': 'assets/card.jpg',
    'Practice cards/Start here.html': 'docs/practice.html'
}
exercise = [1207,1209,1025,1135,1258]
checksums = {}
for name in ['SHA256SUMS','SHA256SUMS.additional']:
    for line in (root/'crops'/name).read_text().splitlines():
        checksum, file = line.split()
        checksums[file] = checksum
for card in exercise:
    public[f'Practice cards/{card}.jpg'] = f'crops/images/{card}.jpg'
sources = [
    'build.mjs','README.md','package.json','.gitignore','Phone demo.command',
    '.github/workflows/checks.yml','AGENTS.md',
    'crops/LICENSE','crops/SHA256SUMS','crops/expanded.json','crops/extra.json',
    'crops/AUDIT.md','crops/audit-splits.json','crops/SHA256SUMS.additional',
    'crops/fetch_all.py','crops/fetch_independent.py',
    'crops/fetch.py','crops/baseline.py','model/detect.js','model/weights.json',
    'model/train.py','model/extract.cjs','model/package.json','model/package-lock.json',
    'video/storyboard.md','video/facts.md','video/render.cjs'
]
for folder in ['src','tools','docs','assets','archive','tests']:
    for file in sorted((root/folder).rglob('*')):
        if not file.is_file() or file.is_symlink() or '__pycache__' in file.parts:
            continue
        if file.name.startswith('.') or file.suffix in ['.pyc','.png','.log']:
            continue
        sources.append(str(file.relative_to(root)))
archive = out/'Scoutleaf-demo-kit.zip'
dest = 'Scoutleaf-Demo/'
# Allow the source in an extracted kit to reuse its companion files.
media = {'Scoutleaf-accuracy.html', 'Scoutleaf-review.png', 'Scoutleaf-walkthrough.mp4', 'Scoutleaf-field-guide.pdf'}
with TemporaryDirectory(dir=out) as tmp:
    stage = Path(tmp)
    staged = stage/archive.name
    exports = []
    with ZipFile(staged,'w',compression=ZIP_DEFLATED,compresslevel=6) as z:
        for name, file in public.items():
            path = root/file
            if (name in media or file.startswith('crops/images/')) and not path.is_file() and root.name == 'source':
                path = root.parent/name
            if file.startswith('crops/images/') and sha256(path.read_bytes()).hexdigest() != checksums[file[6:]]:
                raise ValueError('Practice card differs from its public source')
            z.write(path,dest+name)
            if name in ['Scoutleaf.html','Scoutleaf-accuracy.html','Scoutleaf-accuracy.csv','Scoutleaf-walkthrough.mp4','Scoutleaf-review.png']:
                copyfile(path,stage/name)
                exports.append(name)
        for file in sources:
            z.write(root/file,dest+'source/'+file)
        z.write(root/'out/launch.gif',dest+'source/out/launch.gif')
    with ZipFile(staged) as z:
        if z.testzip() is not None or len(z.namelist()) != len(set(z.namelist())):
            raise ValueError('The kit could not be verified.')
        size = len(z.namelist())
    for name in exports:
        (stage/name).replace(out/name)
    staged.replace(archive)
    print(size,'files in',archive)
