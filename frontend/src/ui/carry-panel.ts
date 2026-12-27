// A card on the Stage that is carried by its title, so it can lie clear of the picture. Where it is goes into two CSS
// variables; the card's own styles keep it on the Stage.
export function carryPanel(panel: HTMLElement, title: HTMLElement): void {
  let from: { id: number; dx: number; dy: number } | null = null;
  title.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const r = panel.getBoundingClientRect();
    from = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    title.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  title.addEventListener('pointermove', (e) => {
    const on = panel.offsetParent;
    if (!from || e.pointerId !== from.id || !on) return;
    const r = on.getBoundingClientRect();
    panel.style.setProperty('--fm-bc-x', `${Math.round(e.clientX - from.dx - r.left)}px`);
    panel.style.setProperty('--fm-bc-y', `${Math.round(e.clientY - from.dy - r.top)}px`);
  });
  const drop = (e: PointerEvent): void => { if (from?.id === e.pointerId) from = null; };
  title.addEventListener('pointerup', drop);
  title.addEventListener('pointercancel', drop);
}
