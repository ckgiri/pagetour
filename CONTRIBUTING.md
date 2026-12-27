# Contributing to pagetour

`npm install`, then `npm run check` for lint, formatting, types, tests and package checks.

`npm run test:browser` tests the tour in three browsers. Run `npx playwright-core install chromium firefox webkit` once before.

- `src/index.ts` moves through the steps, `src/view.ts` draws the card, and `src/place.ts` finds its position.
- `npm run demo` serves an example page.

A release needs a new version in `package.json`, a section in `CHANGELOG.md`, and a tag such as `v1.0.1`. The release workflow publishes to npm.
