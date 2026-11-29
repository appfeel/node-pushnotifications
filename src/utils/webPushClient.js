'use strict';

// web-push 4 is an ES module, and sinon can't stub ES module exports.
// Sending through this object lets the tests replace sendNotification.
// web-push is loaded on the first send, not at startup: Jest without
// --experimental-vm-modules can't require ES modules, and apps that never
// send web push shouldn't fail to load because of it.
module.exports = {
  sendNotification: (...args) => require('web-push').sendNotification(...args),
};
