import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { CAST_NAMESPACE, sendRoom } from '../app/Tv/castChannel.js';

const openTvPage = () => {
  const frames = [];
  const page = { listeners: {}, options: null, frames };
  const context = {
    addCustomMessageListener: (namespace, listener) => { page.listeners[namespace] = listener; },
    start: (options) => { page.options = options; },
  };
  const framework = {
    CastReceiverContext: { getInstance: () => context },
    CastReceiverOptions: class {},
    system: { MessageType: { JSON: 'JSON' } },
  };
  vm.runInNewContext(readFileSync(new URL('../public/cast.js', import.meta.url), 'utf8'), {
    window: { cast: { framework } },
    document: {
      createElement: () => {
        const frame = { remove: () => frames.splice(frames.indexOf(frame), 1) };
        return frame;
      },
      body: { appendChild: (frame) => frames.push(frame) },
    },
  });
  return page;
};

test('the TV page listens on the channel of the app and stays open without media', () => {
  const page = openTvPage();
  assert.equal(typeof page.listeners[CAST_NAMESPACE], 'function');
  assert.equal(page.options.customNamespaces[CAST_NAMESPACE], 'JSON');
  assert.equal(page.options.disableIdleTimeout, true);
});

test('the TV page opens a room once, follows a new room and ignores anything else', () => {
  const page = openTvPage();
  const send = (data) => page.listeners[CAST_NAMESPACE]({ data });
  [undefined, {}, { gameID: '12' }, { gameID: '../x' }, { gameID: '12345' }].forEach(send);
  assert.equal(page.frames.length, 0);

  send({ gameID: '0482' });
  const [first] = page.frames;
  assert.equal(first.src, './?tv=0482');
  send({ gameID: '0482' });
  assert.equal(page.frames[0], first, 'a reconnecting phone does not restart the game');

  send({ gameID: '7731' });
  assert.deepEqual(page.frames.map((frame) => frame.src), ['./?tv=7731']);
});

test('the phone keeps trying while the TV page starts and gives up in the end', async () => {
  const sent = [];
  let failures = 2;
  const session = {
    addChannel: async (namespace) => ({
      sendMessage: async (message) => {
        if (failures > 0) { failures -= 1; throw new Error('not ready'); }
        sent.push([namespace, message]);
      },
    }),
  };
  await sendRoom(session, '0482', { delay: 0 });
  assert.deepEqual(sent, [[CAST_NAMESPACE, { gameID: '0482' }]]);

  failures = Infinity;
  await assert.rejects(sendRoom(session, '0482', { attempts: 3, delay: 0 }), /not ready/);
});
