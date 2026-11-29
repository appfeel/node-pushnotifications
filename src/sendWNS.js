'use strict';

const wns = require('wns');
const { WNS_METHOD } = require('./constants');

const parseErrorMessage = (err) => (err instanceof Error ? err.message : err);
const parseError = (err) => {
  if (err instanceof Error) return err;
  if (err) return new Error(err);
  return null;
};

// wns calls back with only an error (no response) on request and HTTP failures
function processResponse(resumed, err, response, regId) {
  const error = parseError(err) || parseError(response?.innerError);
  const errorMsg = parseErrorMessage(err) || parseErrorMessage(response?.innerError);
  resumed.success += error ? 0 : 1;
  resumed.failure += error ? 1 : 0;
  resumed.message.push({
    regId,
    error,
    errorMsg,
  });
}

// Settles with what wns called back with. Rejects only when wns throws, which
// fails the whole send instead of one destination.
const callWns = (method, regId, data, opts) =>
  new Promise((resolve) => {
    wns[method](regId, data, opts, (err, response) => resolve({ err, response }));
  });

// One at a time: each request uses the access token the previous one returned
const sendWithAccessToken = async (regIds, method, data, opts, resumed) => {
  let { accessToken } = opts;
  let thrown;
  for (const regId of regIds) {
    let result;
    try {
      result = await callWns(method, regId, data, { ...opts, accessToken });
    } catch (err) {
      // Keep sending to the rest, then reject with the first error
      thrown ??= err;
      continue;
    }
    const { err, response } = result;
    processResponse(resumed, err, response, regId);
    // On failure wns attaches newAccessToken to the error instead of a response.
    // Keep the current token when no refreshed one was issued.
    accessToken = (response ?? err)?.newAccessToken ?? accessToken;
  }
  if (thrown) throw thrown;
};

const sendWNS = async (regIds, _data, settings) => {
  // Per-call state, so concurrent sendWNS calls don't mix their results
  const resumed = {
    method: WNS_METHOD,
    success: 0,
    failure: 0,
    message: [],
  };

  const opts = { ...settings.wns };
  const { notificationMethod } = opts;
  const data = notificationMethod === 'sendRaw' ? JSON.stringify(_data) : { ..._data };

  opts.headers = data.headers || opts.headers;
  opts.launch = data.launch || opts.launch;
  opts.duration = data.duration || opts.duration;

  delete opts.notificationMethod;
  delete data.headers;
  delete data.launch;
  delete data.duration;

  if (opts.accessToken) {
    await sendWithAccessToken(regIds, notificationMethod, data, opts, resumed);
  } else {
    await Promise.all(
      regIds.map((regId) =>
        callWns(notificationMethod, regId, data, opts).then(({ err, response }) =>
          processResponse(resumed, err, response, regId)
        )
      )
    );
  }

  return resumed;
};

module.exports = sendWNS;
