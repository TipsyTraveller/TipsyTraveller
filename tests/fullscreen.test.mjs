import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isEmbeddedFrame,
  isFullscreenActive,
  isFullscreenSupported,
  subscribeFullscreen,
  toggleFullscreen,
} from '../app/Tv/fullscreen.js';

const createBrowser = ({ webkit = false, embedded = false, rejectEnter = false } = {}) => {
  const listeners = new Map();
  const calls = [];
  const doc = {
    fullscreenEnabled: !webkit,
    webkitFullscreenEnabled: webkit,
    fullscreenElement: null,
    webkitFullscreenElement: null,
    documentElement: {
      ...(webkit ? {
        webkitRequestFullscreen() {
          calls.push('webkitRequestFullscreen');
          if (rejectEnter) return Promise.reject(new Error('denied'));
          doc.webkitFullscreenElement = doc.documentElement;
          emit('webkitfullscreenchange');
          return Promise.resolve();
        },
      } : {
        requestFullscreen() {
          calls.push('requestFullscreen');
          if (rejectEnter) return Promise.reject(new Error('denied'));
          doc.fullscreenElement = doc.documentElement;
          emit('fullscreenchange');
          return Promise.resolve();
        },
      }),
    },
    ...(webkit ? {
      webkitExitFullscreen() {
        calls.push('webkitExitFullscreen');
        doc.webkitFullscreenElement = null;
        emit('webkitfullscreenchange');
        return Promise.resolve();
      },
    } : {
      exitFullscreen() {
        calls.push('exitFullscreen');
        doc.fullscreenElement = null;
        emit('fullscreenchange');
        return Promise.resolve();
      },
    }),
    addEventListener(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(listener);
    },
    removeEventListener(event, listener) {
      listeners.get(event)?.delete(listener);
    },
  };

  const emit = (event) => {
    listeners.get(event)?.forEach((listener) => listener());
  };

  const selfRef = {};
  const win = { self: selfRef, top: embedded ? {} : selfRef };
  return { calls, doc, emit, listeners, win };
};

test('standard Fullscreen API enters, notifies subscribers, and exits on toggle', async () => {
  const { calls, doc, win } = createBrowser();
  assert.equal(isEmbeddedFrame(win), false);
  assert.equal(isFullscreenSupported(doc, win), true);
  assert.equal(isFullscreenActive(doc), false);

  const states = [];
  const unsubscribe = subscribeFullscreen((active) => states.push(active), doc);

  assert.equal(await toggleFullscreen(doc, win), true);
  assert.equal(isFullscreenActive(doc), true);

  assert.equal(await toggleFullscreen(doc, win), true);
  assert.equal(isFullscreenActive(doc), false);

  unsubscribe();
  assert.equal(await toggleFullscreen(doc, win), true);

  assert.deepEqual(calls, ['requestFullscreen', 'exitFullscreen', 'requestFullscreen']);
  assert.deepEqual(states, [true, false]);
});

test('WebKit-prefixed Fullscreen API enters and exits cleanly', async () => {
  const { calls, doc, win } = createBrowser({ webkit: true });
  assert.equal(isFullscreenSupported(doc, win), true);

  const states = [];
  const unsubscribe = subscribeFullscreen((active) => states.push(active), doc);

  assert.equal(await toggleFullscreen(doc, win), true);
  assert.equal(isFullscreenActive(doc), true);
  assert.equal(await toggleFullscreen(doc, win), true);
  assert.equal(isFullscreenActive(doc), false);

  unsubscribe();
  assert.deepEqual(calls, ['webkitRequestFullscreen', 'webkitExitFullscreen']);
  assert.deepEqual(states, [true, false]);
});

test('embedded frames like Chromecast hide and block fullscreen', async () => {
  const { calls, doc, win } = createBrowser({ embedded: true });
  assert.equal(isEmbeddedFrame(win), true);
  assert.equal(isFullscreenSupported(doc, win), false);
  assert.equal(await toggleFullscreen(doc, win), false);
  assert.deepEqual(calls, []);
});

test('unsupported environments and browser rejections fail gracefully', async () => {
  assert.equal(isFullscreenSupported(null, null), false);
  assert.equal(isFullscreenActive(null), false);
  assert.equal(await toggleFullscreen(null, null), false);

  const { doc, win } = createBrowser({ rejectEnter: true });
  assert.equal(await toggleFullscreen(doc, win), false);
  assert.equal(isFullscreenActive(doc), false);
});
