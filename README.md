# Scoutleaf

Photograph a yellow sticky trap, check the whitefly count and compare two cards around a spray. See whether the change on the plants agrees and how many saleable plants would need to be protected to cover the cost.

## Give the one-minute demo

Open **Scoutleaf.html** from the kit in a desktop browser. No installation, internet connection, hardware or pesticide is needed. The bundled image is a real photograph. Its history is fictional.

1. Let the trap draw itself. A slow scroll turns the sketch into a photo, circles likely adult whiteflies and slips the photo into a journal. You can choose **Try the demo** immediately.
2. Zoom in, tap a mark and try **Undo**. Use **Review in sections** to check the card systematically. Select **Confirm count**. The sample suggested 19 marks in the browsers tested. Different decoders can produce different suggestions. Always check the insects.
3. With 19 confirmed, the count changed from 38 to 19 over equal seven-day periods. Daily catch fell from 5.43 to 2.71, a 50% drop. The fictional leaf check also improved.
4. The spray cost C$84. At C$4 of contribution margin per saleable plant, it would have to protect 21 plants to break even. Enter 15 or 30 in the what-if field. Those scenarios would leave the grower C$24 below or C$36 above break-even. The app has no evidence of plants actually saved.
5. Choose **Save review → Save image** to take away the example with your scenario. Close the preview.
6. Change **On the leaves** to **More**. The card still shows the same decline while the conclusion changes. Open **Demo journal** to see both records. **Exit demo** clears practice data.

For a hands-on exercise with five photos outside training, open **Practice cards/Start here.html** in the kit. Use **Try the demo → Change photo → Choose photo** to keep the exercise separate from real entries. Each answer opens the original image’s labels in the offline audit.

For a separate test of CSV import, use the [example records](docs/examples/README.md) in an empty, temporary browser profile. Importing CSV writes to that profile's real journal.

## Put it on your phone

Use a computer with Node.js 22 or later. Keep your phone and computer on the same trusted private Wi-Fi network.

- On a Mac, double-click **Phone demo.command** in this directory and press Return. On any supported computer you can use the commands below instead.
- Scan the printed Terminal QR code or enter the displayed address in the phone browser. Leave the computer awake. Anyone on that network who can reach the address can open the demo over HTTP. The preview accepts no uploads. Use a trusted HTTPS host for longer-term use.
- On the phone, tap **Try the demo → Change photo → Take a photo** to keep the fictional prior record. Photograph page 2 of the field guide in color. Screen pixels and printers affect detection. Use **Choose photo** with the original JPG for a more repeatable test.
- Press Control-C to stop the preview. Guest networks, VPNs or firewalls can prevent devices from reaching one another. If the camera picker is unavailable, take a photo with the phone's usual camera and use **Choose photo**. Try JPEG, PNG or WebP if your browser cannot decode HEIC.

```sh
node build.mjs
node tools/serve.mjs --lan
```

For a computer-only preview, run `npm start` or `node tools/serve.mjs` after building. Open [the local preview](http://127.0.0.1:4173/). Use `--port 4174` if needed. A new address, port, file path, device or browser can have a separate journal.

## Run a real check

Bring a phone, two matching yellow sticky cards, a permanent marker, a way to mount each card in the same position and access to existing spray and scouting records. No connected trap is required. Do not apply anything for a demonstration.

- Assign a stable name to a single trap, such as **House 3 / B4**. Use the same size, side, position and orientation for both cards. Record the dates each fresh card was hung and collected. Repeated photos of a single accumulating card would count the same insects again.
- Use the home screen's **Take a photo** or **Add trap photo**. At collection, fill the frame with one side in even light. Keep the camera square. Check for glare or dirt and inspect all the proposed marks. **Enter a count** also works without a photo.
- If the card looks small, choose **Crop to card**, fit the corners around one whole card and select **Rescan card** before correcting the circles. **Undo crop** restores your earlier marks. A crop cannot recover lost detail. Retake a blurry photo.
- Enter the location and dates. **7 days** and **14 days** count back from collection. Use the actual duration. With only one card, save the starting count. **Add next card here** reuses that location.
- On the later card choose **Compare with a spray**. Use a recorded application between the cards. If the previous check is absent, use **Add an earlier card from this spot** with a count or second photo. When events share a date, verify that the earlier card came down before the spray and the next went up afterward. Scoutleaf checks for identical images added together in this form. It cannot reliably catch different crops, repeat photos of one trap or images from previous entries.
- Record the change on the same plants separately. Use **Not checked** or **Unsure** when appropriate. Mention other interventions or changing conditions in **Field notes**. Include material and labor cost for the treated area. Do not add the same spray bill repeatedly across traps.
- **Save & see review** shows the observations. **Break-even estimate** uses sale price minus variable costs per plant before charging for this spray. Only use it when saleable plants are a meaningful unit. The estimate and hypothetical outcome are temporary.

### Interpretation and limits

Daily catch is confirmed adult count divided by elapsed calendar days. Comparisons use the most recent earlier card at the same location. Rates are compared before rounding. A zero starting count has no percentage change. A missing card is never a zero. The app flags ambiguous timing and missing plant checks. It supports one linked treatment per comparison.

A lower adult catch can coexist with immature whiteflies on plants. See [UC IPM on monitoring with sticky traps](https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/monitoring-with-sticky-traps/). Neither these observations nor the break-even scenario establish pesticide effectiveness, avoided damage, crop yield or actual financial return. Scoutleaf offers no pesticide selection, rate, safety, regulatory or application recommendations.

Scoutleaf proposes likely **adult whiteflies on yellow cards**. In Chromium the count was exact on 34 of 74 new photos from the original collection and within two on 57. It marked 11 of 31 photos with zero labels. On a separate 28-photo collection with two whitefly species, it was exact on none and within two on just three. Count dense cards by hand. The bundled photo, 1241, was used in training. Neither test measures performance on your phone.

Open **Scoutleaf-accuracy.html** in the kit to inspect individual predictions against labels. Select **Test my cards** to compare an unseen photo against your own hand count in the current browser and save the differences as an anonymous CSV. See [how to reproduce the audit](docs/audit.md), [all original counts](docs/accuracy.csv) and [the earlier model work](docs/model.md).

## Keep the journal

The journal stores locations, counts, dates, spray details, plant notes and observation source in this browser. It does not store images, correction coordinates, scenario inputs or an account. Choose **Download marked photo** before leaving the review if needed. **Save review → Save image** makes a field note with the location, comparison and current scenario. It leaves out photos, free-text notes and the product name. **Print full review** can include those details. Keep these files private.

Before changing devices or clearing browser storage, choose **Journal → Backup → Download backup**. Keep the unencrypted JSON private. It includes your entries and expected station list. In the new browser, open **Journal → Backup → Choose backup**, check the preview and select **Add to journal**. Matching records are skipped and conflicts block the restore. A backup cannot bring back your photos.

For spreadsheets, use **Export CSV**. It includes field records and spray links. CSV import rejects conflicting rows and skips ambiguous spray matches.

If a browser Back gesture would discard your unsaved check, choose **Cancel** to keep working. You can also move from the entry to its confirmed photo and back. Save before reloading, closing the tab or leaving Scoutleaf. Unsaved checks do not survive a reload.

Work in one tab when possible. If another tab is saving, wait a moment and try again. If the journal has changed, make a copy of the unsaved count and notes before reloading. Check the latest entries before entering them again. Scoutleaf checks the saved copy before each write and uses Web Locks where available. Browsers without locking, including some HTTP phone previews, have weaker protection against simultaneous edits.

Set up locations in walking order in **Station review → Edit station list**. Use the 7, 14 or 30 day view to find gaps. Select **Add card** on a missed station to start with the location filled in.

Use the same browser and address. Storage for standalone files varies by browser. If storage is unavailable, a banner warns that data lasts only in the current tab. An HTTP phone preview needs the computer connected. The website on localhost or HTTPS caches its core files once its service worker is active. The standalone HTML already carries the model, fonts and demo photo. Neither approach syncs data between devices.

Before relying on the website offline, let the first visit finish and test a reload without a connection. The initial install needs enough browser storage for all core files. An interrupted or mixed update keeps the previous complete release. Close all Scoutleaf tabs and reopen the site to switch to a completed update. The separate downloads, archived tools and external links need a connection.

## Build and test

Node.js 22 or later is sufficient for the app and the core tests. No npm install, API key, cloud inference or database is required.

```sh
node build.mjs
npm test
node tools/serve.mjs
```

The build produces `dist/index.html` with local assets, a manifest and service worker, and `dist/offline/Scoutleaf.html` as one double-clickable file. Serve the contents of `dist/` from one HTTPS directory if publishing later. Keep the relative paths. Opening `dist/index.html` as a file can block canvas access. Use the standalone file for that workflow. The three pages in `archive/` preserve the earlier notebook, station sheet and pilot as separate tools.

Optional browser checks exercise touch input, offline cold starts, interrupted upgrades, conflicting tabs, Back and Forward in unsaved checks, file pickers with fixture files, orientation, enlarged text, corrections and printing styles. They require Playwright, Chromium and WebKit. They do not operate a physical camera.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium webkit
npm run test:browser
```

`src/` holds editable views and calculation rules. `model/` contains the local classifier and its weights. `tools/serve.mjs` serves only allowlisted build files. `tools/guide.py` regenerates the PDF with ReportLab, FontTools, Brotli and svglib. `video/render.cjs` records the app with Chromium and FFmpeg. See [the production notes](video/storyboard.md) for the video. To refresh the illustrated example with Playwright, run `NOTE_EXAMPLE=out/Scoutleaf-review.png node tests/field.browser.cjs` after rendering the video. To create a portable kit from scratch, [build the audit](docs/audit.md) as well, then run `python3 tools/package.py`. This includes five checksum-verified public practice photos. Repacking an extracted kit reuses the companion media, photos and report if no replacements have been built.

### Credits

The demo image and five practice photos come from [the corrected yellow sticky trap dataset](https://github.com/md-121/yellow-sticky-traps-dataset) by M. Deserno and A. Briassouli, based on Nieuwenhuizen et al. The dataset's CC0 terms are in `crops/LICENSE`. The audit also includes resized previews from [Pest Sticky Traps by Ciampi et al.](https://zenodo.org/records/7801239) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Attribution and data preparation](crops/AUDIT.md) cover both collections. DM Sans, Instrument Serif and Caveat have their license files in `assets/`. The terminal QR encoder is credited in `tools/vendor/NOTICE.txt`. Nothing from a grower's journal is bundled.
