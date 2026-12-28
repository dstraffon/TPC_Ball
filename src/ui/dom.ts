/**
 * Changes to the page that only happen when there is something to change. The race screen
 * is filled in on every frame, and even writing the same words again makes the browser,
 * and any extension that watches the page, go over them once more.
 */

const shown = new WeakMap<Element, string>();
/** Sets markup, and says whether it was new. */
export function markup(e: Element, s: string): boolean {
  if (shown.get(e) === s) return false;
  shown.set(e, s);
  e.innerHTML = s;
  return true;
}
/** The markup last set with `markup`. */
export const markupOf = (e: Element) => shown.get(e) ?? '';

export function text(e: Element, s: string) {
  if (e.textContent !== s) e.textContent = s;
}
export function hide(e: HTMLElement, on: boolean) {
  if (e.hidden !== on) e.hidden = on;
}
export function attr(e: Element, name: string, value: string) {
  if (e.getAttribute(name) !== value) e.setAttribute(name, value);
}

const styles = new WeakMap<Element, Map<string, string>>();
/** Sets one style property. Browsers rewrite some values, so it goes by what was asked for last. */
export function css(e: HTMLElement | SVGElement, name: string, value: string) {
  let of = styles.get(e);
  if (!of) styles.set(e, (of = new Map()));
  if (of.get(name) === value) return;
  of.set(name, value);
  e.style.setProperty(name, value);
}
