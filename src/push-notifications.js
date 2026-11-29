'use strict';

const sendFCM = require('./sendFCM');
const APN = require('./sendAPN');
const sendADM = require('./sendADM');
const sendWNS = require('./sendWNS');
const sendWebPush = require('./sendWeb');

const {
  DEFAULT_SETTINGS,
  UNKNOWN_METHOD,
  WEB_METHOD,
  WNS_METHOD,
  ADM_METHOD,
  FCM_METHOD,
  APN_METHOD,
} = require('./constants');

const isObject = (value) => typeof value === 'object' && value !== null;

class PN {
  constructor(options) {
    this.setOptions(options);
  }

  setOptions(opts) {
    this.settings = { ...DEFAULT_SETTINGS, ...opts };
    if (this.apn) {
      this.apn.shutdown();
    }
    this.apn = new APN(this.settings.apn);
  }

  sendWith(method, regIds, data, cb) {
    // Two-argument then: an exception thrown by cb must not route into the
    // error handler and invoke cb a second time
    return method(regIds, data, this.settings).then(
      (results) => {
        cb?.(null, results);
        return results;
      },
      (error) => {
        cb?.(error);
        throw error;
      }
    );
  }

  getPushMethodByRegId(regId) {
    // FCM topic or condition: { type: 'fcm', topic } or { type: 'fcm', condition }.
    // Objects with an endpoint are Web Push subscriptions, even with extra fields.
    if (
      isObject(regId) &&
      !('id' in regId) &&
      !('endpoint' in regId) &&
      ('topic' in regId || 'condition' in regId)
    ) {
      if (regId.type === FCM_METHOD) {
        return { regId, pushMethod: FCM_METHOD };
      }
      return {
        regId,
        pushMethod: UNKNOWN_METHOD,
        reason: "Unknown destination. For an FCM topic or condition, add type: 'fcm'",
      };
    }

    if (typeof regId === 'object' && (!regId.type || !regId.id)) {
      return { regId, pushMethod: WEB_METHOD };
    }

    if (typeof regId === 'object' && regId.id && regId.type) {
      return {
        regId: regId.id,
        pushMethod: this.settings.isAlwaysUseFCM ? FCM_METHOD : regId.type,
      };
    }

    // TODO: deprecated, remove of all cases below in v3.0
    // and review test cases
    if (this.settings.isAlwaysUseFCM) {
      return { regId, pushMethod: FCM_METHOD };
    }

    if (regId.substring(0, 4) === 'http') {
      return { regId, pushMethod: WNS_METHOD };
    }

    if (/^(amzn[0-9]*.adm)/i.test(regId)) {
      return { regId, pushMethod: ADM_METHOD };
    }

    if ((regId.length === 64 || regId.length === 160) && /^[a-fA-F0-9]+$/.test(regId)) {
      return { regId, pushMethod: APN_METHOD };
    }

    if (regId.length > 64) {
      return { regId, pushMethod: FCM_METHOD };
    }

    return { regId, pushMethod: UNKNOWN_METHOD };
  }

  send(_regIds, data, callback) {
    const { recipients } = data ?? {};
    if (isObject(recipients) && ['to', 'condition', 'topic'].some((key) => key in recipients)) {
      const err = new Error(
        "data.recipients was removed in 7.0. Pass { type: 'fcm', topic } or { type: 'fcm', condition } as a destination instead"
      );
      // Same contract as other failures: the callback runs asynchronously, send() rejects
      return Promise.reject(err).catch((error) => {
        callback?.(error);
        throw error;
      });
    }

    const promises = [];
    const regIdsFCM = [];
    const regIdsAPN = [];
    const regIdsWNS = [];
    const regIdsADM = [];
    const regIdsWebPush = [];
    const regIdsUnk = [];
    const regIds = Array.isArray(_regIds || []) ? _regIds || [] : [_regIds];

    // Classify each pushId for corresponding device
    regIds.forEach((regIdOriginal) => {
      const { regId, pushMethod, reason } = this.getPushMethodByRegId(regIdOriginal);

      if (pushMethod === WEB_METHOD) {
        regIdsWebPush.push(regId);
      } else if (pushMethod === FCM_METHOD) {
        regIdsFCM.push(regId);
      } else if (pushMethod === WNS_METHOD) {
        regIdsWNS.push(regId);
      } else if (pushMethod === ADM_METHOD) {
        regIdsADM.push(regId);
      } else if (pushMethod === APN_METHOD) {
        regIdsAPN.push(regId);
      } else {
        regIdsUnk.push({ regId, reason });
      }
    });

    try {
      // FCM (Android/iOS)
      if (regIdsFCM.length > 0) {
        promises.push(this.sendWith(sendFCM, regIdsFCM, data));
      }

      // iOS APN
      if (regIdsAPN.length > 0) {
        promises.push(this.sendWith(this.apn.sendAPN.bind(this.apn), regIdsAPN, data));
      }

      // Microsoft WNS
      if (regIdsWNS.length > 0) {
        promises.push(this.sendWith(sendWNS, regIdsWNS, data));
      }

      // Amazon ADM
      if (regIdsADM.length > 0) {
        promises.push(this.sendWith(sendADM, regIdsADM, data));
      }

      // Web Push
      if (regIdsWebPush.length > 0) {
        promises.push(this.sendWith(sendWebPush, regIdsWebPush, data));
      }
    } catch (err) {
      promises.push(Promise.reject(err));
    }

    // Unknown
    if (regIdsUnk.length > 0) {
      const results = {
        method: 'unknown',
        success: 0,
        failure: regIdsUnk.length,
        message: [],
      };
      regIdsUnk.forEach(({ regId, reason }) => {
        results.message.push({
          regId,
          error: new Error(reason ?? 'Unknown registration id'),
        });
      });
      promises.push(Promise.resolve(results));
    }

    // No regIds detected
    if (promises.length === 0) {
      promises.push(
        Promise.resolve({
          method: 'none',
          success: 0,
          failure: 0,
          message: [],
        })
      );
    }

    // Two-argument then: an exception thrown by the callback must not route
    // into the error handler and invoke the callback a second time
    return Promise.all(promises).then(
      (results) => {
        callback?.(null, results);
        return results;
      },
      (err) => {
        callback?.(err);
        throw err;
      }
    );
  }
}

module.exports = PN;
module.exports.WEB = WEB_METHOD;
module.exports.WNS = WNS_METHOD;
module.exports.ADM = ADM_METHOD;
module.exports.FCM = FCM_METHOD;
module.exports.APN = APN_METHOD;
