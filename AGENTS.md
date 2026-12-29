# Scoutleaf development

Keep the main workflow short. Start from one photo or confirmed count. Show a before and after only when there are two comparable fresh cards at the same location with valid dates. Keep a plant check separate from trap counts. A fall in catch is an observation. Break-even scenarios are estimates. Do not infer pesticide efficacy or prescribe a pesticide.

## Parallel work

Give each contributor ownership of an independent area. Keep the shared contracts stable and agree on any change before writing both sides.

| Area | Files | Required check |
| --- | --- | --- |
| Photo review | `src/lens.*`, `model/detect.js` | Check tiny cards, manual zero, touch, cancellation and an edit that is discarded. |
| Interpretation | `src/evidence.js`, `src/report.js` | Check elapsed days, zero baselines, missing leaves and timing. |
| Journal | `src/journal*.js`, `src/round.*`, `src/ledger.js`, `src/reconcile.js` | Check CSV import preview, duplicate handling, data isolation and station gaps. |
| Interaction | `src/app.js`, `src/details.js`, `src/home.*`, `src/*.css` outside other assignments | Check mobile, keyboard, Back and Forward, and reduced motion. |
| Integration | `build.mjs`, `src/common.js`, `src/index.html`, `src/sw.js`, `tools/` | Review source changes, build and run all tests from a clean copy. |

Choose distinct CSS files per task. Work in the editable source. `dist/` is generated. Preserve the earlier tools under `archive/` and keep their storage separate.

Run `node build.mjs` and `npm test` for every change. Run `npm run test:browser` with the optional Playwright setup before presenting. Keep real photos, trap labels, customer records and credentials out of commits. Use only the included sample or synthetic test inputs. A review can download a marked photo at the user's request. Never add it to the journal, browser history or analytics.
