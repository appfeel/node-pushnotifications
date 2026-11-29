import { expect } from 'chai';
import sinon from 'sinon';
import wns from 'wns';
import PN from '../../src/index.js';
import { testPushSuccess, testPushError, testPushException } from '../util.js';

const method = 'wns';
const regIds = [
  'https://db5.notify.windows.com/?token=AwYAAAD8sfbDrL9h7mN%2bmwlkSkQZCIfv4QKeu1hYRipj2zNvXaMi9ZAax%2f6CDfysyHp61STCO1pCFPt%2b9L4Jod72JhIcjDr8b2GxuUOBMTP%2b6%2bqxEfSB9iZfSATdZbdF7cJHSRA%3d',
  'https://db5.notify.windows.com/?token=AwYAAAD8sfbDrL9h7mN%2bmwlkSkQZCIfv4QKeu1hYRipj2zNvXaMi9ZAax%2f6CDfysyHp61STCO1pCFPt%2b9L4Jod72JhIcjDr8b2GxuUOBMTP%2b6%2bqxEfSB9iZfSATdZbdF7cJHSRA%3d',
  'https://db5.notify.windows.com/?token=AwYAAAD8sfbDrL9h7mN%2bmwlkSkQZCIfv4QKeu1hYRipj2zNvXaMi9ZAax%2f6CDfysyHp61STCO1pCFPt%2b9L4Jod72JhIcjDr8b2GxuUOBMTP%2b6%2bqxEfSB9iZfSATdZbdF7cJHSRA%3d',
];
const data = {
  title: 'title',
  body: 'body',
  sound: 'mySound.aiff',
  custom: {
    sender: 'appfeel-test',
  },
};
const wnsSendTileMethods = [
  'sendTileSquareBlock',
  'sendTileSquareText01',
  'sendTileSquareText02',
  'sendTileSquareText03',
  'sendTileSquareText04',
  'sendTileWideText01',
  'sendTileWideText02',
  'sendTileWideText03',
  'sendTileWideText04',
  'sendTileWideText05',
  'sendTileWideText06',
  'sendTileWideText07',
  'sendTileWideText08',
  'sendTileWideText09',
  'sendTileWideText10',
  'sendTileWideText11',
  'sendTileSquareImage',
  'sendTileSquarePeekImageAndText01',
  'sendTileSquarePeekImageAndText02',
  'sendTileSquarePeekImageAndText03',
  'sendTileSquarePeekImageAndText04',
  'sendTileWideImage',
  'sendTileWideImageCollection',
  'sendTileWideImageAndText01',
  'sendTileWideImageAndText02',
  'sendTileWideBlockAndText01',
  'sendTileWideBlockAndText02',
  'sendTileWideSmallImageAndText01',
  'sendTileWideSmallImageAndText02',
  'sendTileWideSmallImageAndText03',
  'sendTileWideSmallImageAndText04',
  'sendTileWideSmallImageAndText05',
  'sendTileWidePeekImageCollection01',
  'sendTileWidePeekImageCollection02',
  'sendTileWidePeekImageCollection03',
  'sendTileWidePeekImageCollection04',
  'sendTileWidePeekImageCollection05',
  'sendTileWidePeekImageCollection06',
  'sendTileWidePeekImageAndText01',
  'sendTileWidePeekImageAndText02',
  'sendTileWidePeekImage01',
  'sendTileWidePeekImage02',
  'sendTileWidePeekImage03',
  'sendTileWidePeekImage04',
  'sendTileWidePeekImage05',
  'sendTileWidePeekImage06',
];
const pn = new PN({
  wns: {
    notificationMethod: 'sendTileSquareBlock',
  },
});
const fErr = new Error('Forced error');
const sendWNS = {
  restore: () => {
    wnsSendTileMethods.forEach((wnsMethod) => {
      sendWNS[wnsMethod].restore();
    });
  },
};

const testSuccess = testPushSuccess(method, regIds);
const testError = testPushError(method, regIds, fErr.message);
const testException = testPushException(fErr.message);

let sendMethod;

function sendOkMethod() {
  wnsSendTileMethods.forEach((wnsMethod) => {
    sendWNS[wnsMethod] = sinon.stub(wns, wnsMethod).callsFake((channel, message, options, cb) => {
      expect(channel).to.be.a('string');
      expect(regIds).to.include(channel);
      expect(message).to.be.an('object');
      expect(message).to.have.deep.property('title', data.title);
      expect(message).to.have.deep.property('body', data.body);
      expect(message).to.have.deep.property('custom', data.custom);
      cb(null, {});
    });
  });
  return sendWNS;
}

function sendFailureMethod() {
  wnsSendTileMethods.forEach((wnsMethod) => {
    sendWNS[wnsMethod] = sinon.stub(wns, wnsMethod).callsFake((channel, message, options, cb) => {
      cb(null, {
        innerError: fErr.message,
      });
    });
  });
  return sendWNS;
}

function sendErrorMethod() {
  wnsSendTileMethods.forEach((wnsMethod) => {
    sendWNS[wnsMethod] = sinon.stub(wns, wnsMethod).callsFake((channel, message, options, cb) => {
      cb(fErr);
    });
  });
  return sendWNS;
}

function sendThrowExceptionMethod() {
  wnsSendTileMethods.forEach((wnsMethod) => {
    sendWNS[wnsMethod] = sinon.stub(wns, wnsMethod).callsFake(() => {
      throw fErr;
    });
  });
  return sendWNS;
}

describe('push-notifications-wns', () => {
  describe('send push notifications successfully', () => {
    before(() => {
      sendMethod = sendOkMethod();
    });

    after(() => {
      sendMethod.restore();
    });

    it('all responses should be successful (callback)', (done) => {
      pn.send(regIds, data, (err, results) => testSuccess(err, results, done));
    });

    it('all responses should be successful (promise)', (done) => {
      pn.send(regIds, data)
        .then((results) => testSuccess(null, results, done))
        .catch(done);
    });

    describe('sendRaw', () => {
      before(() => {
        sendWNS.sendRaw = sinon.stub(wns, 'sendRaw').callsFake((channel, message, options, cb) => {
          expect(channel).to.be.a('string');
          expect(regIds).to.include(channel);
          expect(message).to.be.a('string');
          expect(message).to.equal(JSON.stringify(data));
          cb(null, {});
        });
        sendMethod = sendWNS;
        pn.settings.wns.notificationMethod = 'sendRaw';
      });

      after(() => {
        sendMethod.restore();
        pn.settings.wns.notificationMethod = 'sendTileSquareBlock';
      });

      it('should send the correct payload as a raw string', (done) => {
        pn.send(regIds, data)
          .then((results) => testSuccess(null, results, done))
          .catch(done);
      });
    });
  });

  describe('send push notifications failure', () => {
    before(() => {
      sendMethod = sendFailureMethod();
    });

    after(() => {
      sendMethod.restore();
    });

    it('all responses should be failed (callback)', (done) => {
      pn.send(regIds, data, (err, results) => testError(err, results, done));
    });

    it('all responses should be failed (promise)', (done) => {
      pn.send(regIds, data)
        .then((results) => testError(null, results, done))
        .catch(done);
    });
  });

  describe('send push notifications error', () => {
    before(() => {
      sendMethod = sendErrorMethod();
    });

    after(() => {
      sendMethod.restore();
    });

    it('the error should be reported (callback)', (done) => {
      pn.send(regIds, data, (err, results) => testError(err, results, done));
    });

    it('the error should be reported (promise)', (done) => {
      pn.send(regIds, data)
        .then((results) => testError(null, results, done))
        .catch((err) => testError(err, undefined, done));
    });
  });

  describe('send push notifications throw exception', () => {
    before(() => {
      sendMethod = sendThrowExceptionMethod();
    });

    after(() => {
      sendMethod.restore();
    });

    it('the exception should be catched (callback)', (done) => {
      pn.send(regIds, data, (err, results) => testException(err, results, done)).catch(() => {}); // This is to avoid UnhandledPromiseRejectionWarning
    });

    it('the exception should be catched (promise)', (done) => {
      pn.send(regIds, data)
        .then((results) => testException(null, results, done))
        .catch((err) => testException(err, undefined, done));
    });
  });

  describe('concurrent sends', () => {
    let stub;

    afterEach(() => {
      stub.restore();
    });

    it('keeps the results of each call separate', () => {
      const pending = [];
      stub = sinon.stub(wns, 'sendTileSquareBlock').callsFake((channel, message, options, cb) => {
        pending.push(() => cb(null, {}));
      });

      const first = pn.send([regIds[0]], data);
      const second = pn.send([regIds[0], regIds[1]], data);
      pending.forEach((respond) => respond());

      return Promise.all([first, second]).then(([[a], [b]]) => {
        expect(a).to.not.equal(b);
        expect(a.success).to.equal(1);
        expect(a.message).to.have.lengthOf(1);
        expect(b.success).to.equal(2);
        expect(b.message).to.have.lengthOf(2);
      });
    });
  });
});
