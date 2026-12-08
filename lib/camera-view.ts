/**
 * What the selfie circle shows, and what the camera saves.
 *
 * Phone sensors are 4:3. A 16:9 stream held upright crops away a quarter of
 * the sensor's width: the area beside the face. The anti-spoofing model on
 * the server needs that area, so the page asks for 4:3 and saves the whole
 * frame.
 *
 * The circle shows the largest square in the middle of the frame: the whole
 * short side, with no extra zoom. (It used to zoom a 4:3 stream in to look
 * like 16:9, which made the face fill too much of the circle.)
 *
 * The face-size rule ("move closer" / "move back") is measured on a 16:9
 * view. `faceScale` converts a width measured in the circle to that view, so
 * the rule asks for the same distance from the phone whatever the stream's
 * shape. On a 4:3 stream the face just looks smaller in the circle, with more
 * room around it.
 *
 * Kept free of React so it can be unit tested with plain Node.
 */

/** The face-size rule's view: a square this fraction of the frame's long side (what 16:9 showed). */
export const CIRCLE_VIEW_OF_LONG_SIDE = 9 / 16

export type CircleView = {
  /** Side of the square the circle shows, in video pixels. */
  side: number
  /** Top-left corner of that square, in video pixels. */
  sx: number
  sy: number
  /**
   * Multiply a width measured in the circle (0-1) by this before comparing it
   * with the face-size limits. 1 for a 16:9 stream, 4/3 for a 4:3 stream.
   */
  faceScale: number
}

export function circleView(videoWidth: number, videoHeight: number): CircleView {
  const short = Math.min(videoWidth, videoHeight)
  const long = Math.max(videoWidth, videoHeight)
  if (short <= 0) return { side: 0, sx: 0, sy: 0, faceScale: 1 }
  const side = short
  const sizeRuleSide = Math.min(short, long * CIRCLE_VIEW_OF_LONG_SIDE)
  return {
    side,
    sx: (videoWidth - side) / 2,
    sy: (videoHeight - side) / 2,
    faceScale: side / sizeRuleSide,
  }
}

/** A landmark (0-1 across the whole video) in circle coordinates (0-1 across the square). */
export function toCircle(view: CircleView, videoWidth: number, videoHeight: number, x: number, y: number) {
  return {
    x: (x * videoWidth - view.sx) / view.side,
    y: (y * videoHeight - view.sy) / view.side,
  }
}

/**
 * Size to save a frame at: the whole frame, scaled down so its long side is
 * at most `maxLongSide`. Using the long side keeps the face as many pixels
 * as before, whether the stream is 16:9 or 4:3.
 */
export function snapshotSize(videoWidth: number, videoHeight: number, maxLongSide: number) {
  const long = Math.max(videoWidth, videoHeight)
  const scale = long > maxLongSide ? maxLongSide / long : 1
  return { width: Math.round(videoWidth * scale), height: Math.round(videoHeight * scale) }
}
