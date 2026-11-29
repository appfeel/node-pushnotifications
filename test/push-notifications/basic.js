import { readFileSync } from 'node:fs';
import * as chai from 'chai';
import dirtyChai from 'dirty-chai';
import sinonChai from 'sinon-chai';
import { spy } from 'sinon';
import PN from '../../src/index.js';
import constants from '../../src/constants.js';

const { UNKNOWN_METHOD, WEB_METHOD, WNS_METHOD, ADM_METHOD, FCM_METHOD, APN_METHOD } = constants;
const serviceAccountKey = JSON.parse(
  readFileSync(new URL('../send/FCM-service-account-key.json', import.meta.url))
);
const { expect } = chai;
chai.use(dirtyChai);
chai.use(sinonChai);

describe('push-notifications: instantiation and class properties', () => {
  describe('exported method constants', () => {
    it('should export a constant for every push method', () => {
      expect(PN.WEB).to.equal(WEB_METHOD);
      expect(PN.WNS).to.equal(WNS_METHOD);
      expect(PN.ADM).to.equal(ADM_METHOD);
      expect(PN.FCM).to.equal(FCM_METHOD);
      expect(PN.APN).to.equal(APN_METHOD);
    });
  });

  describe('empty options', () => {
    it('should have send methods and settings options', () => {
      const pn = new PN();
      expect(pn).to.have.property('send');
      expect(pn.settings).to.have.property('gcm');
      expect(pn.settings).to.have.property('fcm');
      expect(pn.settings).to.have.property('apn');
      expect(pn.settings).to.have.property('adm');
      expect(pn.settings).to.have.property('wns');
      expect(pn.settings).to.have.property('web');
    });
  });

  describe('override options with constructor', () => {
    let pn;
    const settings = {
      fcm: {
        name: 'testAppName',
        serviceAccountKey,
      },
      apn: {
        token: {
          key: 'testKey',
          keyId: 'testKeyId',
          teamId: 'testTeamId',
        },
        cert: 'some-file-path',
        key: 'some-file-path',
      },
      wns: {
        client_id: 'client id',
        client_secret: 'client secret',
        notificationMethod: 'sendTileSquareBlock',
      },
      adm: {
        client_id: 'client id',
        client_secret: 'client secret',
      },
      web: {
        vapidDetails: {
          subject: "< 'mailto' Address or URL >",
          publicKey: '< URL Safe Base64 Encoded Public Key >',
          privateKey: '< URL Safe Base64 Encoded Private Key >',
        },
        gcmAPIKey: 'gcmkey',
        TTL: 2419200,
        contentEncoding: 'aes128gcm',
        headers: {},
      },
    };

    before(() => {
      pn = new PN(settings);
    });

    it('should override the given options', () => {
      expect(pn.settings.apn).to.eql(settings.apn);
      expect(pn.settings.fcm).to.eql(settings.fcm);
      expect(pn.settings.adm).to.eql(settings.adm);
      expect(pn.settings.wns).to.eql(settings.wns);
      expect(pn.settings.web).to.eql(settings.web);
    });
  });

  describe('setOptions', () => {
    let pn;
    const settings = {
      gcm: {
        id: '123',
        phonegap: false,
      },
      apn: {
        token: {
          key: 'test',
        },
      },
    };
    const apnShutdownSpy = spy();

    before(() => {
      pn = new PN();
      pn.apn.shutdown = apnShutdownSpy;
      pn.setOptions(settings);
    });

    it('should override the options', () => {
      expect(pn.settings.apn).to.eql(settings.apn);
      expect(pn.settings.gcm).to.eql(settings.gcm);
      expect(pn.settings).to.have.property('adm');
      expect(pn.settings).to.have.property('wns');
    });

    it('should shutdown any previous APN providers', () => {
      expect(apnShutdownSpy).to.have.been.calledOnce();
    });
  });

  describe('calling send with empty registration ids', () => {
    const test = (err, results, done) => {
      try {
        expect(err).to.equal(null);
        results.forEach((result) => {
          expect(result.method).to.equal('none');
          expect(result.success).to.equal(0);
          expect(result.failure).to.equal(0);
          expect(result.message.length).to.equal(0);
        });
        done(err);
      } catch (e) {
        done(err || e);
      }
    };
    it('should resolve the promise with an empty result', (done) => {
      const pn = new PN();
      pn.send()
        .then((results) => test(null, results, done))
        .catch(done);
    });

    it('should fire callback with an empty result', (done) => {
      const pn = new PN();
      pn.send(undefined, undefined, (err, results) => test(null, results, done));
    });
  });

  describe('check getPushMethodByRegId returns expected push method types', () => {
    const regIds = {
      androidRegId:
        'APA91bFQCD9Ndd8uVggMhj1usfeWsKIfGyBUWMprpZLGciWrMjS-77bIY24IMQNeEHzjidCcddnDxqYo-UEV03xw6ySmtIgQyzTqhSxhPGAi1maf6KDMAQGuUWc6L5Khze8YK9YrL9I_WD1gl49P3f_9hr08ZAS5Tw',
      androidWithAdmSubstringRegId:
        'APA9admQCD9Ndd8uVggMhj1usfeWsKIfGyBUWMprpZLGciWrMjS-77bIY24IMQNeEHzjidCcddnDxqYo-UEV03xw6ySmtIgQyzTqhSxhPGAi1maf6KDMAQGuUWc6L5Khze8YK9YrL9I_WD1gl49P3f_9hr08ZAS5Tw',
      androidWithAmznSubscringRegId:
        'amzn1mQCD9Ndd8uVggMhj1usfeWsKIfGyBUWMprpZLGciWrMjS-77bIY24IMQNeEHzjidCcddnDxqYo-UEV03xw6ySmtIgQyzTqhSxhPGAi1maf6KDMAQGuUWc6L5Khze8YK9YrL9I_WD1gl49P3f_9hr08ZAS5Tw',
      iOSRegId: '43e798c31a282d129a34d84472bbdd7632562ff0732b58a85a27c5d9fdf59b69',
      iOSRegIdLong:
        '80C2D3913EE662DD25C5A3B7FCC8CBBADCA9DA429D13F106F37BF8EA268AFC610824D1B378D6E5FAFA86C63A63FDADA7A9067E1B0BC461E4020346199000D26418F38E73E32174D69F69DC35BEA27CE5',
      windowsPhoneRegId:
        'https://db5.notify.windows.com/?token=AwYAAAD8sfbDrL9h7mN%2bmwlkSkQZCIfv4QKeu1hYRipj2zNvXaMi9ZAax%2f6CDfysyHp61STCO1pCFPt%2b9L4Jod72JhIcjDr8b2GxuUOBMTP%2b6%2bqxEfSB9iZfSATdZbdF7cJHSRA%3d',
      amazonRegId:
        'amzn1.adm-registration.v2.Y29tLmFtYXpvbi5EZXZpY2VNZXNzYWdpbmcuUmVnaXN0cmF0aW9uSWRFbmNyeXB0aW9uS2V5ITEhOE9rZ2h5TXlhVEFFczg2ejNWL3JMcmhTa255Uk5BclhBbE1XMFZzcnU1aFF6cTlvdU5FbVEwclZmdk5oTFBVRXVDN1luQlRSNnRVRUViREdQSlBvSzRNaXVRRUlyUy9NYWZCYS9VWTJUaGZwb3ZVTHhlRTM0MGhvampBK01hVktsMEhxakdmQStOSXRjUXBTQUhNU1NlVVVUVkFreVRhRTBCYktaQ2ZkUFdqSmIwcHgzRDhMQnllVXdxQ2EwdHNXRmFVNklYL0U4UXovcHg0K3Jjb25VbVFLRUVVOFVabnh4RDhjYmtIcHd1ZThiekorbGtzR2taMG95cC92Y3NtZytrcTRPNjhXUUpiZEk3QzFvQThBRTFWWXM2NHkyMjdYVGV5RlhhMWNHS0k9IW5GNEJMSXNleC9xbWpHSU52NnczY0E9PQ',
      webRegId: {
        endpoint: 'https://push.subscription.url',
        keys: {
          p256dh: 'userPublicEncryptionKey',
          auth: 'userAuthSecret',
        },
      },
      androidObject: {
        id: 'APA91bFQCD9Ndd8uVggMhj1usfeWsKIfGyBUWMprpZLGciWrMjS-77bIY24IMQNeEHzjidCcddnDxqYo-UEV03xw6ySmtIgQyzTqhSxhPGAi1maf6KDMAQGuUWc6L5Khze8YK9YrL9I_WD1gl49P3f_9hr08ZAS5Tw',
        type: 'gcm',
      },
      androidObjectWhatever: {
        id: 'whatever',
        type: 'gcm',
      },
      iosObject: {
        id: '43e798c31a282d129a34d84472bbdd7632562ff0732b58a85a27c5d9fdf59b69',
        type: 'apn',
      },
      iosObjectWhatever: {
        id: 'whatever',
        type: 'apn',
      },
      unknownRegId: 'abcdef',
    };

    it('Android / FCM', () => {
      let pn = new PN({});
      expect(pn.getPushMethodByRegId(regIds.androidRegId).regId).to.equal(regIds.androidRegId);
      expect(pn.getPushMethodByRegId(regIds.androidRegId).pushMethod).to.equal(FCM_METHOD);

      expect(pn.getPushMethodByRegId(regIds.androidWithAdmSubstringRegId).regId).to.equal(
        regIds.androidWithAdmSubstringRegId
      );
      expect(pn.getPushMethodByRegId(regIds.androidWithAdmSubstringRegId).pushMethod).to.equal(
        FCM_METHOD
      );

      expect(pn.getPushMethodByRegId(regIds.androidWithAmznSubscringRegId).regId).to.equal(
        regIds.androidWithAmznSubscringRegId
      );
      expect(pn.getPushMethodByRegId(regIds.androidWithAmznSubscringRegId).pushMethod).to.equal(
        FCM_METHOD
      );

      const settings = {
        isAlwaysUseFCM: true,
      };
      pn = new PN(settings);
      expect(pn.getPushMethodByRegId(regIds.unknownRegId).regId).to.equal(regIds.unknownRegId);
      expect(pn.getPushMethodByRegId(regIds.unknownRegId).pushMethod).to.equal(FCM_METHOD);

      expect(pn.getPushMethodByRegId(regIds.androidObject).regId).to.equal(regIds.androidObject.id);
      expect(pn.getPushMethodByRegId(regIds.androidObject).pushMethod).to.equal(FCM_METHOD);

      expect(pn.getPushMethodByRegId(regIds.androidObjectWhatever).regId).to.equal(
        regIds.androidObjectWhatever.id
      );
      expect(pn.getPushMethodByRegId(regIds.androidObjectWhatever).pushMethod).to.equal(FCM_METHOD);
    });

    it('Android / FCM with isAlwaysUseFCM', () => {
      const settings = {
        fcm: {
          name: 'testAppName',
          serviceAccountKey,
        },
      };
      const pn = new PN(settings);

      expect(pn.getPushMethodByRegId(regIds.androidRegId).regId).to.equal(regIds.androidRegId);
      expect(pn.getPushMethodByRegId(regIds.androidRegId).pushMethod).to.equal(FCM_METHOD);

      const updateSettings = {
        ...settings,
        isAlwaysUseFCM: true,
      };
      pn.setOptions(updateSettings);

      expect(pn.getPushMethodByRegId(regIds.iOSRegIdLong).regId).to.equal(regIds.iOSRegIdLong);
      expect(pn.getPushMethodByRegId(regIds.iOSRegIdLong).pushMethod).to.equal(FCM_METHOD);
    });

    it('iOS / APN', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.iOSRegId).regId).to.equal(regIds.iOSRegId);
      expect(pn.getPushMethodByRegId(regIds.iOSRegId).pushMethod).to.equal(APN_METHOD);

      expect(pn.getPushMethodByRegId(regIds.iosObject).regId).to.equal(regIds.iosObject.id);
      expect(pn.getPushMethodByRegId(regIds.iosObject).pushMethod).to.equal(APN_METHOD);

      expect(pn.getPushMethodByRegId(regIds.iosObjectWhatever).regId).to.equal(
        regIds.iosObjectWhatever.id
      );
      expect(pn.getPushMethodByRegId(regIds.iosObjectWhatever).pushMethod).to.equal(APN_METHOD);
    });

    it('iOS / APN long', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.iOSRegIdLong).regId).to.equal(regIds.iOSRegIdLong);
      expect(pn.getPushMethodByRegId(regIds.iOSRegIdLong).pushMethod).to.equal(APN_METHOD);
    });

    it('Windows Phone / WNS', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.windowsPhoneRegId).regId).to.equal(
        regIds.windowsPhoneRegId
      );
      expect(pn.getPushMethodByRegId(regIds.windowsPhoneRegId).pushMethod).to.equal(WNS_METHOD);
    });

    it('Amazon / ADM', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.amazonRegId).regId).to.equal(regIds.amazonRegId);
      expect(pn.getPushMethodByRegId(regIds.amazonRegId).pushMethod).to.equal(ADM_METHOD);
    });

    it('Web / WEB', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.webRegId).regId).to.equal(regIds.webRegId);
      expect(pn.getPushMethodByRegId(regIds.webRegId).pushMethod).to.equal(WEB_METHOD);
    });

    it('Unknown / UNKNOWN', () => {
      const pn = new PN();
      expect(pn.getPushMethodByRegId(regIds.unknownRegId).regId).to.equal(regIds.unknownRegId);
      expect(pn.getPushMethodByRegId(regIds.unknownRegId).pushMethod).to.equal(UNKNOWN_METHOD);
    });

    it('FCM topic and condition destinations', () => {
      const pn = new PN();
      const topic = { type: 'fcm', topic: 'news' };
      const condition = { type: 'fcm', condition: "'news' in topics" };
      expect(pn.getPushMethodByRegId(topic)).to.deep.equal({
        regId: topic,
        pushMethod: FCM_METHOD,
      });
      expect(pn.getPushMethodByRegId(topic).regId).to.equal(topic);
      expect(pn.getPushMethodByRegId(condition).pushMethod).to.equal(FCM_METHOD);
    });

    it('topic without type is unknown, with a hint', () => {
      const pn = new PN();
      const result = pn.getPushMethodByRegId({ topic: 'news' });
      expect(result.pushMethod).to.equal(UNKNOWN_METHOD);
      expect(result.reason).to.include("type: 'fcm'");
    });

    it('objects with a topic field keep their routing', () => {
      const pn = new PN();
      // Web Push subscription stored with extra fields
      const subscription = { endpoint: 'https://push.example.com/1', keys: {}, topic: 'x' };
      expect(pn.getPushMethodByRegId(subscription).pushMethod).to.equal(WEB_METHOD);
      // APNs row whose topic is the bundle ID
      const apnRow = { id: regIds.iOSRegId, type: APN_METHOD, topic: 'com.example.app' };
      expect(pn.getPushMethodByRegId(apnRow)).to.deep.equal({
        regId: regIds.iOSRegId,
        pushMethod: APN_METHOD,
      });
    });
  });

  describe('send() with removed or unknown destinations', () => {
    it('rejects data.recipients with a pointer to topic destinations', async () => {
      const pn = new PN();
      const callback = spy();
      const err = await pn
        .send(['some-token'], { title: 't', recipients: { to: 'news' } }, callback)
        .then(
          () => expect.fail('expected rejection'),
          (error) => error
        );
      expect(err.message).to.include("type: 'fcm'");
      expect(callback).to.have.been.calledOnceWith(err);
    });

    it('rejects data.recipients.condition too', async () => {
      const pn = new PN();
      const err = await pn
        .send(['some-token'], { title: 't', recipients: { condition: "'a' in topics" } })
        .then(
          () => expect.fail('expected rejection'),
          (error) => error
        );
      expect(err.message).to.include('data.recipients');
    });

    it('ignores empty or null data.recipients, as before', async () => {
      const pn = new PN();
      const [withEmpty] = await pn.send([], { title: 't', recipients: {} });
      const [withNull] = await pn.send([], { title: 't', recipients: null });
      expect(withEmpty.method).to.equal('none');
      expect(withNull.method).to.equal('none');
    });

    it('rejects instead of throwing when the callback throws', async () => {
      const pn = new PN();
      const boom = new Error('boom');
      const pending = pn.send(['some-token'], { title: 't', recipients: { to: 'news' } }, () => {
        throw boom;
      });
      const err = await pending.then(
        () => expect.fail('expected rejection'),
        (error) => error
      );
      expect(err).to.equal(boom);
    });

    it('routes a subscription with type fcm and topic to Web Push', () => {
      const pn = new PN();
      const subscription = { endpoint: 'https://push.example.com/1', type: 'fcm', topic: 'x' };
      expect(pn.getPushMethodByRegId(subscription).pushMethod).to.equal(WEB_METHOD);
    });

    it('reports a topic without type as unknown, with the hint', async () => {
      const pn = new PN();
      const [result] = await pn.send([{ topic: 'news' }], { title: 't' });
      expect(result.method).to.equal(UNKNOWN_METHOD);
      expect(result.message[0].error.message).to.include("type: 'fcm'");
    });
  });

  describe('callback that throws', () => {
    const boom = new Error('boom');

    it('send() calls the callback once and rejects with its error', () => {
      const pn = new PN();
      const callback = spy(() => {
        throw boom;
      });

      return pn.send(['unknown-reg-id'], { title: 'title' }, callback).then(
        () => expect.fail('expected rejection'),
        (err) => {
          expect(err).to.equal(boom);
          expect(callback).to.have.been.calledOnce();
        }
      );
    });

    it('sendWith() calls the callback once and rejects with its error', () => {
      const pn = new PN();
      const method = () => Promise.resolve({ method: 'fake', success: 1, failure: 0, message: [] });
      const callback = spy(() => {
        throw boom;
      });

      return pn.sendWith(method, ['id'], { title: 'title' }, callback).then(
        () => expect.fail('expected rejection'),
        (err) => {
          expect(err).to.equal(boom);
          expect(callback).to.have.been.calledOnce();
        }
      );
    });
  });
});
