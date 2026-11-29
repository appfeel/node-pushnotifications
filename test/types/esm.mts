// Type tests: compiled with `npm run test:types`, never run.
// The examples follow README.md and docs/. Lines marked @ts-expect-error must fail to compile.
// expectTypeOf checks exact types, so an accidental `any` fails too.

import { readFileSync } from 'node:fs';
import type { IncomingHttpHeaders } from 'node:http';
import type { ProviderOptions } from '@parse/node-apn';
import { expectTypeOf } from 'expect-type';
import { applicationDefault, type FirebaseError } from 'firebase-admin/app';
import PushNotifications, { ADM, APN, FCM, WEB, WNS } from '../../index.js';

type FcmRegId = string | PushNotifications.FcmTopic | PushNotifications.FcmCondition;

expectTypeOf(FCM).toEqualTypeOf<'fcm'>();
expectTypeOf(APN).toEqualTypeOf<'apn'>();
expectTypeOf(WNS).toEqualTypeOf<'wns'>();
expectTypeOf(ADM).toEqualTypeOf<'adm'>();
expectTypeOf(WEB).toEqualTypeOf<'webPush'>();
expectTypeOf(PushNotifications.APN).toEqualTypeOf<'apn'>();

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

expectTypeOf<NonNullable<PushNotifications.Settings['apn']>>().toEqualTypeOf<ProviderOptions>();
expectTypeOf<PushNotifications.AdmSettings>().toEqualTypeOf<{
  client_id?: string;
  client_secret?: string;
}>();

// @ts-expect-error gcm was removed in 5.0
new PushNotifications({ gcm: { id: 'key' } });
// @ts-expect-error unknown settings key
new PushNotifications({ fmc: {} });
// @ts-expect-error contentEncoding is 'aesgcm' or 'aes128gcm'
new PushNotifications({ web: { contentEncoding: 'gzip' } });
// @ts-expect-error node-apn 8 ignores voip
new PushNotifications({ apn: { production: true, voip: true } });
// @ts-expect-error unknown fcm option
new PushNotifications({ fcm: { credential: applicationDefault(), appname: 'typo' } });
// @ts-expect-error fcm needs serviceAccountKey or credential
new PushNotifications({ fcm: { appName: 'my-app' } });
// @ts-expect-error wns replaces the default notificationMethod, so it's required
new PushNotifications({ wns: { client_id: 'id', client_secret: 'secret' } });
// @ts-expect-error adm takes no other options
new PushNotifications({ adm: { client_id: 'id', client_secret: 'secret', region: 'eu' } });

// Other wns options are passed on to the wns function
new PushNotifications({ wns: { notificationMethod: 'sendRaw', cacheAccessTokens: true } });
interface WnsExtra {
  client_id: string;
  client_secret: string;
  notificationMethod: string;
  cacheAccessTokens: boolean;
}
const wnsSettings: WnsExtra = {
  client_id: 'a',
  client_secret: 'b',
  notificationMethod: 'sendRaw',
  cacheAccessTokens: true,
};
interface ProxySettings {
  host: string;
  port: number;
}
const webProxy: ProxySettings = { host: 'proxy.internal', port: 3128 };
new PushNotifications({ web: { proxy: webProxy }, wns: wnsSettings });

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
// @ts-expect-error FCM wants exactly one of topic and condition
const topicAndCondition: PushNotifications.RegistrationId = {
  type: FCM,
  topic: 'news',
  condition: "'news' in topics",
};
// @ts-expect-error with an id, the topic would be ignored
const idAndTopic: PushNotifications.RegistrationId = { type: FCM, id: 'token', topic: 'news' };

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
  titleLocArgs: ['Ana'],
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

// Critical alert sound on iOS
const critical: PushNotifications.Data = {
  topic: 'com.example.app',
  sound: { critical: 1, name: 'default', volume: 1 },
  interruptionLevel: 'critical',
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
// @ts-expect-error data.recipients was removed in 7.0
const recipients: PushNotifications.Data = { recipients: { topic: 'news' } };

// Payloads typed with interfaces and classes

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

// Sending

const results = await push.send(devices, data);
expectTypeOf(results).toEqualTypeOf<PushNotifications.Result[]>();

await push.send({ id: '<fcm-token>', type: FCM }, data);
await push.send([{ endpoint: 'https://...', keys: { p256dh: 'k', auth: 'a' } }], 'plain text');
await push.send({ endpoint: 'https://...', keys: { p256dh: 'k', auth: 'a' } }, 'plain text');
await push.send([{ id: '<fcm-token>', type: 'fcm' }] as const, data);
const readonlyDevices: readonly PushNotifications.RegistrationId[] = devices;
await push.send(readonlyDevices, data);

// @ts-expect-error only Web Push takes a string
push.send([{ id: '<fcm-token>', type: FCM }], 'plain text');
// @ts-expect-error only Web Push takes a string
push.send(devices, 'plain text');
// @ts-expect-error data is required
push.send(devices);

expectTypeOf(push.send(devices, data, () => {})).toEqualTypeOf<
  Promise<PushNotifications.Result[]>
>();
expectTypeOf<PushNotifications.Callback>().parameter(0).toEqualTypeOf<Error | null>();
expectTypeOf<PushNotifications.Callback>()
  .parameter(1)
  .toEqualTypeOf<PushNotifications.Result[] | undefined>();

// Results

for (const { method, success, failure } of results) {
  expectTypeOf(method).toEqualTypeOf<PushNotifications.Method | 'unknown' | 'none'>();
  expectTypeOf(success).toEqualTypeOf<number>();
  expectTypeOf(failure).toEqualTypeOf<number>();
}

// README: tokens and subscriptions to delete
const staleTokens = results
  .filter((r) => r.method === 'fcm')
  .flatMap((r) => r.message)
  .filter((m) => m.error?.code === 'messaging/registration-token-not-registered')
  .map((m) => m.regId);
expectTypeOf(staleTokens).toEqualTypeOf<FcmRegId[]>();

const expiredSubscriptions = results
  .filter((r) => r.method === 'webPush')
  .flatMap((r) => r.message)
  .filter((m) => m.error?.statusCode === 404 || m.error?.statusCode === 410)
  .map((m) => m.regId);
expectTypeOf(expiredSubscriptions).toEqualTypeOf<PushNotifications.WebPushSubscription[]>();

expectTypeOf<PushNotifications.FcmMessage>().toEqualTypeOf<{
  regId: FcmRegId;
  originalRegId: FcmRegId;
  messageId?: string;
  error: FirebaseError | null;
  errorMsg: string | null;
}>();
expectTypeOf<PushNotifications.ApnMessage>().toEqualTypeOf<{
  regId: string;
  error: Error | null;
  errorMsg?: string | number;
}>();
expectTypeOf<PushNotifications.WebPushMessage>().toEqualTypeOf<{
  regId: PushNotifications.WebPushSubscription;
  error: PushNotifications.WebPushError | null;
  errorMsg?: string;
}>();
expectTypeOf<PushNotifications.WnsMessage>().toEqualTypeOf<{
  regId: string;
  error: Error | null;
  errorMsg?: string;
}>();
expectTypeOf<PushNotifications.AdmMessage>().toEqualTypeOf<{
  regId: string;
  error: Error | null;
  errorMsg?: string;
}>();
expectTypeOf<PushNotifications.UnknownMessage>().toEqualTypeOf<{
  regId: unknown;
  error: Error;
}>();
expectTypeOf<PushNotifications.WebPushError['statusCode']>().toEqualTypeOf<number | undefined>();
expectTypeOf<PushNotifications.WebPushError['headers']>().toEqualTypeOf<
  IncomingHttpHeaders | undefined
>();

const first = results[0];
if (first.method === 'fcm') {
  expectTypeOf(first.message).toEqualTypeOf<PushNotifications.FcmMessage[]>();
  // @ts-expect-error an FCM regId can be a topic or condition object
  const regIdString: string = first.message[0].regId;
}
if (first.method === 'webPush') {
  expectTypeOf(first.message).toEqualTypeOf<PushNotifications.WebPushMessage[]>();
  const { error } = first.message[0];
  if (error) {
    // @ts-expect-error statusCode is unset for network and option errors
    const status: number = error.statusCode;
  }
}
if (first.method === 'apn') {
  expectTypeOf(first.message).toEqualTypeOf<PushNotifications.ApnMessage[]>();
}
if (first.method === 'unknown') {
  expectTypeOf(first.message).toEqualTypeOf<PushNotifications.UnknownMessage[]>();
}
if (first.method === 'none') {
  expectTypeOf(first.message).toEqualTypeOf<never[]>();
}

// @ts-expect-error 'gcm' is not a result method
if (first.method === 'gcm') {
}

// Internals aren't part of the types
// @ts-expect-error
push.getPushMethodByRegId('token');

// README example values, without annotations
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
