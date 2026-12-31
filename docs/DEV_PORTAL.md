# Development portal

`app/shared/dev/DevPortal.js` mounts a floating Dev Lab control across screens. Its
visibility is set by `EXPO_PUBLIC_ENABLE_DEV_PORTAL`; when omitted, `__DEV__` is the
fallback. In a room only the host device shows it; outside a room every device does.
Position preference persists locally. The portal is development tooling,
not a production authorization boundary.

## Test room

`npm run test:room` starts Metro with `EXPO_PUBLIC_TEST_ROOM=9999`. Every development
client then returns to room 9999 by itself after a reload (`app/shared/dev/TestRoom.js`):

- `http://localhost:8081/?host` is the host screen. It resumes its room, or creates one.
- `http://localhost:8081/?host=new` starts a new game; the other screens follow.
- Any other browser profile, simulator or phone joins as a player.
- Once all three teams have a leader phone, the host leaves the lobby and every team
  picks a vehicle automatically. Use Kersteditie on Home to test those screens by hand.

The room lives in the configured Firebase project and carries `testRoom: true`; a room
without that flag is never overwritten. Production bundles ignore the variable.

## Capabilities

- **Beta Test:** edit the nine-player preset's countries, order, challenges and
  exact Team 1/2/3 content. Separate steps cover route editing, preview and player
  setup. Search countries and long content lists, add ordinary text challenges or
  edit their title/instructions, and set each selected challenge’s base drink
  penalty (0–9 sips per recipient), retaining each card’s existing recipient and
  result rules.
  Custom cards and penalties stay in the local draft and new room snapshot; they
  do not publish to the master catalogue. Toggle **Altijd spelen** to guarantee a
  selected challenge for every team: skipping its country carries it to the next
  landing without shortening the roll. Due cards take priority over roadblocks
  and Roadside Duels. Save one local draft, restore the preset, or inspect a
  read-only route/content preview, or create a real lobby with the host and six
  named guests without phones. Two further leader phones join by PIN. Invalid
  geometry/content is rejected; Belgium and Italy remain mandatory. See
  [BETA_SCENARIO.md](BETA_SCENARIO.md) for the contract and remaining gameplay work.
- **Kerstplanner:** open een land en kies voor Team 1, 2 en 3 elk een vaste
  opdracht. De standaardindeling vult alle 24 stops na de start, finish Griekenland inbegrepen, met 72 opdrachten,
  waaronder dertien feestopdrachten en twee quizvragen per team, zonder gewone tekstopdrachten. Kies **Gebruik standaardindeling** om een
  lokaal opgeslagen plan te vervangen. Bij GeoGuessr,
  Guess the Country Word, Personal Match en Size It Up kies je ook de concrete
  foto, het woord, de vraag of de ronde. Teams mogen op dezelfde stop hetzelfde
  type spelen met verschillende inhoud. Schrijf een tekstopdracht rechtstreeks
  bij het team waarvoor ze bedoeld is. Kies **Quizvraag** om vier keuzes en één
  juist antwoord vast te leggen. Bij een bestaande uitbeeldopdracht kun je het
  geheime woord wijzigen. Wijzigingen slaan automatisch lokaal op.
  **Test op kerstbord** opent een lokale preview met de opgeslagen indeling.
  **Kersteditie** maakt op de laptop direct een kamer met het lokaal opgeslagen
  plan. Een andere browser of webadres zonder opgeslagen plan gebruikt de
  standaardindeling. **Download kerstplan** bewaart op web een kopie als JSON.
- **Screens / Quick Start:** open the standalone **Minotaur Finale Sandbox** (with role switching for Host/Leader/TV, bot toggle, skip-preview, escape/timeout shortcuts, and podium handoff) or **Finale on Board** (3-team Christmas `GameScreen` starting in Greece); open mock two- or three-team GameScreen, quick-host a live
  multiplayer room directly on CharacterSelection with rival teams already ready, open
  mock character selection, create a live test lobby, or navigate to setup screens.
  **Christmas Board** opens the 25-stop Christmas itinerary locally during the
  seasonal edition.
- **Multiplayer:** quick-host a live test room, choose your ride, and play your
  first turn on the board. When a rival team is active, open this tab to pick
  its roll, resolve a roadblock, or skip a challenge and end the turn. The tab
  shows the room, active team, phase, and revision; a roll closes the portal
  so you can watch the board. These controls are available to the host in rooms
  created by the Dev Portal (`devTurnTesting: true`). While hosting a connected
  live room on `GameScreen`, **Jump Room to Minotaur Finale** moves all teams to
  Greece, clears remaining gifts, and opens a fresh Minotaur Finale across all
  connected phones and the TV. The same tab can fill
  lobbies by PIN, add/remove team bots, and assign default vehicles.
  These bot/fill/vehicle shortcuts reject beta rooms.
- **Board & Game Tools:** force rolls 1–3, launch the **Minotaur Finale** on the
  current local board or live room (or open the standalone Finale Sandbox), move to a route stop and open its challenge,
  skip active challenge/roadblock steps, test or clear roadblocks, and reset board
  state. Test Roadblock Event opens a mock board from Home and runs on the current
  mock board when it is waiting for a roll. Use Instant Board Play to test from a
  live room. The shortcut places the barrier on the next leg from the
  active team's current position and may use a relaxed detour only when that leg has
  no production-valid pair. Use several route families and roll lengths to inspect
  production-validated branches, both temporary challenges, and final rejoin.
- **Countries (web only):** list/reorder/remove authored stops, edit challenge pools,
  and place or move stop markers on the 3D map.
- **Identity & Tools:** inspect/regenerate anonymous device identity, view environment
  flags, and explicitly clear local application data.

Mock games use `DEV-INSTANT` or `DEV-MOCK`, load the authored catalogue where
possible, and otherwise fall back to bundled content. Board tools operate on the
active itinerary; country authoring shows the full catalogue. Live rooms retain their
immutable route snapshot.

## Content authoring contract

Country writes use `countryStopsService.js`: Firestore country/challenge documents
are primary, with local cache and Realtime Database fallback. A marker move updates
only the affected stop document. Removing a catalogue stop does not mutate existing
room snapshots. New snapshots rotate among five curated edge-country starts and
retain Greece as the finish; Belgium remains available as an intermediate stop.

The Countries tab and map-placement UI are web-only. Placement hides the die, keeps
the target marker visible, and uses the board-coordinate data shape documented in
[3D_BOARD.md](3D_BOARD.md). Current unauthenticated authoring is a known security gap;
see [MULTIPLAYER.md](MULTIPLAYER.md).

## Main files

- `app/shared/dev/devConfig.js`: visibility.
- `DevPortal.js`, `DevPortalButton.js`, `DevPortalModal.js`: container and UI.
- `MinotaurPreview.js`: standalone Minotaur Finale sandbox with role switching, bot control, and podium preview.
- `CountryStopsTab.js`: web authoring controls.
- `BetaTestTab.js`, `betaDraft.js`, `betaRoomService.js`: beta editor, local draft,
  snapshot preview and real nine-player room setup (all platforms).
- `ChristmasPlanTab.js`, `app/GameScreen/constants/christmasPlan.js`: kerstplanner,
  validatie en kamersnapshot met drie opdrachten per speelbare stop.
- `devNavigation.js`: navigation ref and instant starters.
- `devFirebaseService.js`: test rooms, bots, ready-up.
- `devEventBus.js`: decoupled board actions and placement handoff.
