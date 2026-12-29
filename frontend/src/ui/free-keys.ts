// A card on the Stage that does not keep the keyboard: a box ticked or a slider moved with the pointer lets go of it, so
// Undo, Delete and the other shortcuts work at once, and a press beside the card ends a number that is being typed.
export function freeKeys(card: HTMLElement): void {
  const held = (): HTMLInputElement | null => { const n = document.activeElement; return n instanceof HTMLInputElement && card.contains(n) ? n : null; };
  card.addEventListener('click', (e) => {
    // a click made with the keyboard has no count: who goes through the card by Tab stays where they are
    if (e.detail) setTimeout(() => { const n = held(); if (n && (n.type === 'checkbox' || n.type === 'range')) n.blur(); });
  });
  window.addEventListener('pointerdown', (e) => { if (!card.contains(e.target as Node)) held()?.blur(); }, true);
}
