"""Prepare the independent Pest Sticky Traps corpus under .check/independent/.

Ciampi et al. (2023), Pest Sticky Traps v1.0, https://doi.org/10.5281/zenodo.7801239
CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
Paper: https://doi.org/10.1016/j.ecoinf.2023.102384
Original photos are unchanged. The point manifest uses [X, Y] pixel order.
"""
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import subprocess
from urllib.request import urlopen
from zipfile import ZipFile

PROJECT = Path(__file__).resolve().parents[1]
ROOT = PROJECT / ".check" / "independent"
ARCHIVE = ROOT / "pest-sticky-traps.zip"
URL = "https://zenodo.org/records/7801239/files/pest-sticky-traps.zip?download=1"
SIZE = 143996529
SHA256 = "75da01256dec031047b6e80ce05e756f35c6d2e3c57508b30c86c37fad0bd262"


def verified(path):
    if not path.exists() or path.stat().st_size != SIZE:
        return False
    digest = sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest() == SHA256


def download():
    if verified(ARCHIVE):
        return
    print("Downloading 144 MB from Zenodo to", ROOT)
    tmp = ARCHIVE.with_suffix(".zip.part")
    try:
        with urlopen(URL, timeout=90) as source, tmp.open("wb") as out:
            for block in iter(lambda: source.read(1 << 20), b""):
                out.write(block)
                if out.tell() > SIZE:
                    raise ValueError("Oversized PST download")
    except OSError:
        # Some macOS Python installations lack the system CA bundle.
        subprocess.run(["curl", "--fail", "--location", "--retry", "2",
                        "--max-filesize", str(SIZE), "--output", str(tmp), URL], check=True)
    if not verified(tmp):
        raise ValueError("PST archive digest mismatch")
    tmp.replace(ARCHIVE)


def prepare(archive, split, seen):
    folder = ROOT / split
    (folder / "fullFrames").mkdir(parents=True, exist_ok=True)
    files = sorted(n for n in archive.namelist()
                   if re.fullmatch(split + r"/fullFrames/[A-Za-z0-9_]+\.JPG", n))
    labels = {Path(name).name: [] for name in files}
    raw = archive.read(f"{split}/annotations.csv")
    (folder / "annotations.csv").write_bytes(raw)
    # The CSV's column order is Y then X. Read the named axes explicitly.
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8"))):
        x, y = float(row["X"]), float(row["Y"])
        width, height = (3944, 2817) if row["imgName"] == "DSC0061.JPG" else (4288, 2848)
        if row["class"] != "0" or not (0 <= x < width and 0 <= y < height):
            raise ValueError(f"Unexpected PST annotation in {row['imgName']}")
        labels[row["imgName"]].append([x, y])
    expected = {"train": (20, 10039), "test": (8, 6966)}
    if (len(files), sum(map(len, labels.values()))) != expected[split]:
        raise ValueError(f"Unexpected PST {split} totals")
    result = []
    for name in files:
        photo = archive.read(name)
        digest = sha256(photo).hexdigest()
        if digest in seen:
            raise ValueError(f"Repeated benchmark image in {name}")
        seen.add(digest)
        path = ROOT / name
        path.write_bytes(photo)
        result.append(dict(id="pst_" + path.stem, file=path.relative_to(PROJECT).as_posix(),
                           split=split, points=labels[path.name]))
    return result


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    download()
    seen = {row.split()[0] for sums in ("SHA256SUMS", "SHA256SUMS.additional")
            for row in (PROJECT / "crops" / sums).read_text().splitlines()}
    with ZipFile(ARCHIVE) as archive:
        items = prepare(archive, "train", seen) + prepare(archive, "test", seen)
    if len({item["id"] for item in items}) != len(items):
        raise ValueError("Duplicate PST image ID")
    manifest = ROOT / "manifest.json"
    manifest.write_text(json.dumps(items, separators=(",", ":")) + "\n")
    print(f"Verified {len(items)} images and {sum(len(i['points']) for i in items)} points.")
    print(manifest)


if __name__ == "__main__":
    main()
