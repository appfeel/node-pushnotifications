'use strict';

const adm = require('node-adm');
const { ADM_METHOD } = require('./constants');
const { customToObject } = require('./utils/tools');

const sendADM = (regIds, _data, settings) => {
  const resumed = {
    method: ADM_METHOD,
    success: 0,
    failure: 0,
    message: [],
  };
  const promises = [];
  const admSender = new adm.Sender(settings.adm);
  const { consolidationKey, expiry, timeToLive, custom, ...data } = _data;

  const message = {
    expiresAfter: expiry - Math.floor(Date.now() / 1000) || timeToLive || 28 * 86400,
    consolidationKey,
    data: { ...data, ...customToObject(custom) },
  };

  regIds.forEach((regId) => {
    promises.push(
      new Promise((resolve) => {
        admSender.send(message, regId, (err, response) => {
          const errorMsg = err instanceof Error ? err.message : response.error;
          const error = err || (response.error ? new Error(response.error) : null);
          resumed.success += error ? 0 : 1;
          resumed.failure += error ? 1 : 0;
          resumed.message.push({
            regId,
            error,
            errorMsg,
          });
          resolve();
        });
      })
    );
  });

  return Promise.all(promises).then(() => resumed);
};

module.exports = sendADM;
