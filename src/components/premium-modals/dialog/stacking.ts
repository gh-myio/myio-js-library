/**
 * z-index for a dialog overlay appended to `target`.
 *
 * Dialogs mounted inside another modal (e.g. the Settings modal passes its own
 * overlay as `container`) must sit above every sibling already in that
 * container. The Settings overlay uses z-index 9999999, so a fixed baseline
 * (10500) put the confirmation dialog BEHIND the modal: invisible, with the
 * save flow waiting on it forever.
 *
 * Returns max(baseline, highest numeric z-index among target's children + 1).
 */
export function resolveOverlayZIndex(target: HTMLElement, baseline: number): number {
  let highest = baseline - 1;
  const children = Array.from(target.children) as HTMLElement[];
  for (const child of children) {
    const raw = child.style?.zIndex || (typeof getComputedStyle === 'function' ? getComputedStyle(child).zIndex : '');
    const z = Number.parseInt(raw, 10);
    if (Number.isFinite(z) && z > highest) highest = z;
  }
  return Math.max(baseline, highest + 1);
}
