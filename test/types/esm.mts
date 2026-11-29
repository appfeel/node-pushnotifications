// Type tests: compiled with `npm run test:types`, never run.
// The examples follow README.md and docs/. Lines marked @ts-expect-error must fail to compile.

import { readFileSync } from 'node:fs';
import { applicationDefault } from 'firebase-admin/app';
import PushNotifications, { ADM, APN, FCM, WEB, WNS } from '../../index.js';

const fcmOnly: 'fcm' = FCM;
const webOnly: 'webPush' = WEB;
const apnOnly: 'apn' = PushNotifications.APN;

// Settings

const push = new PushNotifications({
  fcm: {
    appName: 'my-app',
    serviceAccountKey: JSON.parse(readFileSync('./firebase-service-account.json', 'utf8')),
  },
  apn: {
    token: { key: './AuthKey_ABC123DEFG.p8', keyId: 'ABC123DEFG', teamId: 'TEAM123456' },
    production: process.env.NODE_ENV === 'production',
    proxy: { host: 'proxy.internal', port: 3128 },
  },
  web: {
    vapidDetails: {
      subject: 'mailto:you@example.com',
      publicKey: '<VAPID public key>',
      privateKey: '<VAPID private key>',
    },
    TTL: 2419200,
    contentEncoding: 'aes128gcm',
  },
  wns: {
    client_id: '<package SID>',
    client_secret: '<client secret>',
    notificationMethod: 'sendToastText02',
  },
  adm: { client_id: '<ADM client id>', client_secret: '<ADM client secret>' },
  isAlwaysUseFCM: false,
});

new PushNotifications();
new PushNotifications({
  fcm: { appName: 'my-app', credential: applicationDefault(), projectId: 'my-project' },
});

// A service account file imported as typed JSON uses snake_case keys
const serviceAccountJson = {
  type: 'service_account',
  project_id: 'my-project',
  client_email: 'sa@my-project.iam.gserviceaccount.com',
  private_key: '-----BEGIN PRIVATE KEY-----',
};
new PushNotifications({ fcm: { serviceAccountKey: serviceAccountJson } });
new PushNotifications({ fcm: { serviceAccountKey: './firebase-service-account.json' } });

push.setOptions({ isAlwaysUseFCM: true });

// @ts-expect-error gcm was removed in 5.0
new PushNotifications({ gcm: { id: 'key' } });
// @ts-expect-error unknown settings key
new PushNotifications({ fmc: {} });
// @ts-expect-error contentEncoding is 'aesgcm' or 'aes128gcm'
new PushNotifications({ web: { contentEncoding: 'gzip' } });

// Destinations

const devices: PushNotifications.RegistrationId[] = [
  { id: '<fcm-token>', type: FCM },
  { id: '<apns-device-token>', type: APN },
  { id: 'https://db5.notify.windows.com/?token=...', type: WNS },
  { id: 'amzn1.adm-registration.v3...', type: ADM },
  { endpoint: 'https://...', keys: { p256dh: '<key>', auth: '<secret>' } },
  { type: FCM, topic: 'news' },
  { type: 'fcm', condition: "'news' in topics && 'sports' in topics" },
  '<plain-token>',
];

// @ts-expect-error Web Push takes a subscription, not an id
const webById: PushNotifications.RegistrationId = { id: 'x', type: WEB };
// @ts-expect-error a topic needs type: 'fcm'
const untypedTopic: PushNotifications.RegistrationId = { topic: 'news' };
// @ts-expect-error topics are FCM only
const apnTopic: PushNotifications.RegistrationId = { type: APN, topic: 'news' };
// @ts-expect-error a subscription needs its keys
const noKeys: PushNotifications.RegistrationId = { endpoint: 'https://...' };

// Data

const data: PushNotifications.Data = {
  title: 'New message',
  body: 'You have a new message from Ana',
  topic: 'com.example.app',
  custom: { conversationId: '42', count: 3 },
  badge: 3,
  sound: 'default',
  priority: 'normal',
  collapseKey: 'order-1234',
  timeToLive: 3600,
  locArgs: '["Ana"]',
  notificationPriority: 'max',
  visibility: 'private',
  proxy: 'deny',
  eventTimestamp: new Date(),
  vibrateTimingsMillis: [100, 200],
  providersExclude: ['apns'],
  alert: { title: 'Hi', subtitle: 'There', body: 'Ana wrote' },
  mutableContent: 1,
  pushType: 'background',
  interruptionLevel: 'time-sensitive',
  urlArgs: ['a'],
  consolidationKey: 'messages',
  // WNS and ADM pass other fields on
  text1: 'New message',
  text2: 'You have a new message from Ana',
};

// @ts-expect-error priority is 'high' or 'normal'
const badPriority: PushNotifications.Data = { priority: 'urgent' };
// @ts-expect-error title is a string
const badTitle: PushNotifications.Data = { title: 1 };
// @ts-expect-error badge is a number
const badBadge: PushNotifications.Data = { badge: '3' };
// @ts-expect-error not an Android visibility
const badVisibility: PushNotifications.Data = { visibility: 'hidden' };
// @ts-expect-error not an APNs push type
const badPushType: PushNotifications.Data = { pushType: 'loud' };

// Sending

const results = await push.send(devices, data);
const single = await push.send({ id: '<fcm-token>', type: FCM }, data);
await push.send([{ endpoint: 'https://...', keys: { p256dh: 'k', auth: 'a' } }], 'plain text');
const withCallback: Promise<PushNotifications.Result[]> = push.send(devices, data, (err, res) => {
  if (err) {
    const message: string = err.message;
    return;
  }
  // @ts-expect-error results is optional in the callback
  const count: number = res.length;
});

// @ts-expect-error data is required
push.send(devices);

// Results

for (const { method, success, failure } of results) {
  const line: string = `${method}: ${success} sent, ${failure} failed`;
}

const stale = results
  .filter((r) => r.method === 'fcm')
  .flatMap((r) => r.message)
  .filter((m) => m.error?.code === 'messaging/registration-token-not-registered')
  .map((m) => m.regId);

const gone = results
  .filter((r) => r.method === 'webPush')
  .flatMap((r) => r.message)
  .filter((m) => m.error?.statusCode === 404 || m.error?.statusCode === 410)
  .map((m) => m.regId);
const goneEndpoints: string[] = gone.map((subscription) => subscription.endpoint);

const first = results[0];
// @ts-expect-error regId isn't always a string
const regIdString: string = first.message[0].regId;

if (first.method === 'fcm') {
  const regId: string | PushNotifications.FcmTopic | PushNotifications.FcmCondition =
    first.message[0].regId;
  const messageId: string | undefined = first.message[0].messageId;
  const code: string | undefined = first.message[0].error?.code;
}
if (first.method === 'apn') {
  const regId: string = first.message[0].regId;
  const errorMsg: string | number | undefined = first.message[0].errorMsg;
}
if (first.method === 'unknown') {
  const error: Error = first.message[0].error;
}
if (first.method === 'none') {
  const empty: never[] = first.message;
}

// @ts-expect-error 'gcm' is not a result method
if (first.method === 'gcm') {
}

// Internals aren't part of the types
// @ts-expect-error
push.getPushMethodByRegId('token');

// Payloads typed as interfaces or unannotated consts, as most callers write them

interface OrderCustom {
  orderId: string;
  total: number;
}
interface OrderPush {
  title: string;
  body: string;
  topic: string;
  custom: OrderCustom;
}
const orderPush: OrderPush = {
  title: 'Order shipped',
  body: 'Your order #1234 is on its way',
  topic: 'com.example.app',
  custom: { orderId: '1234', total: 10 },
};
await push.send(devices, orderPush);

interface WnsToast {
  text1: string;
  text2: string;
}
const toast: WnsToast = { text1: 'New message', text2: 'From Ana' };
await push.send([{ id: 'https://db5.notify.windows.com/?token=...', type: WNS }], toast);

class RawPayload {
  aps = { alert: 'Hi' };
}
interface MdmPayload {
  magic: string;
}
const mdm: MdmPayload = { magic: 'x' };
await push.send(devices, { rawPayload: new RawPayload(), mdm });

// Known fields are still checked on interface-typed payloads
interface BadOrderPush {
  title: number;
}
const badOrderPush: BadOrderPush = { title: 1 };
// @ts-expect-error title is a string
await push.send(devices, badOrderPush);

interface ProxySettings {
  host: string;
  port: number;
}
const webProxy: ProxySettings = { host: 'proxy.internal', port: 3128 };
interface WnsExtra {
  client_id: string;
  client_secret: string;
  notificationMethod: string;
}
const wnsSettings: WnsExtra = { client_id: 'a', client_secret: 'b', notificationMethod: 'sendRaw' };
new PushNotifications({ web: { proxy: webProxy }, wns: wnsSettings });

const readmeDevices = [
  { id: '<fcm-token>', type: FCM },
  { id: '<apns-device-token>', type: APN },
  { id: 'https://db5.notify.windows.com/?token=...', type: WNS },
  { id: 'amzn1.adm-registration.v3...', type: ADM },
  { endpoint: 'https://...', keys: { p256dh: '<key>', auth: '<secret>' } },
];
const readmeData = {
  title: 'New message',
  body: 'You have a new message from Ana',
  topic: 'com.example.app',
  custom: { conversationId: '42' },
  badge: 3,
  sound: 'default',
};
await push.send(readmeDevices, readmeData);

// docs/apns.md silent notification
await push.send(readmeDevices, {
  topic: 'com.example.app',
  silent: true,
  contentAvailable: true,
  pushType: 'background',
  custom: { syncId: 'abc' },
});
