// Type tests for CommonJS consumers: compiled with `npm run test:types`, never run.

import PushNotifications = require('../../index.js');

const push = new PushNotifications({ isAlwaysUseFCM: false });
const fcm: 'fcm' = PushNotifications.FCM;

const settings: PushNotifications.Settings = { adm: { client_id: 'id', client_secret: 'secret' } };
push.setOptions(settings);

const promise: Promise<PushNotifications.Result[]> = push.send(
  [
    { id: '<android-fcm-token>', type: PushNotifications.FCM },
    { id: '<ios-apns-token>', type: PushNotifications.APN },
  ],
  { title: 'Order shipped', body: 'Your order #1234 is on its way', topic: 'com.example.app' },
  (err, results) => {}
);

// @ts-expect-error
const wrong: 'apn' = PushNotifications.FCM;
