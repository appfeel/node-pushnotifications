/// <reference types="node" />

import type { IncomingHttpHeaders } from 'node:http';
import type { Agent } from 'node:https';
import type { AppOptions, Credential, FirebaseError, ServiceAccount } from 'firebase-admin/app';
import type { AndroidNotification } from 'firebase-admin/messaging';
import type {
  ApsNotificationInterruptionLevel,
  Notification as ApnsNotification,
  NotificationPushType,
  ProviderOptions,
} from '@parse/node-apn';

export = PushNotifications;

declare class PushNotifications {
  constructor(settings?: PushNotifications.Settings);

  /** Replaces the settings and reconnects to APNs. */
  setOptions(settings?: PushNotifications.Settings): void;

  /**
   * Sends `data` to every destination, grouped by service. Resolves to one result per service.
   * The promise is returned even when a callback is passed, and it rejects when a whole service fails.
   */
  send(
    destinations: PushNotifications.RegistrationId | readonly PushNotifications.RegistrationId[],
    data: PushNotifications.Data,
    callback?: PushNotifications.Callback
  ): Promise<PushNotifications.Result[]>;
  /** Web Push also takes a string, which is sent as is. */
  send(
    destinations:
      PushNotifications.WebPushSubscription | readonly PushNotifications.WebPushSubscription[],
    data: PushNotifications.Data | string,
    callback?: PushNotifications.Callback
  ): Promise<PushNotifications.Result[]>;
}

declare namespace PushNotifications {
  const FCM: 'fcm';
  const APN: 'apn';
  const WNS: 'wns';
  const ADM: 'adm';
  const WEB: 'webPush';

  type Method = typeof FCM | typeof APN | typeof WNS | typeof ADM | typeof WEB;

  // Destinations

  /** A device token with its service. */
  interface DeviceDestination {
    id: string;
    type: typeof FCM | typeof APN | typeof WNS | typeof ADM;
    topic?: never;
    condition?: never;
  }

  /** An FCM topic. Unrelated to `data.topic`, the APNs bundle ID. */
  interface FcmTopic {
    type: typeof FCM;
    topic: string;
    id?: never;
    condition?: never;
  }

  /** An FCM condition, for example `"'news' in topics && 'sports' in topics"`. */
  interface FcmCondition {
    type: typeof FCM;
    condition: string;
    id?: never;
    topic?: never;
  }

  /** The subscription a service worker gets from `pushManager.subscribe()`. */
  interface WebPushSubscription {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    expirationTime?: number | null;
  }

  /**
   * A destination. Plain strings still work, but the service is guessed from the token's format,
   * so prefer `{ id, type }`.
   */
  type RegistrationId = DeviceDestination | FcmTopic | FcmCondition | WebPushSubscription | string;

  // Settings

  /** The contents of a service account JSON file. */
  interface ServiceAccountJson {
    project_id?: string;
    client_email?: string;
    private_key?: string;
    [key: string]: any;
  }

  interface FcmBaseSettings extends Pick<
    AppOptions,
    | 'httpAgent'
    | 'projectId'
    | 'databaseURL'
    | 'storageBucket'
    | 'serviceAccountId'
    | 'databaseAuthVariableOverride'
  > {
    /** Prefix for the Firebase app created for each send. */
    appName?: string;
    /** Sends data-only messages for the legacy Cordova push plugin. */
    phonegap?: boolean;
  }

  /** Needs `serviceAccountKey` or `credential`. */
  type FcmSettings = FcmBaseSettings &
    (
      | {
          /** A service account, as a path or the parsed JSON file. */
          serviceAccountKey: string | ServiceAccount | ServiceAccountJson;
          /** A `firebase-admin` credential. Takes precedence over `serviceAccountKey`. */
          credential?: Credential;
        }
      | { serviceAccountKey?: string | ServiceAccount | ServiceAccountJson; credential: Credential }
    );

  /** Options for `web-push`'s `sendNotification`. */
  interface WebPushSettings {
    vapidDetails?: { subject: string; publicKey: string; privateKey: string };
    gcmAPIKey?: string;
    TTL?: number;
    headers?: Record<string, string>;
    contentEncoding?: 'aesgcm' | 'aes128gcm';
    urgency?: 'very-low' | 'low' | 'normal' | 'high';
    topic?: string;
    proxy?: string | Record<string, any>;
    agent?: Agent;
    timeout?: number;
  }

  interface WnsSettings {
    client_id?: string;
    client_secret?: string;
    accessToken?: string;
    headers?: Record<string, string>;
    launch?: string;
    duration?: string;
    /**
     * The `wns` function that sends each notification, for example `'sendToastText02'`. Required,
     * since passing `wns` replaces the default.
     */
    notificationMethod: string;
    /** Other options are passed to the `wns` function. */
    [key: string]: any;
  }

  interface AdmSettings {
    client_id?: string;
    client_secret?: string;
  }

  /** Each key replaces its default as a whole. */
  interface Settings {
    fcm?: FcmSettings;
    /** Passed to node-apn's `Provider`. */
    apn?: ProviderOptions;
    web?: WebPushSettings;
    wns?: WnsSettings;
    adm?: AdmSettings;
    /** Sends every destination except Web Push subscriptions through FCM. */
    isAlwaysUseFCM?: boolean;
  }

  // Data

  interface ApnsAlert {
    title?: string;
    subtitle?: string;
    body?: string;
    'title-loc-key'?: string;
    /** An array, or a JSON string array. */
    'title-loc-args'?: string[] | string;
    'subtitle-loc-key'?: string;
    'subtitle-loc-args'?: string[];
    'action-loc-key'?: string;
    'loc-key'?: string;
    /** An array, or a JSON string array. */
    'loc-args'?: string[] | string;
    'launch-image'?: string;
    action?: string;
    [key: string]: any;
  }

  /**
   * The notification. Each service reads the fields that apply to it, see docs/payload.md.
   * Other fields are allowed, since WNS and ADM pass them on.
   *
   * Open shapes in this file use `any` rather than `unknown` index signatures, so that values
   * typed with an interface or class are accepted. Known fields are still checked.
   */
  interface Data {
    // Common
    title?: string;
    body?: string;
    /** Your own key/value data. FCM converts the values to strings. */
    custom?: Record<string, any>;
    /** iOS: your app's bundle ID. APNs requires it. */
    topic?: string;
    priority?: 'high' | 'normal';
    badge?: number;
    /** The object form is for critical alerts on iOS. Don't send it to FCM destinations. */
    sound?: ApnsNotification['sound'];
    collapseKey?: string;
    contentAvailable?: boolean;
    silent?: boolean;
    /** Seconds. */
    timeToLive?: number;
    /** Unix timestamp in seconds. Takes precedence over `timeToLive`. */
    expiry?: number;
    clickAction?: string;
    locKey?: string;
    /** An array, or a JSON string array such as `'["Ana"]'`. */
    locArgs?: readonly string[] | string;
    titleLocKey?: string;
    /** An array, or a JSON string array. */
    titleLocArgs?: readonly string[] | string;

    // Android (FCM)
    icon?: string;
    image?: string;
    picture?: string;
    color?: string;
    tag?: string;
    android_channel_id?: string;
    notificationCount?: number;
    notificationPriority?: AndroidNotification['priority'];
    visibility?: AndroidNotification['visibility'];
    ticker?: string;
    sticky?: boolean;
    localOnly?: boolean;
    eventTimestamp?: Date;
    vibrateTimingsMillis?: readonly number[];
    defaultVibrateTimings?: boolean;
    defaultSound?: boolean;
    lightSettings?: AndroidNotification['lightSettings'];
    defaultLightSettings?: boolean;
    proxy?: AndroidNotification['proxy'];
    restrictedPackageName?: string;
    directBootOk?: boolean;
    analyticsLabel?: string;
    fcmOptions?: { analyticsLabel?: string };
    /** Used as the Android notification as is. */
    fcm_notification?: AndroidNotification;
    /** Leaves that part out of the FCM message. */
    providersExclude?: ReadonlyArray<'apns' | 'android'>;

    // iOS
    /** Replaces `title` and `body`. */
    alert?: string | ApnsAlert;
    category?: string;
    threadId?: string;
    mutableContent?: 0 | 1 | boolean;
    pushType?: NotificationPushType;
    interruptionLevel?: ApsNotificationInterruptionLevel;
    launchImage?: string;
    action?: string;
    urlArgs?: readonly string[];
    mdm?: string | Record<string, any>;
    truncateAtWordEnd?: boolean;
    encoding?: string;
    retries?: number;
    /** Another name for `locArgs`. */
    bodyLocArgs?: readonly string[] | string;
    /** A complete APNs payload. Replaces everything built from the other fields. */
    rawPayload?: Record<string, any>;

    // WNS
    headers?: Record<string, string>;
    launch?: string;
    duration?: string;

    // ADM
    consolidationKey?: string;

    /** Removed in 7.0. Pass `{ type: 'fcm', topic }` or `{ type: 'fcm', condition }` as a destination. */
    recipients?: never;

    [key: string]: any;
  }

  // Results

  /**
   * Error from `web-push`. The HTTP fields are set when the push service answered with an error
   * status: 404 or 410 means the subscription is gone. Invalid options and network errors are
   * plain errors without them.
   */
  interface WebPushError extends Error {
    statusCode?: number;
    headers?: IncomingHttpHeaders;
    body?: string;
    endpoint?: string;
  }

  interface FcmMessage {
    regId: string | FcmTopic | FcmCondition;
    originalRegId: string | FcmTopic | FcmCondition;
    messageId?: string;
    /**
     * The firebase-admin error, with its `code`. In the unlikely case that firebase-admin reports
     * something other than an `Error`, it is wrapped in a plain `Error` without `code`.
     */
    error: FirebaseError | null;
    errorMsg: string | null;
  }

  interface ApnMessage {
    regId: string;
    error: Error | null;
    /** Apple's reason, the HTTP status, or the transport error message. */
    errorMsg?: string | number;
  }

  interface WebPushMessage {
    regId: WebPushSubscription;
    error: WebPushError | null;
    errorMsg?: string;
  }

  interface WnsMessage {
    regId: string;
    error: Error | null;
    errorMsg?: string;
  }

  interface AdmMessage {
    regId: string;
    error: Error | null;
    errorMsg?: string;
  }

  interface UnknownMessage {
    /** The destination as passed to `send()`. */
    regId: unknown;
    error: Error;
  }

  type Message =
    FcmMessage | ApnMessage | WebPushMessage | WnsMessage | AdmMessage | UnknownMessage;

  interface ResultBase<M extends string, T> {
    method: M;
    /** Notifications the service accepted. */
    success: number;
    failure: number;
    message: T[];
  }

  type FcmResult = ResultBase<typeof FCM, FcmMessage>;
  type ApnResult = ResultBase<typeof APN, ApnMessage>;
  type WebPushResult = ResultBase<typeof WEB, WebPushMessage>;
  type WnsResult = ResultBase<typeof WNS, WnsMessage>;
  type AdmResult = ResultBase<typeof ADM, AdmMessage>;
  /** Destinations that couldn't be routed. */
  type UnknownResult = ResultBase<'unknown', UnknownMessage>;
  /** No destinations were passed. */
  type NoneResult = ResultBase<'none', never>;

  /** One per service used. Narrow on `method` for the exact message type. */
  type Result =
    FcmResult | ApnResult | WebPushResult | WnsResult | AdmResult | UnknownResult | NoneResult;

  type Callback = (error: Error | null, results?: Result[]) => void;
}
