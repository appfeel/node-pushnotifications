'use strict';

const { randomUUID } = require('node:crypto');
const { cert, deleteApp, initializeApp } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');

const { FCM_METHOD } = require('./constants');
const FcmMessage = require('./utils/fcmMessage');
const { containsValidRecipients } = require('./utils/tools');

// https://firebase.google.com/docs/cloud-messaging/send/admin-sdk?hl=en#send-a-batch-of-messages
const FCM_BATCH_SIZE = 500;

const getRecipientList = (obj) =>
  obj.tokens ?? [obj.token, obj.condition, obj.topic].filter(Boolean);

// Firebase AppOptions passed through from settings.fcm when set
const APP_OPTIONS = [
  'httpAgent',
  'projectId',
  'databaseURL',
  'storageBucket',
  'serviceAccountId',
  'databaseAuthVariableOverride',
];

const sendChunk = (firebaseApp, { recipients, firebaseMessage }) =>
  getMessaging(firebaseApp)
    .sendEachForMulticast(firebaseMessage)
    .then((response) => {
      if (!response) {
        throw new Error('FCM returned an empty response');
      }
      const recipientList = getRecipientList(recipients);
      if (response.responses !== undefined) {
        return {
          method: FCM_METHOD,
          success: response.successCount,
          failure: response.failureCount,
          message: response.responses.map((value, index) => {
            const regToken = recipientList[index];
            const errorMsg = value.error ? value.error.message || value.error : null;
            let error = null;
            if (value.error) {
              error = value.error instanceof Error ? value.error : new Error(errorMsg);
            }
            return {
              messageId: value.messageId,
              originalRegId: regToken,
              regId: regToken,
              error,
              errorMsg,
            };
          }),
        };
      }
      return {
        method: FCM_METHOD,
        success: 0,
        failure: recipientList.length,
        message: recipientList.map((value) => ({
          originalRegId: value,
          regId: value,
          error: new Error('unknown'),
          errorMsg: 'unknown',
        })),
      };
    });

// Build every chunk's message before creating the Firebase app, so a payload
// that fails to build can't leave an app behind
const buildChunks = (regIds, data) => {
  if (containsValidRecipients(data)) {
    if (data.recipients.to) {
      Object.assign(data.recipients, { topic: data.recipients.to });
    }
    return [data.recipients];
  }
  const chunks = [];
  for (let start = 0; start === 0 || start < regIds.length; start += FCM_BATCH_SIZE) {
    chunks.push({ tokens: regIds.slice(start, start + FCM_BATCH_SIZE) });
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
  const projectId =
    opts.projectId ?? credential.projectId ?? fcmSettings.serviceAccountKey?.project_id;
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
  const chunks = buildChunks(regIds, data).map((recipients) => ({
    recipients,
    firebaseMessage: fcmMessage.buildWithRecipients(recipients),
  }));

  // A new app per call, as before: concurrent sends never share or reuse an app.
  // The unique name avoids clashes in firebase-admin's app registry.
  const appName = `${settings.fcm.appName ?? 'node-pushnotifications'}:${randomUUID()}`;
  const firebaseApp = initializeApp(buildAppOptions(settings.fcm), appName);

  return sendChunks(firebaseApp, chunks);
};

module.exports = sendFCM;
