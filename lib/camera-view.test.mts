// Run with: pnpm test  (uses Node's built-in test runner)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { circleView, snapshotSize, toCircle } from "./camera-view.ts";

describe("circleView", () => {
  test("a 16:9 stream held upright looks exactly as before", () => {
    assert.deepEqual(circleView(1080, 1920), { side: 1080, sx: 0, sy: 420, zoom: 1 });
  });

  test("a 4:3 stream held upright is zoomed to the same view", () => {
    const v = circleView(1440, 1920);
    assert.equal(v.side, 1080);
    assert.equal(v.sx, 180);
    assert.equal(v.sy, 420);
    assert.ok(Math.abs(v.zoom - 4 / 3) < 1e-9);
  });

  test("landscape works the same way", () => {
    assert.deepEqual(circleView(1920, 1080), { side: 1080, sx: 420, sy: 0, zoom: 1 });
    assert.equal(circleView(1920, 1440).side, 1080);
  });

  test("a square or odd stream never zooms out", () => {
    assert.equal(circleView(1000, 1000).zoom >= 1, true);
    assert.deepEqual(circleView(0, 0), { side: 0, sx: 0, sy: 0, zoom: 1 });
  });
});

describe("toCircle", () => {
  test("the centre of the video is the centre of the circle", () => {
    const v = circleView(1440, 1920);
    assert.deepEqual(toCircle(v, 1440, 1920, 0.5, 0.5), { x: 0.5, y: 0.5 });
  });

  test("a face fills the same part of the circle with 16:9 and 4:3", () => {
    // Same face, same distance: 400 px wide on a 1080 px wide 16:9 frame;
    // the 4:3 frame adds 180 px on each side.
    const narrow = circleView(1080, 1920);
    const wide = circleView(1440, 1920);
    const a = toCircle(narrow, 1080, 1920, 340 / 1080, 0.5).x;
    const b = toCircle(wide, 1440, 1920, (340 + 180) / 1440, 0.5).x;
    assert.ok(Math.abs(a - b) < 1e-9);
  });
});

describe("snapshotSize", () => {
  test("keeps the long side as before", () => {
    assert.deepEqual(snapshotSize(1080, 1920, 1280), { width: 720, height: 1280 });
    assert.deepEqual(snapshotSize(1440, 1920, 1280), { width: 960, height: 1280 });
    assert.deepEqual(snapshotSize(1440, 1920, 1920), { width: 1440, height: 1920 });
    assert.deepEqual(snapshotSize(640, 480, 1280), { width: 640, height: 480 });
  });
});
