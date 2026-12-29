"use strict";
// Run with node --test tests/detect.test.cjs. No image files or packages required.
// The artificial patches below exercise the pipeline. They do not measure
// insect identification accuracy, detection sensitivity or field performance.
const test = require("node:test");
const assert = require("node:assert/strict");
require("../model/detect.js");
const weights = require("../model/weights.json");
const { propose, predict, score } = globalThis.Whitefly;

const yellow = [230, 190, 25, 255];
const green = [32, 116, 61, 255];
const pale = [240, 225, 210, 255];

function canvas(color = yellow, width = 144, height = 96) {
  const pixels = new Uint8ClampedArray(4 * width * height);
  function rect(x, y, w, h, rgba = pale) {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        pixels.set(rgba, 4 * (row * width + col));
      }
    }
  }
  rect(0, 0, width, height, color);
  return { rect, scan: () => propose(pixels, width, height) };
}

test("uniform yellow card has full coverage and no marks", () => {
  const scan = canvas().scan();
  assert.equal(scan.coverage, 1);
  assert.deepEqual(scan.bounds, [0, 0, 1, 1]);
  assert.equal(scan.overflow, false);
  assert.deepEqual(scan.candidates, []);
  assert.deepEqual(predict(scan, weights), []);
});

test("only the yellow patch contributes to bounds and coverage", () => {
  const img = canvas(green);
  img.rect(36, 24, 72, 48, yellow);
  const scan = img.scan();
  assert.equal(scan.coverage, 0.25);
  assert.deepEqual(scan.bounds, [0.25, 0.25, 0.75, 0.75]);
});

test("isolated bright pixels, dark marks, and a green background do not generate suggestions", () => {
  const card = canvas();
  card.rect(30, 26, 1, 1);
  card.rect(70, 32, 2, 1);
  card.rect(90, 24, 6, 8, [12, 22, 13, 255]);
  assert.deepEqual(card.scan().candidates, []);
  const other = canvas(green);
  other.rect(50, 40, 6, 8);
  const scan = other.scan();
  assert.equal(scan.coverage, 0);
  assert.deepEqual(scan.candidates, []);
  assert.deepEqual(predict(scan, weights), []);
});

test("shipped detector scores separated pale patches and returns normalized centers", () => {
  const img = canvas();
  img.rect(33, 20, 6, 8);
  img.rect(105, 68, 6, 8);
  const scan = img.scan();
  assert.equal(scan.candidates.length, 2);
  assert.equal(scan.overflow, false);
  for (const c of scan.candidates) {
    assert.equal(c.f.length, 28);
    assert.ok(c.f.every(Number.isFinite));
    assert.equal(c.f[0], 48);
    assert.ok(score(c.f, weights) >= weights.cutoff);
  }
  const points = predict(scan, weights);
  assert.deepEqual(points.map(p => [p.x, p.y]), [[0.25, 0.25], [0.75, 0.75]]);
  assert.ok(points.every(p => p.score >= weights.cutoff && p.score <= 1));
  assert.deepEqual(predict(scan, weights), points);
});

test("a valid component can fall below the trained model cutoff", () => {
  const img = canvas();
  img.rect(44, 42, 3, 3);
  const scan = img.scan();
  assert.equal(scan.candidates.length, 1);
  const probability = score(scan.candidates[0].f, weights);
  assert.ok(probability >= 0 && probability < weights.cutoff);
  assert.deepEqual(predict(scan, weights), []);
});

test("threshold is inclusive, higher scores win near-duplicates, distant marks survive", () => {
  const model = { bias: 0, cutoff: 0.5, trees: [[0, 1, [0, 0, -3, 0], 3]] };
  const candidate = (x, y, feature) => ({ x, y, f: [feature] });
  const candidates = [
    candidate(0.25, 0.5, 1),       // exactly 0.5 but close to the better mark
    candidate(0.25, 0.504, 2),     // higher score
    candidate(0.252, 0.504, 1),    // another near duplicate
    candidate(0.75, 0.5, 1),       // far enough and exactly at cutoff
    candidate(0.1, 0.8, 0)         // below cutoff
  ];
  assert.equal(score([1], model), 0.5);
  const points = predict({ candidates }, model);
  assert.deepEqual(points.map(p => [p.x, p.y]), [[0.25, 0.504], [0.75, 0.5]]);
  assert.ok(points[0].score > points[1].score);
});

test("dense repetitive input flags overflow to callers", () => {
  const img = canvas(yellow, 512, 512);
  for (let y = 20; y < 492; y += 7) {
    for (let x = 20; x < 492; x += 7) img.rect(x, y, 2, 2);
  }
  const scan = img.scan();
  assert.equal(scan.overflow, true);
  assert.ok(scan.candidates.length <= 3501);
});
