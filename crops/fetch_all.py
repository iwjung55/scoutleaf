"""Reproduce Scoutleaf's expanded audit without changing the original benchmark."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1, sha256
import json
from urllib.request import urlopen
import xml.etree.ElementTree as ET

import fetch

ROOT = fetch.ROOT
ALL = set(range(1000, 1284))


def splits():
    groups = json.loads((ROOT / "audit-splits.json").read_text())
    original = json.loads((ROOT / "expanded.json").read_text())
    original["extra"] = json.loads((ROOT / "extra.json").read_text())
    train_blocks = {i // 10 for i in original["train"]}
    test_blocks = {i // 10 for i in original["test"]}
    if train_blocks & test_blocks or len(train_blocks) != 14 or len(test_blocks) != 14:
        raise ValueError("Unexpected original blocks")
    unused = ALL.difference(*original.values())
    expected = {
        **original,
        "unseen": sorted(i for i in unused if i // 10 in test_blocks),
        "tail": list(range(1280, 1284)),
        "related": sorted(i for i in unused if i // 10 in train_blocks),
    }
    if groups != expected or sorted(i for ids in groups.values() for i in ids) != sorted(ALL):
        raise ValueError("Audit IDs do not partition the pinned source as expected")
    return groups


def manifest():
    checksums = fetch.manifest()
    for line in (ROOT / "SHA256SUMS.additional").read_text().splitlines():
        digest, name = line.split()
        if name in checksums or len(digest) != 64 or not all(c in "0123456789abcdef" for c in digest):
            raise ValueError(f"Repeated path or invalid digest for {name}")
        checksums[name] = digest
    files = {f"images/{i}.jpg" for i in ALL} | {f"annotations/{i}.xml" for i in ALL}
    if set(checksums) != files:
        raise ValueError("Expected exactly one JPEG and XML per ID")
    if len({checksums[f"images/{i}.jpg"] for i in ALL}) != len(ALL):
        raise ValueError("Duplicate photo digest")
    if sha256((ROOT.parent / "assets/card.jpg").read_bytes()).hexdigest() != checksums["images/1241.jpg"]:
        raise ValueError("Bundled demo photo no longer matches training photo 1241")
    return checksums


def source_tree():
    url = f"https://api.github.com/repos/{fetch.REPO}/git/trees/{fetch.COMMIT}?recursive=1"
    with urlopen(url, timeout=45) as response:
        tree = json.load(response)
    if tree["truncated"] or tree["sha"] != fetch.COMMIT:
        raise ValueError("Unexpected or incomplete source tree")
    return {entry["path"]: entry for entry in tree["tree"] if entry["type"] == "blob"}


def verify(checksums, source):
    for name, digest in checksums.items():
        data = (ROOT / name).read_bytes()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {name}")
        if source is not None:
            blob = source[name]
            git_id = sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()
            if len(data) != blob["size"] or git_id != blob["sha"]:
                raise ValueError(f"Git blob mismatch for {name}")


def labels(i):
    xml = ET.parse(ROOT / f"annotations/{i}.xml")
    if (xml.findtext("size/width"), xml.findtext("size/height")) != ("5184", "3456"):
        raise ValueError(f"Unexpected dimensions for {i}")
    counts = Counter()
    for item in xml.findall("object"):
        x0, y0, x1, y1 = (int(item.findtext("bndbox/" + edge))
                          for edge in ("xmin", "ymin", "xmax", "ymax"))
        if not (0 <= x0 < x1 <= 5184 and 0 <= y0 < y1 <= 3456):
            raise ValueError(f"Invalid box in {i}")
        counts[item.findtext("name")] += 1
    return counts


def check_pixels(groups):
    from PIL import Image

    pixels, timestamps, cameras, days = set(), set(), Counter(), {}
    for i in sorted(ALL):
        with Image.open(ROOT / f"images/{i}.jpg") as image:
            exif = image.getexif()
            if image.size != (5184, 3456) or image.mode != "RGB" or exif.get(274) != 1:
                raise ValueError(f"Unexpected JPEG layout for {i}")
            pixels.add(sha256(image.tobytes()).digest())
            taken = exif.get_ifd(34665)[36867]  # ExifIFD, DateTimeOriginal
            timestamps.add(taken)
            days[i] = taken[:10]
            cameras[exif[272]] += 1
    if len(pixels) != len(ALL):
        raise ValueError("Duplicate decoded photo")
    training_days = {days[i] for i in groups["train"]}
    held_out = groups["unseen"] + groups["tail"]
    overlap = sum(days[i] in training_days for i in held_out)
    print(f"{len(pixels)} unique RGB images, {len(timestamps)} capture times, "
          f"{len(set(days.values()))} dates, cameras {dict(cameras)}")
    print(f"{overlap}/{len(held_out)} unseen + tail photos share a training date.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-only", action="store_true", help="Skip downloads and check local pairs")
    parser.add_argument("--source", action="store_true", help="Also check each blob against the GitHub tree (online)")
    parser.add_argument("--pixels", action="store_true", help="Decode photos, check duplicates and EXIF (needs Pillow)")
    args = parser.parse_args()
    groups = splits()
    checksums = manifest()
    if not args.verify_only:
        print("Checking 284 images and annotations. The full source is about 771 MiB.", flush=True)
        with ThreadPoolExecutor(max_workers=4) as workers:
            downloaded = sum(workers.map(fetch.fetch_one, checksums.items()))
        print(f"Downloaded {downloaded} files, reused {len(checksums) - downloaded}.")
    verify(checksums, source_tree() if args.source else None)
    totals = Counter()
    for name, ids in groups.items():
        counts = [labels(i) for i in ids]
        totals.update(sum(counts, Counter()))
        wf = [c["WF"] for c in counts]
        print(f"{name:8s} {len(ids):2d} photos, {sum(wf):4d} WF, {wf.count(0):2d} without WF, max {max(wf)}")
    if totals != {"WF": 5807, "MR": 1619, "NC": 688}:
        raise ValueError(f"Unexpected annotation totals {totals}")
    print(f"Verified {len(checksums)} files and {sum(totals.values())} boxes. Demo 1241 belongs to train.")
    if args.pixels:
        check_pixels(groups)


if __name__ == "__main__":
    main()
