/** Same value as NAMESPACE in public/cast.js, the page that the Chromecast opens. */
export const CAST_NAMESPACE = 'urn:x-cast:com.nielspet.tipsytraveller';

/** What useChromecast returns where Google Cast is not available. */
export const NO_CAST = {
  ChooserAnchor: null, isAvailable: false, isStarting: false, choose: async () => false, stop: async () => {},
};

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Tells the Chromecast which room to show. The page may still be starting, so try a few times. */
export const sendRoom = async (session, gameID, { attempts = 8, delay = 1500 } = {}) => {
  let channel = null;
  for (let attempt = 1; ; attempt += 1) {
    try {
      channel = channel || await session.addChannel(CAST_NAMESPACE);
      await channel.sendMessage({ gameID: String(gameID) });
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      await pause(delay);
    }
  }
};
