# What Scoutleaf counts

**See [the browser audit](audit.md) for the current results.** It covers 256 photos outside training, including a separate 28-photo collection with much higher errors.

## Earlier Sharp evaluation

The detector proposes whitefly marks for a person to check on a yellow sticky card. **On the 42 additional photographs, it missed 26 of 770 labeled whiteflies and added 64 extra marks.** Six of 19 photos with no labeled whiteflies still received a mark. Review low counts carefully.

## Measured results

These results are from the shipped detector at a score cutoff of 0.35, before manual corrections. [Image-level results](test-results.csv) identify both the split and the block of consecutive file numbers.

| Measure | Initial 28 photos | Additional 42 photos |
| --- | ---: | ---: |
| Whitefly labels | 353 | 770 |
| Marks returned | 401 | 808 |
| Matches | 346 | 744 |
| Extra marks / missed labels | 55 / 7 | 64 / 26 |
| Precision / recall | 86.3% / 98.0% | 92.1% / 96.6% |
| F1 | 91.8% | 94.3% |
| Mean absolute count error per photo | 2.00 | 1.29 |
| Median absolute count error | 1 | 1 |
| Exact counts | 12 / 28 | 19 / 42 |
| Counts within two of the label total | 21 / 28 | 34 / 42 |
| False alarms on photos with no whitefly labels | 5 / 11 | 6 / 19 |

A correct total can conceal mistakes. On photo 1138, Scoutleaf returned 24 marks for 24 labels, with two misses and two extra marks. Photo 1176 had the largest count error, with 24 marks for 11 labels.

### What this establishes

The initial 28 photos were also used to evaluate an earlier approach during development. The 42 additional photos were reserved for a separate check. They share the same data source and file-number blocks as the initial 28. Treat them as a second sample of this dataset. Consecutive IDs may be related, and neither split guarantees different farms, dates or cameras.

The benchmark uses Sharp to decode and resize the source JPEGs. The browser uses the same JavaScript detector but can produce different pixels during decoding and resizing. Phone framing, compression, glare, camera distance and printed grids may change results. Validation on real phone photos from new growers is still needed. No test here measures scouting time, yield, treatment needs or pesticide reduction.

## How it works

1. **Data.** We used 126 of 284 images in the [corrected yellow sticky trap dataset](https://github.com/md-121/yellow-sticky-traps-dataset/tree/89509c79ee485450606f9e3d11d1ed75dc6e29e9) by M. Deserno and A. Briassouli, with help from C. Vey. It builds on [Nieuwenhuizen et al.](https://doi.org/10.4121/uuid:8b8ba63a-1010-4de7-a7fb-6f9e3baf128e). The [CC0 dedication](../crops/LICENSE) covers the dataset. We use only the `WF` annotations for whiteflies.
2. **Split.** We shuffled 28 blocks of ten consecutive IDs from 1000 through 1279 with Python seed 42. Four photos from each of 14 blocks formed the 56 training images with 1,310 labels. From each remaining block we drew two initial evaluation photos and three additional photos without replacement. [Training and initial IDs](../crops/expanded.json) and [additional IDs](../crops/extra.json) fix the selection.
3. **Training.** Each training image produced four versions, the original, a 1,200-pixel JPEG at quality 75, a 1,680-pixel JPEG at quality 84 and a version with intensity multiplied by 0.85. Sharp resizes each version to 2,048 pixels wide using linear interpolation. The 224 versions represent **56 distinct photos**. Evaluation uses only original photos with the standard resize.
4. **Candidates.** [The detector](../model/detect.js) looks for pale connected regions with local blue-channel contrast on a yellow background. Each candidate has 28 features describing shape, color and surroundings. Among 20,517 training candidates, 5,209 had centers inside whitefly boxes. A gradient-boosted classifier with 95 depth-four trees scores the features. The score is a ranking aid, without a calibration study.
5. **Threshold.** [The fitting script](../model/train.py) holds out entire training blocks in five-fold cross-validation. All variants of each image stay together. It checks cutoffs from 0.15 through 0.85 in increments of 0.05, maximizing F1 minus 0.003 times mean absolute count error on out-of-fold predictions. It selected 0.35 and refit on the training set only. High-scoring marks suppress nearby duplicates.
6. **Scoring.** In descending score order, a predicted center earns a match if it lands inside an unused whitefly box. If several qualify, the closest box center wins. Precision divides matches by all marks and recall divides them by all labels across a split. F1 is their harmonic mean. Each photo contributes equally to the average absolute difference between predicted and labeled totals.

## Reproduce the results

The offline app and normal CI require no training dependencies. For this optional benchmark, use a clean checkout, Python 3.14 and a recent Node.js 22 release. From the repository root on macOS or Linux, run the following.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install numpy==2.5.5 scipy==1.18.1 scikit-learn==1.10.0
python crops/fetch.py
cd model
if [ -f package-lock.json ]; then
  npm ci
else
  npm install --no-save --package-lock=false sharp@0.35.6
fi
node extract.cjs test
node extract.cjs extra
python train.py test
python train.py extra
```

The standard-library downloader verifies SHA-256 hashes for 252 files and reuses valid local copies. A full download is about 347 MiB. If interrupted, rerun it. Keep `crops/images/`, `crops/annotations/`, local environments, dependencies, feature caches and generated model CSVs out of commits. The subset manifests and checksums belong in version control.

The two evaluation commands write `test-results.csv` and `extra-results.csv` in `model/`. Compare the numeric rows to [the recorded results](test-results.csv) by image ID. Expect 28 and 42 rows respectively. If extraction prints a skipped ID, repair the dataset and regenerate features first. The recorded `weights.json` has SHA-256 `9c0140836e9051a76335f0387c9c6c88f86b564054ca4dc8a8f6c5d619092e16`.

### Optional retraining

In a disposable checkout, continue from `model/`. Fitting overwrites `weights.json`. Library and platform differences can affect refits.

```sh
for part in train small dim medium; do node extract.cjs "$part"; done
python train.py fit
python train.py test
python train.py extra
```

### Earlier baseline

The original [color-and-size heuristic](../crops/baseline.py) produced 504 marks for the initial 353 labels. It matched 325, averaged 5.75 absolute count error and flagged all 11 photos with no whitefly labels. Its image scale and matching order differ from the learned detector, so this is a rough reference. To reproduce that check, from `model/` in the active environment, run the following.

```sh
cd ../crops
python -m pip install opencv-python-headless==5.1.0.95
python baseline.py train
python baseline.py test
```
