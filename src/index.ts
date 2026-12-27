import type { Side } from './place.js';
import { View, type Labels } from './view.js';

export type { Labels, Side };

/** A CSS selector, an element, or a function that finds the element. */
export type Target = string | Element | (() => Element | null | undefined);

export interface Step {
  /** The element to highlight. Without it, the card appears in the middle of the window. */
  target?: Target;
  title?: string;
  /** Plain text. HTML in it is shown as text. */
  text?: string;
  /** An element of your own, shown below the text. */
  content?: Node | (() => Node);
  /** Where the card should be. Another side is used when there is no space. */
  side?: Side;
  /** Let people use the highlighted element during this step. Default: false. */
  interactive?: boolean;
  /** Space around the highlighted element in pixels. Default: 6. */
  padding?: number;
  /** Milliseconds to wait for the element to appear. A step without its element is skipped. Default: 0. */
  wait?: number;
  /** Runs before the step appears, for example to open a menu. */
  before?: () => unknown;
}

export interface TourOptions {
  /** Texts for the buttons, for other languages. */
  labels?: Partial<Labels>;
  /** Called when a step appears. */
  onStep?: (step: Step, index: number) => void;
}

export interface TourResult {
  /** True when the last step was finished, and false when the tour was closed early. */
  completed: boolean;
  /** The step that was shown last, counted from 0. It is -1 when no step was shown. */
  lastStep: number;
}

export interface Tour {
  /** Starts the tour. The promise resolves when it ends. */
  start(index?: number): Promise<TourResult>;
  /** Starts the tour only if this browser has not shown it before. Otherwise it gives null. */
  startOnce(name: string): Promise<TourResult | null>;
  next(): void;
  back(): void;
  /** Goes to a step, counted from 0. */
  goTo(index: number): void;
  /** Closes the tour early. */
  stop(): void;
  readonly running: boolean;
}

const LABELS: Labels = {
  next: 'Next',
  back: 'Back',
  done: 'Done',
  close: 'Close',
  progress: (step, total) => `${step} of ${total}`,
};

const isVisible = (element: Element) => element.getClientRects().length > 0;

function find(target: Target): Element | null {
  const element =
    typeof target === 'string' ? document.querySelector(target) : typeof target === 'function' ? target() : target;
  return element?.isConnected && isVisible(element) ? element : null;
}

/** Only one tour is visible at a time. */
let active: { stop: () => void } | undefined;

/** Makes a tour. Nothing appears before `start()`. */
export function createTour(steps: Step[], options: TourOptions = {}): Tour {
  if (!Array.isArray(steps) || steps.length === 0) throw new TypeError('pagetour: a tour needs at least one step.');
  const labels = { ...LABELS, ...options.labels };

  let view: View | undefined;
  let finish: ((completed: boolean, error?: unknown) => void) | undefined;
  let shown = -1;
  /** Counts the moves. A step that is still waiting gives up when a newer move exists. */
  let moves = 0;
  /** The step that is being prepared. A second click on the same button must not run its `before` again. */
  let preparing: number | undefined;

  const waitFor = async (target: Target, time: number, move: number): Promise<Element | null> => {
    const end = performance.now() + time;
    for (;;) {
      const element = find(target);
      if (element || performance.now() >= end || move !== moves) return element;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  const go = async (index: number, direction: 1 | -1): Promise<void> => {
    const move = ++moves;
    for (; index >= 0; index += direction) {
      const step = steps[index];
      if (!step) {
        // The end is only reached by someone who has seen a step.
        finish?.(shown >= 0);
        return;
      }
      await step.before?.();
      if (move !== moves) return;
      const target = step.target === undefined ? null : await waitFor(step.target, step.wait ?? 0, move);
      if (move !== moves) return;
      if (step.target !== undefined && !target) continue;
      shown = index;
      view ??= new View(labels, tour);
      view.show({
        target,
        title: step.title ?? '',
        text: step.text ?? '',
        content: typeof step.content === 'function' ? step.content() : (step.content ?? null),
        side: step.side,
        padding: step.padding ?? 6,
        interactive: step.interactive ?? false,
        first: index === 0,
        last: index === steps.length - 1,
        progress: labels.progress(index + 1, steps.length),
      });
      options.onStep?.(step, index);
      return;
    }
  };
  const run = (index: number, direction: 1 | -1): void => {
    if (!finish || index === preparing) return;
    preparing = index;
    go(index, direction)
      .catch((error: unknown) => finish?.(false, error))
      .finally(() => {
        if (preparing === index) preparing = undefined;
      });
  };

  const tour = {
    start(index = 0): Promise<TourResult> {
      active?.stop();
      active = tour;
      shown = -1;
      return new Promise((resolve, reject) => {
        finish = (completed, error) => {
          finish = undefined;
          preparing = undefined;
          moves++;
          if (active === tour) active = undefined;
          view?.remove();
          view = undefined;
          if (error === undefined) resolve({ completed, lastStep: shown });
          // The caller gets the error as it was thrown.
          else reject(error);
        };
        run(index, 1);
      });
    },
    async startOnce(name: string): Promise<TourResult | null> {
      const key = `pagetour:${name}`;
      // Some privacy settings block the storage. The tour appears then.
      const storage = (use: (storage: Storage) => unknown) => {
        try {
          return use(localStorage);
        } catch {
          return null;
        }
      };
      if (storage((items) => items.getItem(key))) return null;
      const result = await tour.start();
      if (result.lastStep >= 0) storage((items) => items.setItem(key, new Date().toISOString()));
      return result;
    },
    next: () => run(shown + 1, 1),
    back: () => run(shown - 1, -1),
    goTo: (index: number) => run(index, 1),
    stop: () => finish?.(false),
    close: () => finish?.(false),
    get running() {
      return finish !== undefined;
    },
  };
  return tour;
}
