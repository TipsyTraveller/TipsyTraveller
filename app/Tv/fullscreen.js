const getDocument = (doc) => (doc !== undefined ? doc : (typeof document !== 'undefined' ? document : null));
const getWindow = (win) => (win !== undefined ? win : (typeof window !== 'undefined' ? window : null));

export const isEmbeddedFrame = (win) => {
  const targetWindow = getWindow(win);
  if (!targetWindow) return false;
  try {
    return targetWindow.self !== targetWindow.top;
  } catch {
    return true;
  }
};

export const isFullscreenSupported = (doc, win) => {
  const targetDocument = getDocument(doc);
  const root = targetDocument?.documentElement;
  if (!root || isEmbeddedFrame(win)) return false;

  const hasStandard = Boolean(
    targetDocument.fullscreenEnabled && typeof root.requestFullscreen === 'function'
  );
  const hasWebkit = Boolean(
    targetDocument.webkitFullscreenEnabled && typeof root.webkitRequestFullscreen === 'function'
  );
  return hasStandard || hasWebkit;
};

export const isFullscreenActive = (doc) => {
  const targetDocument = getDocument(doc);
  return Boolean(targetDocument?.fullscreenElement || targetDocument?.webkitFullscreenElement);
};

export const toggleFullscreen = async (doc, win) => {
  const targetDocument = getDocument(doc);
  if (!isFullscreenSupported(targetDocument, win)) return false;

  try {
    if (isFullscreenActive(targetDocument)) {
      const exit = targetDocument.exitFullscreen || targetDocument.webkitExitFullscreen;
      if (typeof exit !== 'function') return false;
      await exit.call(targetDocument);
      return true;
    }

    const root = targetDocument.documentElement;
    const enter = root.requestFullscreen || root.webkitRequestFullscreen;
    if (typeof enter !== 'function') return false;
    await enter.call(root);
    return true;
  } catch {
    return false;
  }
};

export const subscribeFullscreen = (callback, doc) => {
  const targetDocument = getDocument(doc);
  if (!targetDocument || typeof targetDocument.addEventListener !== 'function') {
    return () => {};
  }

  const handleChange = () => callback(isFullscreenActive(targetDocument));
  targetDocument.addEventListener('fullscreenchange', handleChange);
  targetDocument.addEventListener('webkitfullscreenchange', handleChange);
  return () => {
    targetDocument.removeEventListener('fullscreenchange', handleChange);
    targetDocument.removeEventListener('webkitfullscreenchange', handleChange);
  };
};
