# pagetour

Shows new users around a web page, one highlighted element at a time.

[![npm version](https://img.shields.io/npm/v/pagetour?color=cb3837&logo=npm)](https://www.npmjs.com/package/pagetour)
[![CI](https://github.com/ckgiri/pagetour/actions/workflows/ci.yml/badge.svg)](https://github.com/ckgiri/pagetour/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

![A tour step that highlights a search field, with a card that says "Find an order"](https://raw.githubusercontent.com/ckgiri/pagetour/main/docs/tour.png)

- It works with plain JavaScript and with every framework.
- Styles of your page do not change the tour, and the tour does not change your page.
- It works with the keyboard and with screen readers, in right-to-left pages and on phones.
- It needs no CSS file and runs under a strict Content Security Policy.
- It has TypeScript types and zero dependencies.

```sh
npm install pagetour
```

## Use

```js
import { createTour } from 'pagetour';

const tour = createTour([
  { title: 'Welcome', text: 'This tour takes one minute.' },
  { target: '#search', title: 'Search', text: 'Find any order here.' },
  { target: '#new', title: 'Try it', text: 'Press the button.', interactive: true },
]);

const { completed } = await tour.start();
```

A step without a `target` appears in the middle of the window. The page scrolls to elements that are out of sight.

To show a tour only once in each browser:

```js
await tour.startOnce('welcome');
```

It saves the name in `localStorage`. Use a new name to show a changed tour again.

## Steps

| Option        | Meaning                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- |
| `target`      | A CSS selector, an element, or a function that finds the element                        |
| `title`       | Heading of the card                                                                     |
| `text`        | Plain text. HTML in it is shown as text                                                 |
| `content`     | An element of your own below the text, or a function that makes it                      |
| `side`        | `'top'`, `'right'`, `'bottom'` or `'left'`. Another side is used when there is no space |
| `interactive` | Lets people use the highlighted element. Without it, the page is blocked                |
| `padding`     | Space around the element in pixels. Default: 6                                          |
| `wait`        | Milliseconds to wait for the element to appear. Default: 0                              |
| `before`      | Function that runs first, for example to open a menu. It can be async                   |

A step is skipped when its element is missing or hidden.

## The tour

| Method                        | Meaning                                                |
| ----------------------------- | ------------------------------------------------------ |
| `start(index?)`               | Starts, and gives `{ completed, lastStep }` at the end |
| `startOnce(name)`             | Starts only the first time. Later it gives `null`      |
| `next()`, `back()`, `goTo(2)` | Move to another step. The first step has the number 0  |
| `stop()`                      | Closes the tour                                        |
| `running`                     | True while the tour is open                            |

Move on when someone uses the highlighted element:

```js
document.querySelector('#new').addEventListener('click', () => tour.next());
```

People can also use the arrow keys, and Escape closes the tour.

## Texts and colors

```js
createTour(steps, {
  labels: {
    next: 'Weiter',
    back: 'Zurück',
    done: 'Fertig',
    close: 'Schließen',
    progress: (step, total) => `${step} von ${total}`,
  },
  onStep: (step, index) => console.log('Step', index),
});
```

```css
page-tour {
  --pagetour-accent: #0a7d4b;
  --pagetour-background: #fff;
  --pagetour-color: #1b1f24;
  --pagetour-radius: 10px;
  --pagetour-shade: rgb(0 0 0 / 55%);
  --pagetour-width: 340px;
}
```

`--pagetour-accent-color` sets the text color on the main button. For more, use `page-tour::part(card)` and `page-tour::part(button)`.

## Browsers

Chrome and Edge 111, Firefox 113 and Safari 16.4, or newer. The import also works on a server, where `start()` must not be called.

`npm run demo` in this repository shows an example page.

## License

[MIT](LICENSE)
