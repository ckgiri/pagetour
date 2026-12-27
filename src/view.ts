import { place, shade, type Box, type Side } from './place.js';

const CSS = `
:host {
  all: initial !important;
  position: fixed !important;
  inset: 0 !important;
  z-index: 2147483647 !important;
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  pointer-events: none !important;
  font-family: inherit !important;
}
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
path { fill: var(--pagetour-shade, rgb(0 0 0 / 55%)); fill-rule: evenodd; pointer-events: auto; }
.block { position: absolute; pointer-events: auto; }
.card {
  position: absolute;
  box-sizing: border-box;
  width: max-content;
  max-width: min(var(--pagetour-width, 340px), 100vw - 16px);
  max-height: calc(100vh - 16px);
  overflow: auto;
  padding: 16px;
  pointer-events: auto;
  color: var(--pagetour-color, #1b1f24);
  background: var(--pagetour-background, #fff);
  border-radius: var(--pagetour-radius, 10px);
  box-shadow: 0 8px 30px rgb(0 0 0 / 30%);
  font-size: 15px;
  line-height: 1.5;
}
.card:focus { outline: none; }
h2 { margin: 0 28px 6px 0; font-size: 17px; line-height: 1.3; }
p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
h2:empty, p:empty { display: none; }
footer { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.progress { margin-inline-end: auto; font-size: 13px; opacity: 0.75; }
button {
  padding: 6px 14px;
  font: inherit;
  font-size: 14px;
  color: inherit;
  background: none;
  border: 1px solid currentColor;
  border-radius: 6px;
  cursor: pointer;
}
button:focus-visible { outline: 3px solid var(--pagetour-accent, #0b5fff); outline-offset: 2px; }
.next { color: var(--pagetour-accent-color, #fff); background: var(--pagetour-accent, #0b5fff); border-color: transparent; }
.close {
  position: absolute;
  top: 8px;
  inset-inline-end: 8px;
  width: 30px;
  height: 30px;
  padding: 0;
  font-size: 20px;
  line-height: 1;
  border: 0;
}
[hidden] { display: none; }
`;

export interface Labels {
  next: string;
  back: string;
  done: string;
  close: string;
  /** The text for the position, such as "2 of 5". */
  progress: (step: number, total: number) => string;
}

export interface Actions {
  next: () => void;
  back: () => void;
  close: () => void;
}

export interface Page {
  target: Element | null;
  title: string;
  text: string;
  content: Node | null;
  side: Side | undefined;
  padding: number;
  interactive: boolean;
  first: boolean;
  last: boolean;
  progress: string;
}

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';

const isEditable = (element: EventTarget | undefined) =>
  element instanceof HTMLElement && (element.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(element.tagName));

/** The dark layer and the card. They live in a shadow root, so styles of the page do not change them. */
export class View {
  readonly #host = document.createElement('page-tour');
  readonly #svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  readonly #path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  readonly #block = document.createElement('div');
  readonly #card = document.createElement('div');
  readonly #title = document.createElement('h2');
  readonly #text = document.createElement('p');
  readonly #progress = document.createElement('span');
  readonly #back = document.createElement('button');
  readonly #next = document.createElement('button');
  readonly #close = document.createElement('button');
  readonly #labels: Labels;
  readonly #actions: Actions;
  readonly #focusBefore = document.activeElement;
  #page: Page | undefined;
  #frame = 0;
  #lastLayout = '';

  constructor(labels: Labels, actions: Actions) {
    this.#labels = labels;
    this.#actions = actions;
    const root = this.#host.attachShadow({ mode: 'open' });
    // A style element would be blocked by a strict Content Security Policy.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    this.#svg.setAttribute('aria-hidden', 'true');
    this.#svg.append(this.#path);
    this.#block.className = 'block';
    this.#card.className = 'card';
    this.#card.setAttribute('part', 'card');
    this.#card.setAttribute('role', 'dialog');
    this.#card.setAttribute('aria-labelledby', 'title');
    this.#card.setAttribute('aria-describedby', 'text');
    this.#card.tabIndex = -1;
    this.#title.id = 'title';
    this.#text.id = 'text';
    this.#progress.className = 'progress';
    this.#back.className = 'back';
    this.#back.textContent = labels.back;
    this.#next.className = 'next';
    this.#close.className = 'close';
    this.#close.textContent = '×';
    this.#close.setAttribute('aria-label', labels.close);
    for (const button of [this.#back, this.#next, this.#close]) {
      button.type = 'button';
      button.setAttribute('part', `button ${button.className}`);
    }
    this.#back.addEventListener('click', actions.back);
    this.#next.addEventListener('click', actions.next);
    this.#close.addEventListener('click', actions.close);
    const footer = document.createElement('footer');
    footer.append(this.#progress, this.#back, this.#next);
    this.#card.append(this.#title, this.#text, document.createElement('slot'), footer, this.#close);
    root.append(this.#svg, this.#block, this.#card);
    document.addEventListener('keydown', this.#onKey, true);
  }

  show(page: Page): void {
    this.#page = page;
    this.#title.textContent = page.title;
    this.#text.textContent = page.text;
    if (page.title) this.#card.removeAttribute('aria-label');
    else this.#card.setAttribute('aria-label', page.progress);
    this.#card.setAttribute('aria-modal', String(!page.interactive));
    this.#host.replaceChildren(...(page.content ? [page.content] : []));
    this.#progress.textContent = page.progress;
    this.#progress.hidden = page.first && page.last;
    this.#back.hidden = page.first;
    this.#next.textContent = page.last ? this.#labels.done : this.#labels.next;

    // While a modal dialog is open, everything outside of it is switched off.
    const parent = page.target?.closest('dialog[open]') ?? document.body;
    if (this.#host.parentNode !== parent) parent.append(this.#host);
    this.#raise();
    this.#scroll(page);
    this.#lastLayout = '';
    cancelAnimationFrame(this.#frame);
    this.#follow();
    this.#card.scrollTop = 0;
    this.#card.focus({ preventScroll: true });
  }

  remove(): void {
    cancelAnimationFrame(this.#frame);
    document.removeEventListener('keydown', this.#onKey, true);
    const hadFocus = this.#host.shadowRoot?.activeElement || this.#host.contains(document.activeElement);
    this.#host.remove();
    if (hadFocus && this.#focusBefore instanceof HTMLElement) this.#focusBefore.focus({ preventScroll: true });
  }

  /** Puts the tour above other elements in the top layer of the browser, such as popovers. */
  #raise(): void {
    if (typeof this.#host.showPopover !== 'function') return;
    this.#host.popover = 'manual';
    if (this.#host.matches(':popover-open')) this.#host.hidePopover();
    this.#host.showPopover();
  }

  #scroll({ target }: Page): void {
    if (!target) return;
    const { top, bottom, left, right, height } = target.getBoundingClientRect();
    const { innerHeight, innerWidth } = window;
    if (top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      block: height > innerHeight / 2 ? 'start' : 'center',
      inline: 'nearest',
      behavior: calm ? 'instant' : 'smooth',
    });
  }

  /** Checks the position before each frame, because pages scroll, load images and move elements. */
  readonly #follow = (): void => {
    this.#frame = requestAnimationFrame(this.#follow);
    this.#layout();
  };

  #layout(): void {
    const page = this.#page;
    if (!page) return;
    const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const card = { width: this.#card.offsetWidth, height: this.#card.offsetHeight };
    let hole: Box | undefined;
    if (page.target?.isConnected) {
      const { x, y, width, height } = page.target.getBoundingClientRect();
      const { padding } = page;
      if (width > 0 && height > 0) {
        hole = { x: x - padding, y: y - padding, width: width + 2 * padding, height: height + 2 * padding };
      }
    }
    const layout = JSON.stringify([view, card, hole]);
    if (layout === this.#lastLayout) return;
    this.#lastLayout = layout;

    this.#path.setAttribute('d', shade({ width: window.innerWidth, height: view.height }, hole, 6));
    this.#block.hidden = !hole || page.interactive;
    if (hole) move(this.#block, hole);
    const position = hole
      ? place(hole, card, view, page.side)
      : { x: (view.width - card.width) / 2, y: (view.height - card.height) / 2 };
    move(this.#card, position);
  }

  readonly #onKey = (event: KeyboardEvent): void => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.#actions.close();
      return;
    }
    if (event.key === 'Tab') {
      this.#keepFocus(event);
      return;
    }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    // In a text field, the arrow keys move the cursor. On the page, they stay with an interactive step.
    if (isEditable(event.composedPath()[0]) || (this.#page?.interactive && !event.composedPath().includes(this.#host)))
      return;
    event.preventDefault();
    const rightToLeft = getComputedStyle(this.#card).direction === 'rtl';
    if ((event.key === 'ArrowRight') !== rightToLeft) this.#actions.next();
    else if (!this.#page?.first) this.#actions.back();
  };

  /** Keeps the Tab key inside of the card, except in steps that allow using the page. */
  #keepFocus(event: KeyboardEvent): void {
    if (this.#page?.interactive) return;
    const content = [...this.#host.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const list = [...content, this.#back, this.#next, this.#close].filter(
      (element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0,
    );
    const active = this.#host.shadowRoot?.activeElement ?? document.activeElement;
    const index = list.indexOf(active as HTMLElement);
    const next = event.shiftKey ? (index <= 0 ? list.length - 1 : index - 1) : (index + 1) % list.length;
    event.preventDefault();
    list[next]?.focus();
  }
}

function move(element: HTMLElement, box: { x: number; y: number; width?: number; height?: number }): void {
  element.style.left = `${box.x}px`;
  element.style.top = `${box.y}px`;
  if (box.width !== undefined) element.style.width = `${box.width}px`;
  if (box.height !== undefined) element.style.height = `${box.height}px`;
}
