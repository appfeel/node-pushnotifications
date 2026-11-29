#!/usr/bin/env bash
# Pack the library, install the tarball into an empty project and load it
# the way a consumer would, with require and with import.
set -euo pipefail

repo_dir="$(cd -- "$(dirname -- "$0")/.." > /dev/null && pwd)"
work_dir="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/check-package.XXXXXX")"
trap 'rm -rf "$work_dir"' EXIT

(cd "$repo_dir" && npm pack --pack-destination "$work_dir")

cd "$work_dir"
npm init -y > /dev/null
npm install ./node-pushnotifications-*.tgz

node -e "
  const assert = require('node:assert');
  const PN = require('node-pushnotifications');
  assert.strictEqual(typeof PN, 'function');
  for (const key of ['FCM', 'APN', 'WEB', 'WNS', 'ADM']) assert.ok(PN[key], key);
  require('node-pushnotifications/src/constants');
  new PN({}).send(['unknown-id']).then((results) => {
    assert.strictEqual(results[0].method, 'unknown');
  });
"

node --input-type=module -e "
  import assert from 'node:assert';
  import PN, { FCM, APN, WEB, WNS, ADM } from 'node-pushnotifications';
  assert.strictEqual(typeof PN, 'function');
  for (const [key, value] of Object.entries({ FCM, APN, WEB, WNS, ADM })) assert.ok(value, key);
  const { default: constants } = await import('node-pushnotifications/src/constants.js');
  assert.strictEqual(constants.FCM_METHOD, 'fcm');
"

# Check the types' package resolution in every module mode
"$repo_dir/node_modules/.bin/attw" ./node-pushnotifications-*.tgz

# Compile a TypeScript consumer against the installed package, with the
# repo's TypeScript and with the oldest supported one (5.5)
npm install --no-save @types/node@24 typescript5@npm:typescript@5.5 > /dev/null

cat > esm.mts << 'EOF'
import PushNotifications, { FCM, type Result } from 'node-pushnotifications';
const push = new PushNotifications({ fcm: { appName: 'app', serviceAccountKey: './key.json' } });
const results: Result[] = await push.send([{ id: 'token', type: FCM }], { title: 'Hi' });
const first = results[0];
if (first?.method === 'fcm') {
  const code: string | undefined = first.message[0]?.error?.code;
}
// Narrowing in filter() needs inferred type predicates (TypeScript 5.5)
const stale: unknown[] = results
  .filter((r) => r.method === 'fcm')
  .flatMap((r) => r.message)
  .filter((m) => m.error?.code === 'messaging/registration-token-not-registered')
  .map((m) => m.regId);
EOF

cat > cjs.cts << 'EOF'
import PushNotifications = require('node-pushnotifications');
const push = new PushNotifications({ apn: { production: false } });
push.send([{ type: PushNotifications.FCM, topic: 'news' }], { body: 'Hi' }, () => {});
EOF

cat > interop.ts << 'EOF'
import PushNotifications from 'node-pushnotifications';
new PushNotifications().send('token', { title: 'Hi' });
EOF

ts_flags=(--noEmit --strict --skipLibCheck false --types node)
for tsc in "$repo_dir/node_modules/.bin/tsc" ./node_modules/typescript5/bin/tsc; do
  "$tsc" --version
  "$tsc" "${ts_flags[@]}" --module nodenext --moduleResolution nodenext esm.mts cjs.cts
done
# Older CommonJS projects
./node_modules/typescript5/bin/tsc "${ts_flags[@]}" --module commonjs --moduleResolution node10 \
  --esModuleInterop --target es2022 interop.ts

echo 'Package check passed'
