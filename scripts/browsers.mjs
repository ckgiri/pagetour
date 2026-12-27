// Tests the tour in Chromium, Firefox and WebKit, on a page with a strict Content Security Policy and hostile styles.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright-core';

const PAGE = `<!doctype html><html lang="en"><link rel="stylesheet" href="/page.css"><title>Test</title>
<button id="start">Start</button> <button id="search">Search</button> <input id="field">
<div id="hidden" hidden>Hidden</div>
<div style="height: 3000px"></div><p id="space"></p><button id="far">Far away</button><p id="end"></p>
<dialog id="dialog"><button id="inside">Inside</button></dialog>`;
const CSS = `* { box-sizing: content-box; }
page-tour { display: none !important; position: static !important; opacity: 0 !important; z-index: 1 !important; }
button, h2, p, div { color: red !important; font-size: 40px !important; }
#start, #search { font-size: 16px !important; }
#space { height: 3000px; } #end { height: 3000px; }`;

const server = createServer(async ({ url }, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'");
  if (url === '/page.css') response.setHeader('Content-Type', 'text/css').end(CSS);
  else if (/^\/\w+\.js$/.test(url)) {
    response
      .setHeader('Content-Type', 'text/javascript')
      .end(await readFile(new URL(`../dist${url}`, import.meta.url)));
  } else response.setHeader('Content-Type', 'text/html').end(PAGE);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = `http://127.0.0.1:${server.address().port}/`;

const tests = {
  async 'moves through the steps and gives the focus back'(page) {
    await page.focus('#start');
    await start(page, [
      { title: 'Welcome', text: '<b>Hi</b>\nthere' },
      { target: '#search', title: 'Search', side: 'right' },
      { target: '#field', text: 'Type' },
    ]);
    const card = page.locator('page-tour .card');
    assert.equal(await card.locator('p').textContent(), '<b>Hi</b>\nthere');
    assert.equal(await card.locator('.progress').textContent(), '1 of 3');
    assert.equal(await card.locator('.back').isVisible(), false);
    const [box, view] = [await card.boundingBox(), page.viewportSize()];
    assert.ok(Math.abs(box.x + box.width / 2 - view.width / 2) < 12, 'the first card is in the middle');

    await card.locator('.next').click();
    await page.waitForFunction(
      () => document.querySelector('page-tour').shadowRoot.querySelector('h2').textContent === 'Search',
    );
    await settle(page);
    const [second, target] = [await card.boundingBox(), await page.locator('#search').boundingBox()];
    assert.ok(second.x >= target.x + target.width, 'the card is on the right');
    await page.keyboard.press('ArrowRight');
    assert.equal(await card.locator('.next').textContent(), 'Done');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await card.locator('h2').textContent(), 'Search');
    await page.keyboard.press('ArrowRight');
    await card.locator('.next').click();
    assert.deepEqual(await result(page), { completed: true, lastStep: 2 });
    assert.equal(await page.locator('page-tour').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'start');
    assert.deepEqual(await page.evaluate(() => window.steps), [0, 1, 2, 1, 2]);
  },

  async 'styles of the page have no effect'(page) {
    await start(page, [{ target: '#search', title: 'Search', text: 'Text' }]);
    const styles = await page.evaluate(() => {
      const root = document.querySelector('page-tour').shadowRoot;
      const read = (selector, name) => getComputedStyle(root.querySelector(selector))[name];
      return [
        getComputedStyle(root.host).position,
        read('h2', 'fontSize'),
        read('p', 'color'),
        read('.card', 'boxSizing'),
      ];
    });
    assert.deepEqual(styles, ['fixed', '17px', 'rgb(27, 31, 36)', 'border-box']);
    assert.ok(await page.locator('page-tour .card').isVisible());
    assert.equal(await page.locator('page-tour .progress').isVisible(), false);
  },

  async 'blocks the page, except in interactive steps'(page) {
    await page.evaluate(() => {
      window.clicks = 0;
      document.querySelector('#search').addEventListener('click', () => window.clicks++);
    });
    const { x, y } = await center(page, '#search');
    await start(page, [
      { target: '#search', text: 'Look' },
      { target: '#search', text: 'Click', interactive: true },
    ]);
    await settle(page);
    await page.mouse.click(x, y);
    assert.equal(await page.evaluate(() => window.clicks), 0);
    await page.evaluate(() => window.tour.next());
    await page.waitForFunction(
      () => document.querySelector('page-tour').shadowRoot.querySelector('p').textContent === 'Click',
    );
    await settle(page);
    await page.mouse.click(x, y);
    assert.equal(await page.evaluate(() => window.clicks), 1);
    const start2 = await center(page, '#start');
    await page.mouse.click(start2.x, start2.y);
    assert.equal(await page.evaluate(() => window.tour.running), true);
  },

  async 'keeps the keyboard focus, and closes with Escape'(page) {
    await start(page, [{ text: 'One' }, { target: '#search', text: 'Two' }]);
    await page.keyboard.press('ArrowRight');
    const names = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      names.push(await page.evaluate(() => document.querySelector('page-tour').shadowRoot.activeElement.className));
    }
    assert.deepEqual(names, ['back', 'next', 'close', 'back']);
    await page.keyboard.press('Shift+Tab');
    assert.equal(
      await page.evaluate(() => document.querySelector('page-tour').shadowRoot.activeElement.className),
      'close',
    );
    await page.keyboard.press('Escape');
    assert.deepEqual(await result(page), { completed: false, lastStep: 1 });
  },

  async 'scrolls to an element and follows it'(page) {
    await start(page, [{ target: '#far', text: 'Far' }]);
    await page.waitForFunction(
      () => {
        const { top } = document.querySelector('#far').getBoundingClientRect();
        const same = top === window.lastTop;
        window.lastTop = top;
        return same && top > 0 && top < innerHeight;
      },
      null,
      { polling: 150 },
    );
    const distance = async () => {
      await settle(page);
      return (await page.locator('page-tour .card').boundingBox()).y - (await page.locator('#far').boundingBox()).y;
    };
    const before = await distance();
    await page.evaluate(() => scrollBy({ top: 60, behavior: 'instant' }));
    assert.ok(Math.abs((await distance()) - before) < 1);
  },

  async 'skips missing and hidden elements, and waits for late ones'(page) {
    await start(page, [
      { target: '#nothing', text: 'A' },
      { target: '#hidden', text: 'B' },
      { target: '#late', text: 'C', wait: 5000 },
      { target: '#nothing', text: 'D' },
    ]);
    assert.equal(await page.locator('page-tour').count(), 0);
    await page.evaluate(() => {
      const late = document.createElement('button');
      late.id = 'late';
      late.textContent = 'Late';
      document.body.prepend(late);
    });
    await page.locator('page-tour .card').waitFor();
    assert.equal(await page.locator('page-tour p').textContent(), 'C');
    await page.locator('page-tour .next').click();
    assert.deepEqual(await result(page), { completed: true, lastStep: 2 });
    await start(page, [{ target: '#nothing' }]);
    assert.deepEqual(await result(page), { completed: false, lastStep: -1 });
  },

  async 'works in an open dialog'(page) {
    await page.evaluate(() => document.querySelector('#dialog').showModal());
    await start(page, [{ target: '#inside', text: 'In a dialog' }, { text: 'Outside' }]);
    await settle(page);
    await page.locator('page-tour .next').click({ timeout: 3000 });
    await page.keyboard.press('Escape');
    assert.deepEqual(await result(page), { completed: false, lastStep: 1 });
  },

  async 'before runs once, own content works, and errors arrive'(page) {
    await page.evaluate(() => (window.runs = 0));
    await page.evaluate(async () => {
      const { createTour } = await import('/index.js');
      const link = document.createElement('a');
      link.href = '#more';
      link.textContent = 'More';
      window.tour = createTour([
        { text: 'One' },
        { content: () => link, before: () => (window.runs++, new Promise((resolve) => setTimeout(resolve, 200))) },
        { before: () => Promise.reject(new Error('menu failed')) },
      ]);
      window.result = window.tour.start().catch((error) => error.message);
      window.tour.next();
    });
    await page.locator('page-tour .next').click();
    await page.evaluate(() => (window.tour.next(), window.tour.next()));
    await page.locator('page-tour a').waitFor();
    assert.equal(await page.evaluate(() => window.runs), 1);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'More');
    await page.locator('page-tour .next').click();
    assert.equal(await result(page), 'menu failed');
    assert.equal(await page.locator('page-tour').count(), 0);
  },

  async 'startOnce, and one tour at a time'(page) {
    const results = await page.evaluate(async () => {
      const { createTour } = await import('/index.js');
      const [a, b] = [createTour([{ text: 'A' }]), createTour([{ text: 'B' }])];
      const first = a.startOnce('welcome');
      await new Promise((resolve) => setTimeout(resolve, 100));
      const second = b.start();
      const list = [await first, a.running, b.running, await a.startOnce('welcome')];
      await new Promise((resolve) => setTimeout(resolve, 100));
      list.push(document.querySelectorAll('page-tour').length);
      b.stop();
      return [...list, await second];
    });
    assert.deepEqual(results, [
      { completed: false, lastStep: 0 },
      false,
      true,
      null,
      1,
      { completed: false, lastStep: 0 },
    ]);
  },

  async 'right-to-left pages, other languages and small screens'(page) {
    await page.setViewportSize({ width: 320, height: 480 });
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await start(page, [{ target: '#search', text: 'word '.repeat(300) }, { text: 'Two' }], {
      labels: { next: 'הבא', progress: (a, b) => `${a}/${b}` },
    });
    await settle(page);
    const card = page.locator('page-tour .card');
    assert.equal(await card.locator('.next').textContent(), 'הבא');
    const { x, y, width, height } = await card.boundingBox();
    assert.ok(x >= 0 && y >= 0 && x + width <= 320 && y + height <= 480, JSON.stringify([x, y, width, height]));
    await page.keyboard.press('ArrowLeft');
    assert.equal(await card.locator('.progress').textContent(), '2/2');
  },
};

/** Starts a tour from data. Functions in `options.labels` travel as text. */
async function start(page, steps, { labels = {} } = {}) {
  const { progress, ...texts } = labels;
  if (progress) assert.equal(progress(1, 2), '1/2');
  await page.evaluate(
    async ([steps, texts, short]) => {
      const { createTour } = await import('/index.js');
      window.steps = [];
      if (short) texts.progress = (a, b) => `${a}/${b}`;
      window.tour = createTour(steps, { labels: texts, onStep: (_step, index) => window.steps.push(index) });
      window.result = window.tour.start();
    },
    [steps, texts, Boolean(progress)],
  );
}
const result = (page) => page.evaluate(() => window.result);
const settle = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function center(page, selector) {
  const { x, y, width, height } = await page.locator(selector).boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
}

let failed = 0;
await Promise.all(
  [chromium, firefox, webkit].map(async (type) => {
    const browser = await type.launch();
    for (const [name, run] of Object.entries(tests)) {
      const page = await browser.newPage();
      page.setDefaultTimeout(10_000);
      const problems = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        // The inline height in the test page itself is blocked on purpose.
        if (message.type() === 'error' && !/favicon|404/.test(message.text())) problems.push(message.text());
      });
      try {
        await page.goto(address);
        problems.length = 0;
        await run(page);
        assert.deepEqual(problems, []);
        console.log(`✔ ${type.name()}: ${name}`);
      } catch (error) {
        failed++;
        console.log(`✖ ${type.name()}: ${name}\n${error.message}`);
      }
      await page.close();
    }
    await browser.close();
  }),
);
server.close();
server.closeAllConnections();
if (failed > 0) process.exitCode = 1;
