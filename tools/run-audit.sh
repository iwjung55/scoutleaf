#!/bin/sh
# Run from a workspace with Playwright, both engines and the verified public data.
# Results are resumable when the app, input image and browser version still match.
set -eu
cd "$(dirname "$0")/.."
node build.mjs
python3 crops/fetch_all.py --verify-only
python3 crops/fetch_independent.py
export BENCH_DIR="${BENCH_DIR:-.check/accuracy}"
export BENCH_APP="${BENCH_APP:-dist/offline/Scoutleaf.html}"
docs="${AUDIT_DOCS:-docs}"
report="${AUDIT_HTML:-out/Scoutleaf-accuracy.html}"
for engine in chromium webkit; do
  node tools/measure.cjs "$engine" primary
  node tools/measure.cjs "$engine" independent
done
for engine in chromium webkit; do
  for mode in rotate small medium dim wide wide-crop compressed bright glare shadow; do
    node tools/measure.cjs "$engine" primary "$mode"
  done
done
python3 tools/score.py --stress --lab "$BENCH_DIR" --out "$docs"
python3 tools/report.py --lab "$BENCH_DIR" --docs "$docs" --out "$report"
for engine in chromium webkit; do
  BROWSER="$engine" BROWSER_PATH="" AUDIT_HTML="$report" node tests/audit.browser.cjs
  BROWSER="$engine" BROWSER_PATH="" AUDIT_HTML="$report" node tests/personal.browser.cjs
done
