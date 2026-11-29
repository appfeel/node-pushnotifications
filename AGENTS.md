# AGENTS.md

Node.js library that sends push notifications through FCM, APNs, Web Push, WNS and ADM with one API.

## Commands

- `npm test`: mocha, tests run as native ES modules
- `npm run test:types`: type checks `index.d.ts` against `test/types/`
- `npm run lint`: ESLint and `prettier --check .`
- `npm run lint:fix`: fix ESLint and Prettier issues
- `npm run format`: Prettier

Run tests, type tests and lint before finishing a change.

## Layout

- `src/push-notifications.js`: `PN` class. `send()` routes each destination with `getPushMethodByRegId()` and calls the senders in parallel.
- `src/sendFCM.js`, `sendAPN.js`, `sendWeb.js`, `sendWNS.js`, `sendADM.js`: one sender per service. Each resolves to `{ method, success, failure, message: [{ regId, error, errorMsg, ... }] }`.
- `src/utils/tools.js`: builds the APNs notification and the FCM Android message from `data`.
- `src/utils/fcmMessage.js`: assembles the FCM message (`data`, `android`, `apns`).
- `src/constants.js`: method names and default settings.
- `index.d.ts`: hand-written types for the public API (settings, destinations, `data`, results). `test/types/` holds type tests; `scripts/check-package.sh` compiles a consumer against the packed tarball.
- `test/`: mocha tests, ES modules (`test/package.json` sets `"type": "module"`). Senders are tested by stubbing the provider library with sinon.

## Conventions

- CommonJS in `src/`, published without a build step. Every file starts with `'use strict'`. Code is Prettier formatted (see `.prettierrc`).
- Per-destination failures go in `message[]`, including FCM network and credential errors (firebase-admin 14 reports them per message). Only service-level failures reject.
- When adding a `data` field: update the builder in `src/utils/tools.js`, add a test, and add it to `docs/payload.md` and `Data` in `index.d.ts`.
- Settings, destinations and results are typed in `index.d.ts` too. Update it and `test/types/` with any change to them.
- Keep the results format stable. Changing it is a breaking change.
