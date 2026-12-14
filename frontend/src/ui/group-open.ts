// Which groups are open, one answer for every view: a group opened in the Layers panel is open on the Dream Timeline
// and in Objects, and the other way round. A view state, never saved with the movie.

type Listener = () => void;

class OpenGroups extends Set<string> {
  private readonly listeners = new Set<Listener>();
  private queued = false;

  override add(id: string): this {
    if (!this.has(id)) { super.add(id); this.ping(); }
    return this;
  }

  override delete(id: string): boolean {
    const had = super.delete(id);
    if (had) this.ping();
    return had;
  }

  override clear(): void {
    if (!this.size) return;
    super.clear();
    this.ping();
  }

  /** Opens or closes group `id`. */
  toggle(id: string, open = !this.has(id)): void {
    if (open) this.add(id); else this.delete(id);
  }

  /** Called once after any number of changes in one task. */
  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private ping(): void {
    // the constructor of Set calls add before the listeners exist
    if (!this.listeners || this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; for (const fn of this.listeners) fn(); });
  }
}

export const openGroups = new OpenGroups();
