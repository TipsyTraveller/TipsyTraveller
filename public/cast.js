// Page that a Chromecast opens when a phone casts. It answers the phone at once and
// keeps the cast session alive, while the heavy game loads in a frame.
(function () {
  // Same value as CAST_NAMESPACE in app/Tv/castChannel.js.
  var NAMESPACE = 'urn:x-cast:com.nielspet.tipsytraveller';
  var framework = window.cast.framework;
  var context = framework.CastReceiverContext.getInstance();
  var options = new framework.CastReceiverOptions();
  var shownRoom = null;
  var frame = null;

  // A phone sends its room again after every reconnect; the running game must not restart.
  context.addCustomMessageListener(NAMESPACE, function (event) {
    var room = String((event.data && event.data.gameID) || '');
    if (!/^\d{4}$/.test(room) || room === shownRoom) return;
    shownRoom = room;
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.allow = 'autoplay';
    frame.src = './?tv=' + room;
    document.body.appendChild(frame);
  });

  // There is no media, so without this the Chromecast closes the game as idle.
  options.disableIdleTimeout = true;
  options.skipPlayersLoad = true;
  options.customNamespaces = {};
  options.customNamespaces[NAMESPACE] = framework.system.MessageType.JSON;
  context.start(options);
}());
