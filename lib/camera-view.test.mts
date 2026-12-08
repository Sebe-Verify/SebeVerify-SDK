// Run with: pnpm test  (uses Node's built-in test runner)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { circleView, snapshotSize, toCircle } from "./camera-view.ts";

describe("circleView", () => {
  test("a 16:9 stream held upright looks exactly as before", () => {
    assert.deepEqual(circleView(1080, 1920), { side: 1080, sx: 0, sy: 420, faceScale: 1 });
  });

  test("a 4:3 stream shows its whole width, with no zoom", () => {
    const v = circleView(1440, 1920);
    assert.equal(v.side, 1440);
    assert.equal(v.sx, 0);
    assert.equal(v.sy, 240);
    assert.ok(Math.abs(v.faceScale - 4 / 3) < 1e-9);
  });

  test("landscape works the same way", () => {
    assert.deepEqual(circleView(1920, 1080), { side: 1080, sx: 420, sy: 0, faceScale: 1 });
    assert.equal(circleView(1920, 1440).side, 1440);
  });

  test("a square or empty stream", () => {
    // The size rule's view of a square frame was 9/16 of it, as before.
    const square = circleView(1000, 1000);
    assert.equal(square.side, 1000);
    assert.ok(Math.abs(square.faceScale - 16 / 9) < 1e-9);
    assert.deepEqual(circleView(0, 0), { side: 0, sx: 0, sy: 0, faceScale: 1 });
  });
});

describe("toCircle", () => {
  test("the centre of the video is the centre of the circle", () => {
    const v = circleView(1440, 1920);
    assert.deepEqual(toCircle(v, 1440, 1920, 0.5, 0.5), { x: 0.5, y: 0.5 });
  });

  test("the same face at the same distance passes the size rule on 16:9 and 4:3", () => {
    // 400 px wide on a 1080 px wide 16:9 frame; the 4:3 frame adds 180 px on
    // each side, so the face looks smaller in the circle ...
    const narrow = circleView(1080, 1920);
    const wide = circleView(1440, 1920);
    const widthIn = (v: ReturnType<typeof circleView>, w: number, left: number) =>
      toCircle(v, w, 1920, (left + 400) / w, 0.5).x - toCircle(v, w, 1920, left / w, 0.5).x;
    const a = widthIn(narrow, 1080, 340);
    const b = widthIn(wide, 1440, 340 + 180);
    assert.ok(b < a);
    // ... but measures the same once scaled, so the user holds the phone where they did.
    assert.ok(Math.abs(a * narrow.faceScale - b * wide.faceScale) < 1e-9);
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
