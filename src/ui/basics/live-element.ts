/** Makes a plain element, for parts of the page that are written once. */
export function makeElement(className: string, html = '', tag = 'div'): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.innerHTML = html;
  return element;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const prefersCalm = (): boolean => calm.matches;

/** An element that remembers what it was last told, so that telling it again costs nothing. */
export class LiveElement {
  readonly node: HTMLElement | SVGElement;
  private readonly dataset: Record<string, string> = {};
  private readonly styles: Record<string, string> = {};
  private readonly attributes: Record<string, string> = {};
  private content: string | undefined;

  constructor(node: HTMLElement | SVGElement) {
    this.node = node;
  }

  /** Hiding is up to the stylesheet, by way of data-on. */
  show(isShown: boolean): void {
    this.setData('on', isShown ? '1' : '0');
  }

  get isShown(): boolean {
    return this.dataset.on === '1';
  }

  data(name: string): string | undefined {
    return this.dataset[name];
  }

  setData(name: string, value: string): void {
    if (this.dataset[name] === value) return;
    this.dataset[name] = value;
    this.node.dataset[name] = value;
  }

  /** Any CSS property by its CSS name, custom ones included. */
  setStyle(property: string, value: string): void {
    if (this.styles[property] === value) return;
    this.styles[property] = value;
    this.node.style.setProperty(property, value);
  }

  setAttribute(name: string, value: string): void {
    if (this.attributes[name] === value) return;
    this.attributes[name] = value;
    this.node.setAttribute(name, value);
  }

  setHtml(html: string): void {
    if (this.content === html) return;
    this.content = html;
    this.node.innerHTML = html;
  }

  /** Shows it anew, running any animation that comes with that again from its start. */
  showAgain(): void {
    this.show(false);
    this.noticeChanges();
    this.show(true);
  }

  /** Runs the animation that belongs to a class again from its start. */
  replay(className: string): void {
    if (prefersCalm()) return;
    this.node.classList.remove(className);
    this.noticeChanges();
    this.node.classList.add(className);
  }

  /** Asking for the animations makes the browser act on what was written so far, without laying out the page. */
  private noticeChanges(): void {
    this.node.getAnimations();
  }
}

export const makeLive = (className: string, html = '', tag = 'div'): LiveElement =>
  new LiveElement(makeElement(className, html, tag));
