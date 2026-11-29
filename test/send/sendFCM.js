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
// FCM sends go through sendEach with one message per destination. The fakes in this
// file check the multicast shape: the shared message fields plus the list of tokens.
const asMulticast = (fake) =>
  function sendEach(messages) {
    const shared = { ...messages[0] };
    delete shared.token;
    // Every message must be the shared payload plus its own token
    messages.forEach((m) => expect(m).to.deep.equal({ ...shared, token: m.token }));
    return fake.call(this, { ...shared, tokens: messages.map((m) => m.token) });
  };

const testSuccess = testPushSuccess(method, regIds);

let sendMethod;

function sendOkMethod() {
  return sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
    asMulticast(function sendFCM(firebaseMessage) {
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
    })
  );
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
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(() =>
          Promise.resolve({
            successCount: 0,
            failureCount: 1,
            responses: [{ success: false, error: notRegistered }],
          })
        )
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
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(() =>
          Promise.resolve({
            successCount: 1,
            failureCount: 0,
            responses: [{ success: true, messageId }],
          })
        )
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
        .stub(fbMessaging.prototype, 'sendEach')
        .callsFake(asMulticast(() => Promise.reject(transportError)));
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
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(({ tokens }) =>
          tokens.length === 1
            ? Promise.reject(chunkError)
            : Promise.resolve({
                successCount: tokens.length,
                failureCount: 0,
                responses: tokens.map(() => ({ success: true })),
              })
        )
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
      sendMethod = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(({ tokens }) =>
          Promise.resolve({
            successCount: tokens.length,
            failureCount: 0,
            responses: tokens.map((_, i) => ({ success: true, messageId: `m${i}` })),
          })
        )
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
        .stub(fbMessaging.prototype, 'sendEach')
        .callsFake(asMulticast(() => Promise.resolve(undefined)));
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
        .stub(fbMessaging.prototype, 'sendEach')
        .callsFake(asMulticast(() => Promise.resolve({ successCount: 1, failureCount: 0 })));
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
      const stub = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(function captureOptions() {
          options = this.app.options;
          return Promise.resolve(okResponse);
        })
      );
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

    it('ignores serviceAccountKey for projectId when a credential is set', async () => {
      const options = await appOptionsFor({
        credential: fakeCredential(),
        serviceAccountKey: { project_id: 'from-key' },
      });
      expect(options.projectId).to.equal(undefined);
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
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').resolves(okResponse);
      await pn.send(regIds, message);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('deletes the app after a failed send', async () => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').rejects(new Error('transport failure'));
      const [result] = await pn.send(regIds, message).catch((err) => [err]);
      expect(result).to.be.an('error');
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('creates no app when the message cannot be built', async () => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').resolves(okResponse);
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
        .stub(fbMessaging.prototype, 'sendEach')
        .onFirstCall()
        .rejects(new Error('first chunk failed'))
        .onSecondCall()
        .callsFake(
          asMulticast(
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
          )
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

    it('deletes the app when sendEach throws synchronously', async () => {
      const syncError = new Error('sync throw');
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').throws(syncError);
      const err = await pn.send(regIds, message).then(
        () => expect.fail('expected rejection'),
        (error) => error
      );
      expect(err).to.equal(syncError);
      expect(getApps()).to.have.lengthOf(baseline);
    });

    it('names the app after settings.fcm.appName', async () => {
      const appNames = [];
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(function recordApp() {
          appNames.push(this.app.name);
          return Promise.resolve(okResponse);
        })
      );
      await new PN({ fcm: { appName: 'my-app', credential: fakeCredential() } }).send(
        regIds,
        message
      );
      expect(appNames).to.have.lengthOf(1);
      expect(appNames[0]).to.match(/^my-app:[0-9a-f-]{36}$/);
    });

    it('uses a separate app for each concurrent send', async () => {
      const appNames = [];
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake(
        asMulticast(function recordApp() {
          appNames.push(this.app.name);
          return Promise.resolve(okResponse);
        })
      );
      await Promise.all([pn.send(regIds, message), pn.send(regIds, message)]);
      expect(new Set(appNames).size).to.equal(2);
      expect(getApps()).to.have.lengthOf(baseline);
    });
  });

  describe('string alert', () => {
    let stub;

    beforeEach(() => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').resolves(okResponse);
    });

    afterEach(() => {
      stub.restore();
    });

    it('sends the string as the apns alert text', async () => {
      await pn.send(regIds, { ...message, alert: 'Hello' });
      const [[sent]] = stub.firstCall.args;
      expect(sent.apns.payload.aps.alert).to.equal('Hello');
    });
  });

  describe('string custom', () => {
    let stub;

    beforeEach(() => {
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').resolves(okResponse);
    });

    afterEach(() => {
      stub.restore();
    });

    it('sends it as message in data, like the Android data', async () => {
      await pn.send(regIds, { ...message, custom: 'hi' });
      const [[sent]] = stub.firstCall.args;
      expect(sent.data).to.deep.equal({ message: 'hi' });
      expect(sent.android.data.message).to.equal('hi');
    });
  });

  describe('topics and conditions', () => {
    let stub;
    let sentMessages;
    const ok = (messages) => ({
      successCount: messages.length,
      failureCount: 0,
      responses: messages.map((_, i) => ({ success: true, messageId: `msg-${i}` })),
    });

    beforeEach(() => {
      sentMessages = [];
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').callsFake((messages) => {
        sentMessages.push(...messages);
        return Promise.resolve(ok(messages));
      });
    });

    afterEach(() => {
      stub.restore();
    });

    it('sends to a topic', async () => {
      const destination = { type: 'fcm', topic: 'news' };
      const [result] = await pn.send([destination], message);
      expect(sentMessages).to.have.lengthOf(1);
      expect(sentMessages[0].topic).to.equal('news');
      expect(sentMessages[0]).to.not.have.any.keys('token', 'condition', 'type');
      expect(sentMessages[0].android.notification.title).to.equal(message.title);
      expect(result.success).to.equal(1);
      expect(result.message[0].regId).to.equal(destination);
      expect(result.message[0].originalRegId).to.equal(destination);
      expect(result.message[0].messageId).to.equal('msg-0');
    });

    it('sends to a condition', async () => {
      const destination = { type: 'fcm', condition: "'news' in topics" };
      await pn.send([destination], message);
      expect(sentMessages[0].condition).to.equal("'news' in topics");
      expect(sentMessages[0]).to.not.have.any.keys('token', 'topic', 'type');
    });

    it('mixes tokens and topics in input order', async () => {
      const topic = { type: 'fcm', topic: 'news' };
      const [result] = await pn.send([regIds[0], topic, `${regIds[0]}-2`], message);
      expect(sentMessages.map((m) => m.token ?? m.topic)).to.deep.equal([
        regIds[0],
        'news',
        `${regIds[0]}-2`,
      ]);
      expect(result.message.map((m) => m.regId)).to.deep.equal([
        regIds[0],
        topic,
        `${regIds[0]}-2`,
      ]);
    });

    it('sends a non-string id as a token', async () => {
      const [result] = await pn.send([{ id: 12345, type: 'fcm' }], message);
      expect(sentMessages[0].token).to.equal(12345);
      expect(result.message[0].regId).to.equal(12345);
    });

    it('fails only the destination FCM rejects', async () => {
      stub.restore();
      const invalid = Object.assign(new Error('Invalid topic'), {
        code: 'messaging/invalid-argument',
      });
      stub = sinon.stub(fbMessaging.prototype, 'sendEach').resolves({
        successCount: 1,
        failureCount: 1,
        responses: [
          { success: false, error: invalid },
          { success: true, messageId: 'msg-1' },
        ],
      });
      const [result] = await pn.send(
        [
          { type: 'fcm', topic: 'bad topic' },
          { type: 'fcm', topic: 'news' },
        ],
        message
      );
      expect(result.success).to.equal(1);
      expect(result.failure).to.equal(1);
      expect(result.message[0].error).to.equal(invalid);
      expect(result.message[1].messageId).to.equal('msg-1');
    });
  });
});
