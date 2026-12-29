# Checking the counter on real photos

Open **Scoutleaf-accuracy.html** from the kit. Choose a collection and browser, inspect a card, and turn circles and crosses on or off. The first photo in each group has the largest absolute error in Chromium. The sort stays fixed when changing browsers. The circles show the automatic result before any edits. Crosses show the centers of human annotations.

**Use Scoutleaf as a starting count.** An empty card can still get circles. A dense card can get surprisingly few. Inspect the uncircled areas and check for debris or glare inside each circle. A lower count on the second trap does not establish what the spray did.

## Test your own phone

Select **Test my cards** at the top of the offline report. Count the visible adult whiteflies on one side of a card without looking at any suggested circles, then enter that count before choosing the corresponding photo. A second person can supply the reference. The report runs the same local image decoder and detector as the app, using the browser you have open. The published browser selector has no effect on your results.

Use a different card for each row. The app cannot detect when you upload the same card twice here. A positive difference means too many circles. A manual request leaves the automatic total and errors blank. An unreadable file is rejected and creates no row. Your test rows live only in this tab until you clear or reload it. **Save results as CSV** exports sequential numbers and counts without photos, names or locations. No private result changes the published benchmark.

## Original photos

| Collection | Engine | Automatic | Exact | Within two | Mean absolute error | Median | Largest |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| New photos, same collection | Chromium | 74/74 | 34 | 57 | 1.77 | 1 | 12 |
| New photos, same collection | WebKit | 74/74 | 33 | 56 | 2.03 | 1 | 13 |
| Independent collection | Chromium | 28/28 | 0 | 3 | 251.00 | 24.5 | 2,868 |
| Independent collection | WebKit | 26/28 | 0 | 3 | 147.73 | 19 | 817 |

All errors in the table are in whiteflies per automatically counted photo. WebKit returned no count on DSC0027 and DSC0039, which together have 5,006 labels. An abstention has no numeric error. Comparing the same 26 independent photos, Chromium averaged 154.96 and WebKit 147.73. The largest miss in Chromium was DSC0039, with 818 suggestions for 3,686 labels. Even DSC0356, with 432 labels, produced only 57 and 58 suggestions. The counter cannot reliably identify its own worst failures.

The 74 new images have 1,545 whitefly labels. Chromium matched 1,486, missed 59 and added 134 extra marks. Precision was 91.7% and recall was 96.2%. WebKit matched 1,482 with 63 misses and 155 extras. Precision was 90.5% and recall was 95.9%. On the 31 cards in this group with no labeled whiteflies, Chromium marked 11 and WebKit marked 12. Counts differed between browsers on 26 of 74 photos. In each browser three exact totals hid a mixture of missed and extra marks.

We scored each circle in model output order. For a match, its center had to land in an unused whitefly box. If boxes overlapped we took the nearest available center. A missed label and an extra mark can cancel in the count. Precision is matches divided by circles. Recall is matches divided by labels. The independent set has point annotations for two whitefly species, so we scored only totals. None of its 28 photos has zero labels.

The 256 photos exclude all 56 fit images. The bundled image, 1241, was used in training. The 74 new photos are from the corrected collection and outside training ID blocks. Some share capture dates with training photos. The report separately shows 70 previously evaluated and 84 related photos from training blocks. The other 28 photos come from a separate project. Distinct files do not guarantee distinct physical traps. These camera photos do not estimate performance on growers' own phones. [Data splits, attribution and public licenses](../crops/AUDIT.md) describe the sources.

## What this means for a comparison

The report pairs unrelated card images for three hypothetical equal-period checks. For instance, photos 1221 and 1135 each have 31 labels. Both engines suggested 41 and 29, an apparent drop of 29%. In the opposite direction, photos 1005 and 1175 have 28 and 25 labels, a fall of 11%. Chromium suggested 28 and 37, a rise of 32%. These examples were chosen to illustrate possible errors. They cannot measure how frequently a trend is wrong or whether any pesticide worked.

## Why there is no reliability badge

We tested a warning based on the number of detector candidates, accepted marks and their model scores. We fixed the rule with the 56 training images before running this experiment. The primary benchmark photos had already been evaluated by the wider team. A separate reviewer designed the rule without seeing their results.

For this exploratory check only, a substantial error meant that the label and the scan disagreed about presence, or that the difference exceeded both three insects and 25% of the label total. Our engineering goal was to catch at least half those errors while warning on no more than a quarter of the remaining counts, with a higher error rate among flagged scans. Both collections and both engines had to pass.

The rule caught 40 of 54 substantial errors across the 228 primary photos in Chromium and 42 of 57 in WebKit. In the independent collection, though, it flagged 13 of 14 counts within tolerance in Chromium and 14 of 14 in WebKit. That failed the goal. Scoutleaf therefore retains the general instruction to inspect every photo. There is no reliable all-clear signal here.

## Framing and lighting

We transformed each of the 74 new images ten ways in each browser. That adds 1,480 simulated scans and no new photos. The detector, weights and cutoff stayed fixed. Browser Canvas scaled the long edge to 2,048 px unless specified. Each transformation includes JPEG re-encoding at quality 0.92 except the compression test at 0.45. The comparison with the original therefore includes resizing and recompression as well as the named effect.

- Wide framing places the photo at half the width and height of an ochre canvas. The cropped case rescans that same wide JPEG at the known photo boundaries. Real users choose the corners manually. Chromium’s mean absolute error was 5.65 wide and 1.80 with the ideal crop. WebKit’s was 5.88 and 1.77. This cannot guarantee that a crop will fix a particular photo.
- The small and medium copies have 900 and 1,600 px long edges. The rotated copy turns clockwise by 90 degrees. We transform the predicted points back into source coordinates for scoring.
- Darker and brighter copies multiply each RGB channel by 0.70 and 1.23 with clipping. A side shadow uses a horizontal gain of about 0.52 to 1. A simulated glare spot fades toward white. These approximations cannot reproduce a phone camera's exposure, focus or processing.

## Repeat the audit

Use Python 3.13 or later and Node.js 22. The commands below run from the source directory on macOS or Linux. The public data needs about 1.1 GiB, plus space for the browsers. The images are unnecessary to run the app. Repeating the audit writes results in this copy, so keep the original kit for comparison. The recorded measurements used Playwright 1.67.0-alpha-2026-12-17, Chromium 153.0.8010.12 and WebKit 27.2. Other versions may give different pixels and counts.

~~~sh
npm install --no-save --package-lock=false playwright@1.67.0-alpha-2026-12-17
npx playwright install chromium webkit
python3 crops/fetch_all.py
python3 crops/fetch_independent.py
sh tools/run-audit.sh
node tools/field-proof.cjs
npm test
~~~

The `app` value in `accuracy.json` identifies the exact standalone file used in the full run. The `signature` covers the detector script, model weights and scan function. Presentation and journal changes can change the file hash while leaving the scanner unchanged. After building, `node tests/audit.browser.cjs` checks that the app and the personal test in the report both match the measured scanner. This check does not add observations to the study.

The audit loads the standalone app in an offline browser and passes each real JPEG through the image decoder, Canvas resize, Lens.scan, classifier and fallback. No label enters the app. Each browser runs at a simulated 390 × 844 touch viewport. The automated experiment does not operate a physical camera. The companion UI test uses file pickers, edits circles against known annotations, compares two records with fictional dates, verifies the review after a reload and checks that the backup contains no photos. Corrected counts in that exercise use the human labels and never enter the accuracy figures. Its exact predictions and interaction checks target the recorded browser builds.

- [Photo counts](accuracy.csv) contains one row per original photo and engine. Signed error is the number of suggestions minus the number of labels.
- [Simulated conditions](conditions.csv) uses separate rows for the ten variants of the 74 photos per engine.
- [Summary](accuracy.json) records the app hash, detector signature, browser versions, denominators and metrics. The app hash identifies the tested artifact. The source includes a CI check that recomputes reported figures from the rows.
- The runner caches scans by app, input and engine in .check/accuracy. Set FORCE_SCAN=1 for a full rerun. If changing transformation code, use a fresh BENCH_DIR. It writes the interactive report to out/Scoutleaf-accuracy.html. The report includes reduced JPEG previews and switchable overlays. No private journal data enters these files.

For a real pilot, take the original phone photos under normal conditions. Include blank, dirty and crowded cards, different phone models and more than one greenhouse. Have a second person count each card without seeing the app total. Keep every result, including manual requests. Separate checks by site and date. Review false alarms on empty cards, absolute error, missed insects and time spent correcting marks before making any performance claim.
