# Multiplayer, Firebase, and identity

## Data ownership

| Data | Owner |
|---|---|
| Device ID, saved profile, career sync checkpoints | AsyncStorage |
| Room settings, route snapshot, roster, vehicle choices | Realtime Database |
| Turn, roll, progress, challenge, roadblock, score, completion | Realtime Database gameplay record |
| Country and challenge authoring | Cloud Firestore |
| Per-frame animation and camera state | Local React/Three.js refs |

`firebaseConfig.js` exports `db` (Realtime Database) and `firestore`. The web API key
identifies the Firebase project; it is not a secret or an authorization boundary.

## Realtime Database shape

```text
tvs/{code}: openedAt, gameID?
  one entry per TV that waits for a cast; removed once it opens the room or disconnects

games/{gameID}
  difficulty, duration, nrOfPlayers, persons
  roomRules/{challengeTimerPace, fastDiceAnimations, autoAdvance}
  HostName, createdAt, hostDeviceID, status, disconnectedAt?
  teamModels/{team1|team2|team3}: modelId
  teamNames/{team1|team2|team3}: displayName
  routeStops[]: ordered snapshot, immutable during one session and replaced on rematch
  betaScenario?: schemaVersion 1, presetId, playerCount 9, stops/{countryId}
    challenge, contentByTeam/{team1|team2|team3}
  tvHost?: a TV shows this room; set by the TV itself, cleared by the host phone
  eventScenario?: schemaVersion 1, eventId (party event; no beta roster rules)
  gameplay
    schemaVersion: 12
    sessionId, revision, phase, activeTeamId, turnNumber, updatedAt
    teamProgress/{teamId}: currentLeg, isDone, score,
      challengePoints, finishPosition?, detour?
      playerDrinks/{playerPushKey}: name, drinks
    careerCounters/{playerPushKey}: diceRolls, challengesCompleted, toursCompleted
    currentAction: id, type, teamId, value, fromLeg, targetLeg,
      inputMethod, startedAt, movementStartsAt, movementEndsAt,
      movementPath?, detourStartStep?, detourStep?, detourSegmentType?
    challengeStop, challengeStopData, challengeId, challengeRound
    roadblock, roadblockHistory[], usedMonumentIds[], usedSizeRoundIds[],
      usedPersonalQuestionIds[], usedCountryWords[], usedChallengeKeys[]
    starterRoll?: { round, contenders[], rolls, tieContenders?, winnerTeamId?,
      startedAt, roundStartedAt, resolvedAt, lastRound? }
    playedBetaStopIdsByTeam?/{teamId}: source country IDs of opened required beta cards
    playedChristmasTypesByTeam?/{teamId}: minigame types and party activity kinds opened for that team
    bets?/{teamId}: { turnNumber, success, sips }, written by waiting team leaders
    introDone?: the host screen has shown the rules and the route
    minotaurFinale?: startsAt, revealed?, teams/{teamId}:
      step, mistakes, revision, finished, settled?, points?, sips?
    cardTimer?: turn number whose card countdown has started
    party?: host-written { turn, played, stats, gift, gifted, betResult } (see party.js)
    targetCursors/{teamId}: { count, lastPlayerId, counts, byRole } (fair per-team rotation)
    butlerTasks/{teamId}: open Drink Butler task (butlerPlayerId, butlerName, butlerTeamId, sips)
    butlerPlayed?: the Drink Butler card has come up in this game
    butlerResult: last Drink Butler verdict (teamId, succeeded, points, sips, butlerName, resolvedAt)
players/{gameID}
  playerCounter
  team1|team2|team3/{pushKey}: name, isLeader, deviceID
gameContent/countryStops: mirrored content fallback
gameContent/monumentPool: mirrored GeoGuessr fallback
```

Null Firebase fields may be omitted. Empty team placeholders begin as empty strings
and become objects when players are pushed. Preserve these compatibility quirks
unless every reader and writer is migrated together.

Schema 12 adds `usedPersonalQuestionIds` and the Match Your Teammate round snapshot.
The synchronized round moves through private answer handoff, timed team guess, and
result stages. Its result transaction awards points and per-player drinks together,
and any connected client may finalize an expired guess without duplicating awards.
Older rooms lazily receive an empty used-question list.

Beta rooms created by Dev Portal use the optional [beta contract](BETA_SCENARIO.md).
They begin with seven registered people and reserve the two remaining slots for
real leader phones. Beta joins, host roster changes and both start transitions
atomically inspect room status and roster in a common-root transaction; callbacks
recheck the current data on retries. Start requires nine players, three per team,
and three distinct leader phones. Ordinary room settings cannot replace a beta
route. In-game fixed-content selection and beta rematch preservation are pending B;
the presence of the snapshot alone does not yet implement those behaviors.

Schema 11 adds `usedSizeRoundIds` and the single-team Size It Up round snapshot.
Estimate adjustments are written only when an interaction commits, not on every
rendered slider frame. The active leader locks the estimate; any connected client may
finalize the last synchronized estimate after its deadline. The transaction computes
the authoritative percentage error and applies the whole-team failure penalty once.
Older rooms lazily receive an empty used-round list and otherwise retain their
existing challenge snapshot.

Schema 9 adds monotonic per-session career counters keyed by the stable roster player
ID. A saved local profile synchronizes only its matching roster entry into lifetime
AsyncStorage statistics, using per-session checkpoints so reconnects and rematches do
not replay increments. Session sips continue to come from the canonical drink ledger.

Schema 8 uses the roster push key as the stable player ID for drink totals. Team drink
totals are derived by summing `playerDrinks`; they are not stored separately. When an
older room is opened, its name-keyed player ledger (or team-only total) is migrated in
a gameplay transaction. Names are retained only as display snapshots, so renaming a
roster entry keeps the same total. Schema 7 stores an active detour under the affected
team's progress so turn ownership can rotate normally. In-flight schema 6 detour
waypoint indexes are normalized when their movement or challenge completes.

## Firestore content

- `countries/{stopId}`: identity, name/code/city/landmark, order, board position and
  version, accent, embedded challenges, update time.
- `challenges/{challengeDocId}`: normalized challenge fields, country relation,
  content, authoritative base `penaltySips`, type, timing/scoring/word metadata,
  Personal Match and Size It Up pool metadata, accuracy metadata, order, update time.
- `geoGuessrChallenges/{locationId}`: normalized location, map position, photo URL,
  attribution, clue, and version metadata.
- `gameContent/monumentPool`: collection/version/count manifest.

`countryStopsService.js` reads Firestore first, seeds or migrates country content when
needed, and maintains localStorage/Realtime Database fallbacks. GeoGuessr content is
client-read-only: invalid or incomplete versioned content falls back to bundled data.
Country/challenge authoring remains unauthenticated for Dev Portal compatibility and
is a known development-only security risk.

## Room lifecycle

- Room codes are random four-digit strings and may start with zero. Availability is
  checked client-side, so simultaneous creators can theoretically collide.
- Creation writes settings, the route snapshot, host metadata, `status: lobby`, team
  placeholders, and the host player record.
- Lobby clients subscribe to both game and player records. Starting clears prior
  model choices and sets `status: characterSelection`.
- Each leader writes its team model and name transactionally (Christmas rooms reject
  duplicate vehicles across teams). When all required teams are ready, the host
  transaction creates initial gameplay and sets `status: game`.
- The last active room code is stored locally and offered as a Resume action on Home.
  Rejoining from Resume or the normal Join screen restores the canonical state when
  the same local device is already present in the roster.

## Identity and disconnects

There is no Firebase Authentication. A locally generated persistent `deviceID`
supports duplicate prevention, leader lookup, and same-installation host recovery,
but it is resettable and forgeable. Never use it as authorization.

The host registers `onDisconnect` to write `disconnectedAt`. A room is treated as
expired when that timestamp is more than ten minutes old. The same host installation
may rejoin, clear the marker, and register a new disconnect handler. Rooms are not
automatically deleted.

## Synchronization rules

`useMultiplayerGame.js` observes gameplay, `.info/connected`, and server-time offset.
Revision numbers and unique action IDs make replayed updates idempotent. Roll,
movement completion, roadblock choice, challenge stage/completion, score awards,
finish assignment, and rematch use transactions. The host rematch transaction updates
the room route and clean gameplay session atomically (preserving `introDone: true`
when already completed), so every client observes the same itinerary and reset state
without recreating the room.

Typed challenge rounds snapshot `resolvedPenaltySips` from the room difficulty when
they are created. Result transactions record a stable `drinkAwardId` and accept only
the expected pre-result stage, so retrying a result cannot apply its drinks twice.
Drink adjustments update the stable per-player ledger transactionally; team-wide
adjustments apply the delta once to every current roster player.
Christmas bets settle in the challenge result transaction and use the same personal
ledger. Turn completion also settles a result saved by an older client if needed.

Blinde Synchroon-Slok snapshots eligible opposing team IDs in `sipJuryTeamIds`
and stores each team’s current vote and confirmation in `sipVotes` and
`sipConfirmedVotes`. Opposing team leaders may place party bets while the round
is in `stage: 'ready'`; starting the 15-second countdown (`startActivity`) closes
betting immediately and switches opposing devices to the countdown and jury vote.
The transaction derives the voter from the submitting team leader and enforces
the shared countdown deadline. Changing a vote clears that team’s confirmation
and any split acceptances. The transaction commits the score, round drinks, and
settled party bets after matching confirmed votes or after both jurors accept the
split in `sipSplitAccepted`. After a 20-second grace period past the countdown
deadline, the host may submit `hostOverrideSynchronizedSip` for an unconfirmed
jury team.

Roster entries may include a badge and a persistent local `profileId`. The latter is
used only to associate that device's saved profile with career statistics; names are
never used to merge career records.

The host snapshots challenge timer pace, fast-dice animation mode, and auto-advance
into `roomRules` at room creation. Timer durations and roll deadlines derive from
that snapshot on every client. Typed challenge results store `resultAt` only after
score and drink changes are committed; auto-advance counts down from that timestamp,
and its cancellation flag is written transactionally into the challenge round.

Only the active leader's UI may roll or complete a challenge; only the host may
start a rematch. Any connected client may attempt idempotent movement finalization after the
stored deadline so one disconnected device cannot stall the room. Random roll values
are still generated by the active client, not trusted backend logic.

## Security requirements and known gaps

- Realtime Database rules are not versioned in this repository; never claim deployed
  rules were verified without inspecting them.
- Firestore rules are in `firestore.rules`. GeoGuessr content denies client writes;
  country/challenge authoring currently permits public writes.
- Before public deployment, add Authentication and rules that protect room reads,
  host actions, roster changes, model choices, and gameplay actions.
- Do not commit credentials, service accounts, private keys, or signing material.

## Shared Greece finale

Christmas rooms keep `phase: done` after route completion while the screen gates
its podium on `minotaurFinale.revealed`. The host starts and reveals the finale.
Team leaders submit adjacent moves with a per-team revision. A gameplay transaction
checks the preview/deadline and settles points and personal drink entries once.
Any connected client may expire the round. Server-adjusted time and canonical team
steps survive reconnects. A rematch creates fresh gameplay without finale state.
