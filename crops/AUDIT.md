# Photo sources and audit splits

The new same-source check has **74 photos**. The separate Pest Sticky Traps check has **28 photos**. Keep the results separate. The collections differ in species, label format and the number of insects per photo.

## Get the public data

From the project root, use Python 3.13 or later. The two downloaders need only the standard library. Allow about 1.1 GiB for both datasets, including the independent archive. The photos and annotation files stay in ignored folders and are unnecessary for the offline app.

```sh
python3 crops/fetch_all.py
python3 crops/fetch_independent.py
```

Rerun either command to reuse verified files. For a Python installation on macOS missing a certificate bundle, use `export SSL_CERT_FILE=/etc/ssl/cert.pem` if that system bundle exists. Leave TLS verification enabled.

`python3 crops/fetch_all.py --verify-only` checks the local primary data offline. Add `--source` for an online comparison of each file's size and Git blob ID against the pinned GitHub tree. Add `--pixels` with Pillow installed for pixel duplication, orientation and capture-date checks. We used Pillow 13.0.0. The independent downloader verifies the ZIP by SHA-256 and builds `.check/independent/manifest.json` from the original JPEGs and CSVs.

## Corrected Yellow Sticky Traps

M. Deserno and A. Briassouli, with C. Vey, [corrected dataset](https://github.com/md-121/yellow-sticky-traps-dataset/tree/89509c79ee485450606f9e3d11d1ed75dc6e29e9), based on [Nieuwenhuizen et al.](https://doi.org/10.4121/uuid:8b8ba63a-1010-4de7-a7fb-6f9e3baf128e). The [CC0 dedication](LICENSE) covers this collection. We used the unmodified images and counted only the `WF` boxes for greenhouse whiteflies (*Trialeurodes vaporariorum*). Each Pascal VOC XML file pairs with the JPEG of the same numeric ID.

[The audit split](audit-splits.json) preserves the original [training and initial evaluation](expanded.json) and [additional evaluation](extra.json) IDs. A block is the ID divided by ten, rounded down. We assigned the remaining IDs by block before scoring. The [original checksums](SHA256SUMS) cover 126 image and XML pairs, and [the supplement](SHA256SUMS.additional) covers the remaining 158 pairs.

| Group | Photos | Whitefly labels | Photos with zero whitefly labels | Use |
| --- | ---: | ---: | ---: | --- |
| train | 56 | 1,310 | 12 | Model fitting, including the bundled demo photo 1241 |
| test | 28 | 353 | 11 | Initial evaluation, also used in development |
| extra | 42 | 770 | 19 | Prior follow-up evaluation |
| unseen | 70 | 1,356 | 31 | Remaining IDs in the 14 evaluation blocks |
| tail | 4 | 189 | 0 | IDs 1280 through 1283, outside the original blocks |
| related | 84 | 1,829 | 21 | Remaining IDs within training blocks, kept separate |
| All | 284 | 5,807 | 94 | Inventory only |

**Unseen plus tail** contains 1,545 labels. All 74 photos are outside the training blocks. Their dates overlap with training on 31 photos according to EXIF. The full collection has 284 unique JPEG checksums, decoded RGB hashes and capture timestamps across 40 dates. All are 5184 × 3456 pixels. The camera models in EXIF are Canon EOS 700D and 550D. File uniqueness cannot establish separate farms or exclude repeated views of a trap.

## Independent Pest Sticky Traps

L. Ciampi, V. Zeni, L. Incrocci, A. Canale, G. Benelli, F. Falchi, G. Amato and S. Chessa, [Pest Sticky Traps, 2023](https://doi.org/10.5281/zenodo.7801239), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See their [paper in Ecological Informatics](https://doi.org/10.1016/j.ecoinf.2023.102384). This archive contains original photos and expert point annotations that combine *Bemisia tabaci* and *Trialeurodes vaporariorum* into class 0.

| Source folder | Photos | Whitefly points | Per photo |
| --- | ---: | ---: | ---: |
| train | 20 | 10,039 | 1–2,667 |
| test | 8 | 6,966 | 1–3,686 |
| All | 28 | 17,005 | 1–3,686 |

These folder names come from the authors. Neither group was used to fit the original Scoutleaf model. All 28 JPEGs have distinct file hashes and none match the primary set. The photos are unchanged. The local manifest prefixes IDs with `pst_` and records pixel coordinates in `[X, Y]` order from the named CSV fields, which appear in `Y,X` order on disk. All points fit the source dimensions. DSC0061.JPG is 3944 × 2817, while the other 27 are 4288 × 2848.

Compare automatic totals against the number of labeled points. There are no boxes for the primary matching rule and no empty cards to estimate false alarms at zero. A request for manual counting has no automatic total. Report its frequency separately, leave its error undefined and use the same scored photos for direct browser comparisons. Both sources contain camera photos and cannot establish performance for ordinary phone captures.
