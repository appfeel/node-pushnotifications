'use strict';

const webPush = require('web-push');

// web-push 4 is an ES module, and sinon can't stub ES module exports.
// Sending through this object lets the tests replace sendNotification.
module.exports = {
  sendNotification: (...args) => webPush.sendNotification(...args),
};
