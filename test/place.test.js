import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTour } from 'pagetour';
import { GAP, MARGIN, place, shade } from '../dist/place.js';

const view = { width: 1000, height: 800 };
const card = { width: 300, height: 150 };

test('takes the preferred side, or the first one with space', () => {
  const middle = { x: 450, y: 350, width: 100, height: 50 };
  assert.deepEqual(place(middle, card, view), { x: 350, y: 400 + GAP, side: 'bottom' });
  assert.deepEqual(place(middle, card, view, 'top'), { x: 350, y: 350 - 150 - GAP, side: 'top' });
  assert.deepEqual(place(middle, card, view, 'left'), { x: 450 - 300 - GAP, y: 300, side: 'left' });
  assert.deepEqual(place(middle, card, view, 'right'), { x: 550 + GAP, y: 300, side: 'right' });
  assert.equal(place({ ...middle, y: 740 }, card, view).side, 'top');
  assert.equal(place({ x: 0, y: 0, width: 200, height: 800 }, card, view, 'left').side, 'right');
});

test('the card always stays in the window, and never covers the element when there is space', () => {
  for (let x = -100; x <= 1000; x += 50) {
    for (let y = -100; y <= 800; y += 50) {
      for (const size of [40, 300, 900]) {
        const target = { x, y, width: size, height: size / 2 };
        const { x: left, y: top, side } = place(target, card, view, 'right');
        assert.ok(left >= MARGIN && left + card.width <= view.width - MARGIN);
        assert.ok(top >= MARGIN && top + card.height <= view.height - MARGIN);
        const apart = left >= x + size || left + card.width <= x || top >= y + size / 2 || top + card.height <= y;
        if (side) assert.ok(apart, JSON.stringify([target, left, top, side]));
      }
    }
  }
  // A card that is larger than the window starts at its edge.
  assert.deepEqual(
    place({ x: 0, y: 0, width: 10, height: 10 }, { width: 400, height: 900 }, { width: 320, height: 480 }),
    { x: 8, y: 8, side: null },
  );
});

test('the dark layer', () => {
  assert.equal(shade({ width: 10, height: 5 }, undefined, 6), 'M0 0H10V5H0Z');
  const path = shade(view, { x: 10, y: 20, width: 100, height: 4 }, 6);
  assert.match(path, /^M0 0H1000V800H0ZM12 20h96a2 2 /);
  assert.ok(path.endsWith('Z') && !path.includes('NaN'));
});

test('can be imported on a server', async () => {
  assert.throws(() => createTour([]), /at least one step/);
  const tour = createTour([{ text: 'Hello' }]);
  assert.equal(tour.running, false);
  tour.next();
  tour.stop();
});
