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

echo 'Package check passed'
