// The camera-mode play layer (garden-level 13.3). In camera mode the stage does not render its markers, rings and hand orbs
// through React on every frame. The frame loop writes them to the DOM with this painter: one element per item, reused
// from frame to frame and keyed by the item's key. React renders the layer's container once, so no render runs per frame.
// Simulated input keeps its React markers.

/** One element of the layer: its key, the inline style it takes, and its attributes. */
export interface LayerItem {
  readonly key: string;
  readonly style: Readonly<Record<string, string>>;
  readonly attributes: Readonly<Record<string, string>>;
}

/** Writes the items into the layer: reuses the element of each key, adds new ones, and removes the rest. */
export function paintLayer(layer: HTMLElement, items: readonly LayerItem[]): void {
  const existing = new Map<string, HTMLElement>();
  for (const child of Array.from(layer.children)) {
    if (child instanceof HTMLElement && child.dataset.key !== undefined) existing.set(child.dataset.key, child);
  }
  for (const item of items) {
    let element = existing.get(item.key);
    if (element === undefined) {
      element = document.createElement('div');
      element.dataset.key = item.key;
      layer.appendChild(element);
    }
    existing.delete(item.key);
    for (const [name, value] of Object.entries(item.style)) element.style.setProperty(name, value);
    for (const [name, value] of Object.entries(item.attributes)) element.setAttribute(name, value);
  }
  for (const stale of existing.values()) stale.remove();
}
