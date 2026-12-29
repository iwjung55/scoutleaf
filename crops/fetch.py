"""Fetch only Scoutleaf's 126 public benchmark images and their annotations."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
COMMIT = "89509c79ee485450606f9e3d11d1ed75dc6e29e9"
REPO = "md-121/yellow-sticky-traps-dataset"
SOURCES = (
    f"https://raw.githubusercontent.com/{REPO}/{COMMIT}/",
    f"https://cdn.jsdelivr.net/gh/{REPO}@{COMMIT}/",
)


def manifest():
    split = json.loads((ROOT / "expanded.json").read_text())
    train, test = split["train"], split["test"]
    extra = json.loads((ROOT / "extra.json").read_text())
    ids = train + test + extra
    if (len(train), len(test), len(extra), len(set(ids))) != (56, 28, 42, 126):
        raise ValueError("Unexpected or overlapping split IDs")
    if any(type(i) is not int or not 1000 <= i < 1280 for i in ids):
        raise ValueError("Invalid file ID")
    if {i // 10 for i in train} & {i // 10 for i in test + extra}:
        raise ValueError("Training and evaluation blocks overlap")
    expected = {f"images/{i}.jpg" for i in ids} | {f"annotations/{i}.xml" for i in ids}
    hashes = {}
    for line in (ROOT / "SHA256SUMS").read_text().splitlines():
        digest, path = line.split()
        hashes[path] = digest
    if set(hashes) != expected:
        raise ValueError("SHA256SUMS does not match the splits")
    return hashes


def fetch_one(item):
    name, digest = item
    path = ROOT / name
    if path.is_file() and sha256(path.read_bytes()).hexdigest() == digest:
        return 0
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(4):
        try:
            with urlopen(SOURCES[attempt % len(SOURCES)] + name, timeout=45) as response:
                data = response.read(16 * 1024 * 1024)
            if sha256(data).hexdigest() != digest:
                raise ValueError("Checksum mismatch")
            with NamedTemporaryFile(dir=path.parent, delete=False) as handle:
                handle.write(data)
            Path(handle.name).replace(path)
            return 1
        except (OSError, ValueError) as error:
            if attempt == 3:
                raise RuntimeError(f"Cannot fetch {name}. Retry to resume.") from error
            sleep(2 ** attempt)


if __name__ == "__main__":
    checksums = manifest()
    print("Checking 126 images and 126 annotations. Full download is about 347 MiB.")
    with ThreadPoolExecutor(max_workers=4) as workers:
        count = sum(workers.map(fetch_one, checksums.items()))
    print(f"Verified {len(checksums)} files. Downloaded {count}, reused {len(checksums) - count}.")
