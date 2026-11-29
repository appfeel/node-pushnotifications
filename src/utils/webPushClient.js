'use strict';

// Stubbable in tests (ESM exports aren't); loads web-push lazily for Jest
module.exports = {
  sendNotification: (...args) => require('web-push').sendNotification(...args),
};
