export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Space between the element and the card, and between the card and the edge of the window. */
export const GAP = 12;
export const MARGIN = 8;

const limit = (value: number, lowest: number, highest: number) => Math.max(lowest, Math.min(value, highest));

/**
 * Finds a place for the card next to an element. The preferred side wins when the card fits there.
 * Otherwise the first side with enough space is used. When no side has it, the card covers a part of the element.
 */
export function place(
  target: Box,
  card: Size,
  view: Size,
  preferred?: Side,
): { x: number; y: number; side: Side | null } {
  const right = target.x + target.width;
  const bottom = target.y + target.height;
  const space: Record<Side, number> = {
    bottom: view.height - bottom - card.height,
    top: target.y - card.height,
    right: view.width - right - card.width,
    left: target.x - card.width,
  };
  const sides: Side[] = ['bottom', 'top', 'right', 'left'];
  if (preferred) sides.unshift(preferred);
  const side = sides.find((name) => space[name] >= GAP + MARGIN) ?? null;

  let x = target.x + (target.width - card.width) / 2;
  let y = target.y + (target.height - card.height) / 2;
  if (side === 'bottom') y = bottom + GAP;
  else if (side === 'top') y = target.y - card.height - GAP;
  else if (side === 'right') x = right + GAP;
  else if (side === 'left') x = target.x - card.width - GAP;
  else y = view.height;
  return {
    x: limit(x, MARGIN, Math.max(MARGIN, view.width - card.width - MARGIN)),
    y: limit(y, MARGIN, Math.max(MARGIN, view.height - card.height - MARGIN)),
    side,
  };
}

/** Draws the dark layer around a hole with round corners. */
export function shade(view: Size, hole: Box | undefined, radius: number): string {
  const outside = `M0 0H${view.width}V${view.height}H0Z`;
  if (!hole) return outside;
  const { x, y, width, height } = hole;
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  const corner = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return `${outside}M${x + r} ${y}h${width - 2 * r}${corner(r, r)}v${height - 2 * r}${corner(-r, r)}h${2 * r - width}${corner(-r, -r)}v${2 * r - height}${corner(r, -r)}Z`;
}
