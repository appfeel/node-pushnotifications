# Contributing

## Setup

Requires Node.js 24 or later. Releasing with `npm run release` needs 24.15 or later (release-it).

```bash
git clone https://github.com/appfeel/node-pushnotifications.git
cd node-pushnotifications
npm ci
```

## Commands

| Command                 | Description                                        |
| ----------------------- | -------------------------------------------------- |
| `npm test`              | Run the tests (mocha)                              |
| `npm run test-cover`    | Run the tests with a coverage report (c8)          |
| `npm run test:types`    | Type check `index.d.ts` against `test/types/`      |
| `npm run lint`          | ESLint and Prettier check                          |
| `npm run lint:fix`      | Fix ESLint and Prettier issues                     |
| `npm run format`        | Format with Prettier                               |
| `npm run check:package` | Pack the library and load it like a consumer would |

Source lives in `src/` and is published as is, without a build step. Tests in `test/` are ES modules (`test/package.json` sets `"type": "module"`).

## Pull requests

1. Fork the repo and create a branch from `master`.
2. Add tests for new behavior or bug fixes.
3. Update `README.md`, `docs/` and `index.d.ts` if you change options, payload fields or results.
4. Make sure `npm test`, `npm run test:types` and `npm run lint` pass. CI runs them on Node.js 24.0, the latest 24 and 26.

## Releases

Maintainers release with `npm run release` (release-it), which tags the version, creates the GitHub release and publishes to npm.
