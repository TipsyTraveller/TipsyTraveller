# Screens and navigation

The root navigator is defined in `app/app/app.js`. Headers are screen-owned; lobby,
account, and settings disable swipe gestures to protect scroll interaction.

## Flow

```text
Home → CreateGameScreen → HostName → LobbyScreen
Home → JoinGameScreen ───────────────→ LobbyScreen
LobbyScreen → CharacterSelection → GameScreen
Header/Dev Portal → AccountScreen or SettingsScreen
```

Development may start on `GameScreen` when `START_ON_DEV_GAME_SCREEN` in
`app/app/devGameRoute.js` is enabled; it is normally `false`.

## Screen responsibilities

- `Home`: create/join entry plus account/settings access. While `CHRISTMAS_ENABLED`
  in `app/shared/christmas/christmas.js` is on, a `KERSTEDITIE` quick start opens
  `HostName` with `CHRISTMAS_GAME_SETTINGS`, and snow and santa-hat decorations
  appear on Home, the board, the HUD and challenge cards.
- On a laptop-sized browser `KERSTEDITIE` creates the room with that device as host
  but not as player; its lobby adds the room code for the app, a QR code for the browser version, and keeps the TV view through
  vehicle selection and the game. Phone browsers do not show the button.
- `Tv`: spectator screen, opened from `TV-SCHERM`, `/?tv=PIN`, or directly on Android TV
  (`Platform.isTV`; the same APK has a leanback launcher entry, which `expo prebuild` would drop).
  Without a room it shows a `TV nnn` number until the host phone picks it with `CastButton`.
  Shows the room code, a QR code (`/?pin=PIN`, not on localhost) and the roster, then opens the board
  as a non-player with room code. Portrait browsers are asked to
  rotate on the board.
- Google Cast: on Android `CastButton` also starts a cast session (`useChromecast.android.js`,
  `react-native-google-cast`). The Chromecast then opens `public/cast.html`, the page registered as
  custom receiver, and the phone sends it `{ gameID }` on `CAST_NAMESPACE`. That page shows
  `/?tv=PIN` in a frame. The receiver app ID is in `AndroidManifest.xml`; the library's Expo plugin
  is not in `app.json`, and iOS is excluded in `react-native.config.js`.
- Party rooms: waiting team leaders see a betting panel instead of the challenge
  card (except Place Duel), and each completed round opens a gift overlay for one
  player. With a TV (`tvHost`), phones skip the tutorial and route overview; the
  TV runs `IntroDeck`, slides that advance by themselves and then set `introDone`. Its last
  slide is see-through: `RouteFlight` draws the route of that game on the 3D board behind it.
  In the party event the TV opens each turn with a road sign (`TurnSign`); phones run
  the same clock (`useTurnSign`) and only offer the die afterwards. The TV then replays the
  phone's roll with the same dice throw. `movementStartsAt` is later in a `tvHost` room, so
  every device waits for that replay. A judged challenge ends on every screen with a second road
  sign (`ResultSign`): the verdict plus one arrow per penalty or bet with the team
  name, what happened and who drinks because of it, from `getResultDrinks` in `party.js`. The answer stands on the
  sign. Only Place Duel, Size It Up and the quiz first show their map, scale or score for five seconds, without sips.
  On the TV a quiz card hides its question and options, so other teams cannot give the answer away.
  The sign stays until the active team taps Next Turn on its own sign; party rooms ignore `autoAdvance`.
- `CreateGameScreen`: three-step difficulty, duration, and player-range selection.
  Edit mode updates the same lobby; reducing capacity is rejected when the roster or
  Team 3 would no longer fit. Changing duration creates a new room route snapshot.
- `HostName`: obtains or creates device identity, reserves a four-digit code, loads
  authored content with bundled fallback, snapshots the route, creates room/player
  records, registers disconnect handling, and resets navigation to Home → Lobby.
- `JoinGameScreen`: validates room/name/expiry, restores same-device host identity,
  avoids duplicate insertion, assigns the least populated valid team, and joins.
- `LobbyScreen`: listens to room and roster, supports host removal and local players,
  starts character selection, and opens `RulesScreen`. START stays active for the host;
  a missing player or leader is only reported after a tap on it.
  Beta lobbies reserve two guest places and one leader phone per team, require
  exactly nine players to start, and return Home instead of opening ordinary room
  settings. The Beta Test portal supplies the host and six guest names at creation.
- `RulesScreen`: displays the concise how-to-play guide in the app's card style and
  returns automatically if the room advances from the lobby.
- `CharacterSelection`: identifies the local team role, preselects the leader's saved
  preferred vehicle, lets leaders name their team and choose one vehicle per team
  (requiring custom team names and unique vehicles per team in Christmas rooms),
  observes readiness, and enters the game when host initialization completes.
  Non-leaders spectate readiness.
- `GameScreen`: locks landscape, restores canonical gameplay, coordinates board and
  overlays, limits actions by role, shows canonical final standings, lets every player
  leave, lets only the host start a rematch, and unlocks orientation on unmount.
- `AccountScreen`: local username, badges, preferred vehicles, and gameplay-driven
  career statistics in AsyncStorage. Device identity regeneration remains in the
  development portal rather than the player account.
- `SettingsScreen`: local audio/haptics and camera preferences, host defaults for
  synchronized challenge timing, dice speed, and auto-advance, plus the guide and
  app information. New rooms snapshot the host defaults; changing another device's
  defaults does not alter an active room.

## Navigation parameter contracts

Create setup → HostName:

```js
{ difficulty, duration, nrOfPlayers, persons: {} }
```

HostName → LobbyScreen:

```js
{ gameID, isHost: true, hostName, ...gameSettings }
```

JoinGameScreen → LobbyScreen:

```js
{ gameID, isHost, gameSettings }
```

LobbyScreen → CharacterSelection:

```js
{ gameID, gameData, teamMembers }
```

LobbyScreen → CreateGameScreen edit mode:

```js
{ editingGameID, gameSettings: { difficulty, duration, nrOfPlayers, persons } }
```

CharacterSelection → GameScreen:

```js
{ gameID, gameData: { ...gameData, teamModels, teamNames }, teamMembers }
```

`gameID` selects the canonical record, `teamMembers` maps the local device to its
team/leader role, and `gameData` supplies room settings, host identity, route, and
models. Preserve these shapes or update every sender/receiver together.

Account and Settings require no parameters. Their back behavior returns directly to
Home; switching between them uses replacement to avoid nested stacks.
