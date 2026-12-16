// Pictures imported onto board panels, decoded once per asset and shared by the board, the animatic and the Stage
// reference. A picture still decoding draws as nothing; whoever drew it is told when it is ready.

type Blobs = { get(id: string): Blob | undefined };

const ready = new Map<string, ImageBitmap>();
const pending = new Set<string>();
const failed = new Set<string>();
const waiters = new Set<() => void>();

export function boardImage(blobs: Blobs, id: string | undefined): ImageBitmap | null {
  if (!id) return null;
  const hit = ready.get(id);
  if (hit) return hit;
  if (pending.has(id) || failed.has(id)) return null;
  const blob = blobs.get(id);
  if (!blob) return null;
  pending.add(id);
  createImageBitmap(blob).then((bmp) => { ready.set(id, bmp); }, () => { failed.add(id); }).finally(() => {
    pending.delete(id);
    for (const fn of waiters) fn();
  });
  return null;
}

/** True when the picture is decoded or cannot be, so a cached drawing of it is final. */
export const boardImageSettled = (id: string | undefined): boolean => !id || ready.has(id) || failed.has(id);

export function onBoardImage(fn: () => void): () => void {
  waiters.add(fn);
  return () => waiters.delete(fn);
}
