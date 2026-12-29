# Watch one card through Scoutleaf

The screen recording is silent so a person can present it live. There are 48 half-second beats at 120 BPM, or 24 seconds at 30 frames per second. The running offline app supplies every screen. The only overlays are a pointer and a click ring. Camera framing stays fixed on a 1280 by 720 CSS-pixel desktop at 1.5x density.

| Time in seconds | Visible action |
| --- | --- |
| 0 to 3 | The illustrated yellow card draws itself beside the opening question. |
| 3 to 6 | Scroll to the marked photograph. Choose Try this photo. |
| 6 to 10 | Review the detector’s own circles. Confirm the count. |
| 10 to 14 | Read the result for two seven-day cards. Scroll down to the daily rates and cost. |
| 14 to 19 | Enter a hypothetical 30 saleable plants. The app calculates the difference from break-even. |
| 19 to 24 | Open the demo journal, then leave practice mode. The notebook returns to the opening sketch. |

Run `node build.mjs` then `node video/render.cjs` with Playwright and Chromium installed, plus FFmpeg on PATH. The render writes `out/launch.mp4`, `out/launch.gif` and `video/facts.md`. Set `BROWSER_PATH` for a nonstandard Chromium installation. The film ends on the offline product with its own Try the demo button. There is no public repository or hosted URL in the film.
