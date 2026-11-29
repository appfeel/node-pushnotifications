'use strict';

const { randomUUID } = require('node:crypto');
const { cert, deleteApp, initializeApp } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');

const { FCM_METHOD } = require('./constants');
const FcmMessage = require('./utils/fcmMessage');

// https://firebase.google.com/docs/cloud-messaging/send/admin-sdk?hl=en#send-a-batch-of-messages
const FCM_BATCH_SIZE = 500;

// The FCM target for a destination: a device token, or a { type: 'fcm' } topic or condition.
// Only the target keys are passed on, so other fields of the caller's object never reach FCM.
const toTarget = (destination) => {
  if (typeof destination !== 'object' || destination === null) {
    return { token: destination };
  }
  const target = {};
  if ('topic' in destination) target.topic = destination.topic;
  if ('condition' in destination) target.condition = destination.condition;
  return target;
};

// Firebase AppOptions passed through from settings.fcm when set
const APP_OPTIONS = [
  'httpAgent',
  'projectId',
  'databaseURL',
  'storageBucket',
  'serviceAccountId',
  'databaseAuthVariableOverride',
];

const sendChunk = (firebaseApp, { destinations, messages }) =>
  getMessaging(firebaseApp)
    .sendEach(messages)
    .then((response) => {
      if (!response) {
        throw new Error('FCM returned an empty response');
      }
      if (response.responses !== undefined) {
        return {
          method: FCM_METHOD,
          success: response.successCount,
          failure: response.failureCount,
          message: response.responses.map((value, index) => {
            const destination = destinations[index];
            const errorMsg = value.error ? value.error.message || value.error : null;
            let error = null;
            if (value.error) {
              error = value.error instanceof Error ? value.error : new Error(errorMsg);
            }
            return {
              messageId: value.messageId,
              originalRegId: destination,
              regId: destination,
              error,
              errorMsg,
            };
          }),
        };
      }
      return {
        method: FCM_METHOD,
        success: 0,
        failure: destinations.length,
        message: destinations.map((value) => ({
          originalRegId: value,
          regId: value,
          error: new Error('unknown'),
          errorMsg: 'unknown',
        })),
      };
    });

// Build every message before creating the Firebase app, so a payload that
// fails to build can't leave an app behind
const buildChunks = (destinations, fcmMessage) => {
  const chunks = [];
  for (let start = 0; start < destinations.length; start += FCM_BATCH_SIZE) {
    const chunk = destinations.slice(start, start + FCM_BATCH_SIZE);
    chunks.push({
      destinations: chunk,
      messages: chunk.map((destination) => fcmMessage.buildWithRecipients(toTarget(destination))),
    });
  }
  return chunks;
};

const buildAppOptions = (fcmSettings) => {
  const credential = fcmSettings.credential || cert(fcmSettings.serviceAccountKey);
  const opts = { credential };
  APP_OPTIONS.forEach((prop) => {
    if (fcmSettings[prop] !== undefined) {
      opts[prop] = fcmSettings[prop];
    }
  });
  // firebase-admin only detects the project from its own credential class, so a
  // credential created by another firebase-admin copy needs the ID passed explicitly
  const projectId = opts.projectId ?? credential.projectId;
  if (projectId !== undefined) {
    opts.projectId = projectId;
  }
  return opts;
};

const deleteAppQuietly = async (firebaseApp) => {
  try {
    await deleteApp(firebaseApp);
  } catch {
    // Cleanup errors must not change the send result
  }
};

// Delete the app only after every chunk has settled; deleting it earlier fails
// the chunks still in flight. The async callback turns synchronous throws into
// rejections, so the app is deleted in every case.
const sendChunks = async (firebaseApp, chunks) => {
  const outcomes = await Promise.allSettled(
    chunks.map(async (chunk) => sendChunk(firebaseApp, chunk))
  );
  await deleteAppQuietly(firebaseApp);

  const failed = outcomes.find((outcome) => outcome.status === 'rejected');
  if (failed) {
    throw failed.reason;
  }

  const resumed = {
    method: FCM_METHOD,
    success: 0,
    failure: 0,
    message: [],
  };
  outcomes.forEach(({ value }) => {
    resumed.success += value.success;
    resumed.failure += value.failure;
    resumed.message.push(...value.message);
  });
  return resumed;
};

const sendFCM = (regIds, data, settings) => {
  const fcmMessage = FcmMessage.build(data, settings.fcm);
  const chunks = buildChunks(regIds, fcmMessage);

  // A new app per call, as before: concurrent sends never share or reuse an app.
  // The unique name avoids clashes in firebase-admin's app registry.
  const appName = `${settings.fcm.appName ?? 'node-pushnotifications'}:${randomUUID()}`;
  const firebaseApp = initializeApp(buildAppOptions(settings.fcm), appName);

  return sendChunks(firebaseApp, chunks);
};

module.exports = sendFCM;
