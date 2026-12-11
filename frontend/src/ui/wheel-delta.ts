/** Wheel distance in pixels, whatever unit the event uses (lines in some browsers, pages on some mice). */
export function wheelPixels(e: WheelEvent): { x: number; y: number } {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  return { x: e.deltaX * unit, y: e.deltaY * unit };
}

/** The one wheel distance that counts: the larger of the two. Shift turns a mouse wheel sideways in Chromium and
 *  WebKit (the distance arrives in deltaX) but not in every browser (it stays in deltaY), so neither may be assumed. */
export function wheelAlong(e: WheelEvent): number {
  const { x, y } = wheelPixels(e);
  return Math.abs(x) > Math.abs(y) ? x : y;
}
