import http from 'node:http';
import { expect } from 'chai';
import sinon from 'sinon';
import { Messaging as fbMessaging } from 'firebase-admin/messaging';
import { getApps } from 'firebase-admin/app';
import PN from '../../src/index.js';
import { testPushSuccess } from '../util.js';

const method = 'fcm';
const regIds = [
  'APA91bFQCD9Ndd8uVggMhj1usfeWsKIfGyBUWMprpZLGciWrMjS-77bIY24IMQNeEHzjidCcddnDxqYo-UEV03xw6ySmtIgQyzTqhSxhPGAi1maf6KDMAQGuUWc6L5Khze8YK9YrL9I_WD1gl49P3f_9hr08ZAS5Tw',
];
const message = {
  title: 'title',
  body: 'body',
  sound: 'mySound.aiff',
  icon: 'testIcon',
  color: '#FF0000',
  clickAction: 'OPEN_ACTIVITY_1',
  android_channel_id: 'test_channel',
  tag: 'test-tag',
  badge: 5,
  ticker: 'test-ticker',
  sticky: true,
  visibility: 'public',
  localOnly: false,
  eventTimestamp: new Date('2026-01-07T12:00:00Z'),
  notificationPriority: 'high',
  vibrateTimingsMillis: [100, 200, 100],
  defaultVibrateTimings: false,
  defaultSound: true,
  analyticsLabel: 'test_analytics',
  custom: {
    sender: 'banshi-test',
  },
};
const fcmOpts = {
  fcm: {
    name: 'testAppName',
    credential: { getAccessToken: () => Promise.resolve({}) },
  },
};
const pn = new PN(fcmOpts);
const okResponse = { successCount: 1, failureCount: 0, responses: [{ error: null }] };
const fakeCredential = () => ({ getAccessToken: () => Promise.resolve({}) });

const testSuccess = testPushSuccess(method, regIds);

let sendMethod;

function sendOkMethod() {
  return sinon
    .stub(fbMessaging.prototype, 'sendEachForMulticast')
    .callsFake(function sendFCM(firebaseMessage) {
      const { custom, analyticsLabel, android_channel_id, ...notificationData } = message;

      expect(firebaseMessage.tokens).to.deep.equal(regIds);

      expect(firebaseMessage.android.priority).to.equal('high');
      expect(firebaseMessage.android.notification).to.deep.include({
        title: notificationData.title,
        body: notificationData.body,
        sound: notificationData.sound,
        icon: notificationData.icon,
        color: notificationData.color,
        clickAction: notificationData.clickAction,
        channelId: android_channel_id,
        tag: notificationData.tag,
        notificationCount: notificationData.badge,
        ticker: notificationData.ticker,
        sticky: notificationData.sticky,
        visibility: notificationData.visibility,
        localOnly: notificationData.localOnly,
        eventTimestamp: notificationData.eventTimestamp,
        priority: notificationData.notificationPriority,
        vibrateTimingsMillis: notificationData.vibrateTimingsMillis,
        defaultVibrateTimings: notificationData.defaultVibrateTimings,
        defaultSound: notificationData.defaultSound,
      });

      expect(firebaseMessage.android.fcmOptions).to.deep.equal({
        analyticsLabel,
      });

      expect(firebaseMessage.apns.payload.aps.sound).to.equal(notificationData.sound);

      expect(firebaseMessage.apns.payload.aps.alert).to.deep.include({
        title: notificationData.title,
        body: notificationData.body,
      });

      expect(firebaseMessage.data).to.deep.equal(custom);

      return Promise.resolve({
        successCount: 1,
        failureCount: 0,
        responses: [{ error: null }],
      });
    });
}

describe('push-notifications-fcm', () => {
  describe('send push notifications successfully', () => {
    before(() => {
      sendMethod = sendOkMethod();
    });

    after(() => {
      sendMethod.restore();
    });

    it('all responses should be successful', (done) => {
      pn.send(regIds, message)
        .then((results) => testSuccess(null, results, done))
        .catch(done);
    });
  });

  describe('per-recipient response mapping', () => {
    const notRegistered = Object.assign(new Error('Requested entity was not found.'), {
      code: 'messaging/registration-token-not-registered',
    });

    before(() => {
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEachForMulticast').callsFake(() =>
        Promise.resolve({
          successCount: 0,
          failureCount: 1,
          responses: [{ success: false, error: notRegistered }],
        })
      );
    });

    after(() => {
      sendMethod.restore();
    });

    it('keeps the original error object and its code', async () => {
      const results = await pn.send(regIds, message);
      const [entry] = results[0].message;
      expect(results[0].failure).to.equal(1);
      expect(entry.error).to.equal(notRegistered);
      expect(entry.error.code).to.equal('messaging/registration-token-not-registered');
      expect(entry.errorMsg).to.equal(notRegistered.message);
      expect(entry.regId).to.equal(regIds[0]);
      expect(entry.originalRegId).to.equal(regIds[0]);
    });
  });

  describe('messageId mapping', () => {
    const messageId = 'projects/test/messages/1';

    before(() => {
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEachForMulticast').callsFake(() =>
        Promise.resolve({
          successCount: 1,
          failureCount: 0,
          responses: [{ success: true, messageId }],
        })
      );
    });

    after(() => {
      sendMethod.restore();
    });

    it('returns the messageId from the FCM response', async () => {
      const results = await pn.send(regIds, message);
      expect(results[0].message[0].messageId).to.equal(messageId);
      expect(results[0].message[0].error).to.equal(null);
    });
  });

  describe('batch transport failure', () => {
    const transportError = new Error('FCM transport failed');

    before(() => {
      sendMethod = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(() => Promise.reject(transportError));
    });

    after(() => {
      sendMethod.restore();
    });

    it('rejects the send promise with the original error', async () => {
      let caught;
      try {
        await pn.send(regIds, message);
      } catch (err) {
        caught = err;
      }
      expect(caught).to.equal(transportError);
    });

    it('passes the original error to the callback', (done) => {
      pn.send(regIds, message, (err, results) => {
        try {
          expect(err).to.equal(transportError);
          expect(results).to.equal(undefined);
          done();
        } catch (e) {
          done(e);
        }
      }).catch(() => {});
    });
  });

  describe('multi-chunk send with one failing chunk', () => {
    const manyRegIds = Array.from({ length: 501 }, (_, i) => `${regIds[0]}-${i}`);
    const chunkError = new Error('second chunk failed');

    before(() => {
      sendMethod = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(({ tokens }) =>
          tokens.length === 1
            ? Promise.reject(chunkError)
            : Promise.resolve({
                successCount: tokens.length,
                failureCount: 0,
                responses: tokens.map(() => ({ success: true })),
              })
        );
    });

    after(() => {
      sendMethod.restore();
    });

    it('rejects when any chunk fails', async () => {
      let caught;
      try {
        await pn.send(manyRegIds, message);
      } catch (err) {
        caught = err;
      }
      expect(caught).to.equal(chunkError);
    });
  });

  describe('multi-chunk send with all chunks succeeding', () => {
    const manyRegIds = Array.from({ length: 501 }, (_, i) => `${regIds[0]}-${i}`);

    before(() => {
      sendMethod = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(({ tokens }) =>
          Promise.resolve({
            successCount: tokens.length,
            failureCount: 0,
            responses: tokens.map((_, i) => ({ success: true, messageId: `m${i}` })),
          })
        );
    });

    after(() => {
      sendMethod.restore();
    });

    it('merges the results of every chunk in order', async () => {
      const results = await pn.send(manyRegIds, message);
      expect(results).to.have.length(1);
      expect(sendMethod.callCount).to.equal(2);
      expect(results[0].success).to.equal(501);
      expect(results[0].failure).to.equal(0);
      expect(results[0].message).to.have.length(501);
      expect(results[0].message[500].originalRegId).to.equal(manyRegIds[500]);
      expect(results[0].message[500].messageId).to.equal('m0');
    });
  });

  describe('empty FCM response', () => {
    before(() => {
      sendMethod = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(() => Promise.resolve(undefined));
    });

    after(() => {
      sendMethod.restore();
    });

    it('rejects with a clear error', async () => {
      let caught;
      try {
        await pn.send(regIds, message);
      } catch (err) {
        caught = err;
      }
      expect(caught).to.be.instanceOf(Error);
      expect(caught.message).to.equal('FCM returned an empty response');
    });
  });

  describe('response without per-recipient results', () => {
    before(() => {
      sendMethod = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(() => Promise.resolve({ successCount: 1, failureCount: 0 }));
    });

    after(() => {
      sendMethod.restore();
    });

    it('reports every recipient as failed', async () => {
      const results = await pn.send(regIds, message);
      expect(results[0].success).to.equal(0);
      expect(results[0].failure).to.equal(regIds.length);
      expect(results[0].message[0].errorMsg).to.equal('unknown');
    });
  });

  describe('Firebase AppOptions', () => {
    // Sends once and returns the options the Firebase app was created with
    const appOptionsFor = async (fcm) => {
      let options;
      const stub = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(function captureOptions() {
          options = this.app.options;
          return Promise.resolve(okResponse);
        });
      try {
        await new PN({ fcm: { credential: fakeCredential(), ...fcm } }).send(regIds, message);
      } finally {
        stub.restore();
      }
      return options;
    };

    const forwarded = {
      projectId: 'my-firebase-project',
      databaseURL: 'https://my-database.firebaseio.com',
      storageBucket: 'my-bucket.appspot.com',
      serviceAccountId: 'my-service@my-project.iam.gserviceaccount.com',
      databaseAuthVariableOverride: { uid: 'test-user-123' },
    };

    Object.entries(forwarded).forEach(([key, value]) => {
      it(`passes ${key} to the Firebase app`, async () => {
        const options = await appOptionsFor({ [key]: value });
        expect(options[key]).to.deep.equal(value);
      });
    });

    it('passes the same httpAgent instance', async () => {
      const httpAgent = new http.Agent({ keepAlive: true });
      const options = await appOptionsFor({ httpAgent });
      expect(options.httpAgent).to.equal(httpAgent);
      httpAgent.destroy();
    });

    it('passes several options together', async () => {
      const options = await appOptionsFor(forwarded);
      expect(options).to.deep.include(forwarded);
    });

    it('does not pass httpsAgent, which is not a Firebase option', async () => {
      const options = await appOptionsFor({ httpsAgent: {} });
      expect(options).to.not.have.property('httpsAgent');
    });

    it('takes projectId from the credential when not set', async () => {
      const credential = { ...fakeCredential(), projectId: 'from-credential' };
      const options = await appOptionsFor({ credential });
      expect(options.projectId).to.equal('from-credential');
    });

    it('prefers an explicit projectId over the credential', async () => {
      const credential = { ...fakeCredential(), projectId: 'from-credential' };
      const options = await appOptionsFor({ credential, projectId: 'explicit' });
      expect(options.projectId).to.equal('explicit');
    });
  });

  describe('Firebase app lifecycle', () => {
    let stub;
    let baseline;

    beforeEach(() => {
      baseline = getApps().length;
    });

    afterEach(() => {
      stub?.restore();
      stub = undefined;
    });

    it('deletes the app after a successful send', async () => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEachForMulticast').resolves(okResponse);
      await pn.send(regIds, message);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('deletes the app after a failed send', async () => {
      stub = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .rejects(new Error('transport failure'));
      const [result] = await pn.send(regIds, message).catch((err) => [err]);
      expect(result).to.be.an('error');
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('creates no app when the message cannot be built', async () => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEachForMulticast').resolves(okResponse);
      const circular = {};
      circular.self = circular;
      const err = await pn.send(regIds, { ...message, custom: circular }).then(
        () => expect.fail('expected rejection'),
        (error) => error
      );
      expect(err.message).to.match(/circular/i);
      expect(stub.called).to.equal(false);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('waits for every chunk before deleting the app', async () => {
      const tokens = Array.from({ length: 501 }, (_, i) => `${regIds[0]}-${i}`);
      let appsWhileSecondChunkRuns;
      let secondChunkDone;
      const secondChunkFinished = new Promise((resolve) => {
        secondChunkDone = resolve;
      });
      stub = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .onFirstCall()
        .rejects(new Error('first chunk failed'))
        .onSecondCall()
        .callsFake(
          (msg) =>
            new Promise((resolve) => {
              setTimeout(() => {
                appsWhileSecondChunkRuns = getApps().length;
                resolve({
                  successCount: msg.tokens.length,
                  failureCount: 0,
                  responses: msg.tokens.map(() => ({ error: null })),
                });
                secondChunkDone();
              }, 20);
            })
        );

      const err = await pn.send(tokens, message).then(
        () => expect.fail('expected rejection'),
        (error) => error
      );
      await secondChunkFinished;

      expect(err.message).to.equal('first chunk failed');
      // The app still existed while the second chunk was in flight
      expect(appsWhileSecondChunkRuns).to.equal(baseline + 1);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('deletes the app when sendEachForMulticast throws synchronously', async () => {
      const syncError = new Error('sync throw');
      stub = sinon.stub(fbMessaging.prototype, 'sendEachForMulticast').throws(syncError);
      const err = await pn.send(regIds, message).then(
        () => expect.fail('expected rejection'),
        (error) => error
      );
      expect(err).to.equal(syncError);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('names the app after settings.fcm.appName', async () => {
      const appNames = [];
      stub = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(function recordApp() {
          appNames.push(this.app.name);
          return Promise.resolve(okResponse);
        });
      await new PN({ fcm: { appName: 'my-app', credential: fakeCredential() } }).send(
        regIds,
        message
      );
      expect(appNames).to.have.lengthOf(1);
      expect(appNames[0]).to.match(/^my-app:[0-9a-f-]{36}$/);
    });

    it('uses a separate app for each concurrent send', async () => {
      const appNames = [];
      stub = sinon
        .stub(fbMessaging.prototype, 'sendEachForMulticast')
        .callsFake(function recordApp() {
          appNames.push(this.app.name);
          return Promise.resolve(okResponse);
        });
      await Promise.all([pn.send(regIds, message), pn.send(regIds, message)]);
      expect(new Set(appNames).size).to.equal(2);
      expect(getApps()).to.have.lengthOf(baseline);
    });
  });
});
