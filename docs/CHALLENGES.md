# Challenge system

## Selection and ordinary challenges

Each country stop owns a challenge pool. Penalty-bearing challenge records contain
an authoritative numeric `penaltySips` base value alongside country, title, prompt,
display copy, accent, and optional type/timing/scoring fields. Sip amounts are never
derived from display copy. The shared resolver applies the room difficulty multiplier
(`easy` ×1, `medium` ×2, `hard`/Lethal ×3) and caps one event at nine sips. In
multiplayer, movement completion deterministically selects from the snapshotted stop
using the action ID and stores both `challengeStop` and `challengeId` so every client
shows the same content.

Bundled countries expose six ordinary cards spanning performance, coordination,
trivia, storytelling, and country-specific social play, plus the typed word,
GeoGuessr, Size It Up, and Match Your Teammate challenges. Every record has a stable
ID, minimum player count, expected duration, numeric base penalty, and result drink
rules. Named cards declare a
rotating `describer`, `performer`, `judge`, or `captain`; the selected player and
per-team role cursor are snapshotted with gameplay so reconnects cannot retarget the
card. Selection excludes session `usedChallengeKeys` and cards that need more players
than the active team has.

Ordinary Christmas country cards award 10 points on success and zero on failure.
Only the active leader may complete ordinary cards. Completion transactionally closes the card,
selects the next unfinished team, clears the roll, and enters `waiting` (or `done`).

The React Native `ChallengePopup` is a two-part travel ticket. It animates from the
landed 3D marker, flips from branded back to front, and tears away before calling
`onComplete`. Keep the action disabled until the opening animation finishes and do
not let a parent render restart animations. During the overlay, the 3D canvas is
paused to reduce mobile contention.

## Drink Butler

- `drinkButler.js` holds the rules; `landingChallenge.js` applies them at a landing.
- The first ordinary text card (no `type`) that a team lands on from the halfway
  stop of the route on becomes the Drink Butler card.
  Typed challenges, detours, Roadside Duels, required beta landings, the last stop,
  and landings with fewer than two unfinished teams never do. The card comes up once
  per game (`butlerPlayed`). The replaced card is not marked as used.
- A party route has no ordinary text cards. There each game draws a turn from 4 to 21
  out of its `sessionId` (`isPartyButlerTurn`). From that turn on, the first team that
  lands on Guess the Country Word, Match Your Teammate or Size It Up gets the Drink
  Butler card instead; that team does not play the replaced minigame.
- The butler is a random player of another team; people on a device win over bots.
- The card has no outcome buttons. Next Turn ends the turn and the task stays open in
  `butlerTasks[teamId]`. Party bets are closed for this card.
- When that team is active again, rolling is blocked and every screen shows the
  question. Only the butler answers; the host can answer after 20 seconds. A local
  game asks to hand the device to the butler.
- Yes awards `BUTLER_POINTS` (the Christmas challenge points at a Christmas party).
  No makes the whole watching team drink the card penalty. `butlerResult` holds the
  last verdict for the banner.
- `ButlerOverlay.js` shows the reminder chip, the question (paused until TurnSign
  and active gifts finish), and the banner.

## Guess the Country Word

Every bundled country includes this typed challenge with twelve country-themed entries
(word list version 3): six easier, familiar words followed by six original entries.
The challenge has a 30-second duration and 10 success points. One-player teams
skip fixed Christmas assignments for this challenge.
The action ID deterministically selects both explainer and secret word.

The active leader device runs `intro → playing → result`: pass the phone, press
`START`, show a 15-second dismissible explanation overlay on both the active phone
and the host screen (with a `SKIP` button to reveal early), then reveal the secret
word on the active phone and run the full 30-second guessing timer. Other clients
and the host screen show the instructions and countdown without ever receiving a
secret-display UI.
The synchronized round snapshots `resolvedPenaltySips`. The result is `guessed`,
`failed`, or `timeout`. A correct guess awards 10 points and assigns the resolved
sips to everyone on the active team except the describer. Failure or timeout
assigns them to the describer. Next Turn unlocks when the result is recorded.

The round also snapshots `drinkRules`. In a Christmas room a guessed word makes every
player of the other teams drink, and a failure or timeout the whole active team. Rounds
without `drinkRules` keep the older rule. The result card names who drinks.

## GeoGuessr Place Duel

Every bundled country includes `geo-guessr-duel` (`type: geoGuessr`). It can be
selected from the normal pool and is guaranteed as a Roadside Duel when the active
vehicle lands on or passes a parked team.

The version-5 bundled pool has 67 European photo locations across all 51 catalogue
countries. Each record includes stable legacy-compatible ID, country/city/name, clue,
category, `subjectType`, longitude/latitude, board position, curated Wikimedia photo
URL/source, author, and license. The duel map and target positions share one Web
Mercator projection; SVG and board positions are derived from geographic coordinates
when content is normalized so cached or remote values cannot drift from the reveal map.
Multiplayer tracks `usedMonumentIds`; selection excludes both prior
locations and the landed country. Place/landmark subject types alternate when
possible. Firestore and fallback storage are described in
[MULTIPLAYER.md](MULTIPLAYER.md).

Stages:

1. `photo` (18 seconds): teams inspect the real photo, clue, and attribution. A failed
   download is shown as unavailable; never substitute an illustration as the clue.
   In party rooms, a spectator TV keeps displaying the photo, clue, credit, and live
   team lock indicators without map-open controls until the reveal.
2. `pinning` (20 seconds at normal pace): each multiplayer participant can open
   the Europe map during the photo stage and gets the full pin window from that
   moment. The map opens automatically at the photo deadline for anyone still
   viewing the photo. Players lock one guess each. The closest pin per team counts
   toward the result. Teams with no submission receive a fallback guess. Local
   games pass the device between teams.
3. `result`: reveal the target, connect guesses, display distances, award the closest
   team 15 points, and assign each losing team 1–5 sips based on its own distance in km
   from the target (`< 100` → 1, `< 200` → 2, `< 500` → 3, `< 1000` → 4, `>= 1000` → 5,
   fixed across difficulties and snapshotted on each evaluated guess as `penaltySips`).

`challengeRound` stores the selected player/word or duel stage, server-adjusted start
time, results, awarded points, the resolved penalty, and the drink award ID. New
multiplayer GeoGuessr rounds snapshot participants by player ID and store each
map start and locked guess. The result appears when all participants have locked
a guess or their remaining pin windows have expired. Stage,
score, and drink transitions are transactional and idempotent. Local development
games follow the same sequence without Firebase.

## Size It Up

Every bundled country includes `size-it-up` (`type: sizeItUp`) as a normal
single-team landing challenge. It can be played on rejoining the main route in
Moldova after the Christmas detour.
The active team sees one deterministic cross-category comparison from a versioned
32-round travel pool pairing different item types across animals, vehicles, objects,
and landmarks. Previously used comparisons are excluded until the pool is exhausted.

Each silhouette shows a dimension bracket (`↕ HEIGHT` or `↔ LENGTH`) indicating the
measured axis. The reference is shown at its known measurement while the target
begins at 1× scale with a live measurement and multiplier readout. The active leader
has 30 seconds to resize the target from 0.1× to 5× and lock the estimate. During
the round the host display shows both silhouettes at the current estimate. The
target's actual measurement is displayed in the reveal. Time
expiry submits the latest synchronized estimate. The reveal compares the guessed and
real scales side by side and reports the guessed measurement, true measurement, and
percentage error. An estimate with absolute error at or below 15% passes. A failure
assigns the difficulty-scaled one-sip base penalty to every active-team player;
success assigns no drinks, awarding 10 points in Christmas rooms and zero points
in regular rooms.

`challengeRound` snapshots the selected pair, true ratio, latest estimate, threshold,
timer, resolved penalty, and result. The active leader may update or submit the
estimate. After the deadline, another connected client may finalize the last
synchronized estimate so a disconnected leader cannot stall the room. Result and
drink transitions remain transactional and idempotent.

## Match Your Teammate

Every bundled country includes `personal-match` (`type: personalMatch`) as a normal
landing challenge for teams with at least two players. It selects respondents in a
per-team rotation and chooses without repetition from a versioned 48-question shared
pool. The 12 adult, more sexually suggestive prompts are eligible only in Lethal
rooms; all questions keep four fixed answer options.

The active leader device runs `handoff → answering → returnPhone → guessing → result`.
The respondent chooses and locks a secret answer, then returns the hidden screen to
the team. Start Guess Timer begins the synchronized 25-second guess timer. A match
awards 10 points and assigns the difficulty-scaled three-sip base penalty to the
respondent. A miss or timeout awards no points and assigns that penalty to every
active-team player except the respondent.

`challengeRound` snapshots the question, options, respondent, secret answer, team
guess, timer, resolved penalty, result, and award IDs. `usedPersonalQuestionIds`
prevents repeats during one session. Result, score, and drink changes are committed
atomically and idempotently; any connected client may finalize an expired guess.
The challenge is excluded from Roadside Duels, roadblocks, and detour stops.
A fixed Christmas assignment is skipped when the team has fewer than two players.
In Christmas rooms, all four options change positions between the secret answer
and the team guess. The round snapshots the guess order so it survives reconnects.
The default Christmas plan schedules two Team Match stops per team.

## Quiz

An authored Christmas quiz has one question and four distinct choices with one
correct answer. The active team leader locks one answer. A wrong answer adds
zero challenge points and 3 sips to each teammate. For a correct answer the
leader chooses one other team. The result then awards 10 challenge points and
adds 3 sips to every player on that team. These amounts are fixed across
difficulties. There is no quiz timer.

The room snapshots the question and choices. The synchronized round moves from
`answering` to `result` on a wrong answer or through `assigning` on a correct
answer. A single result transaction applies score and drink changes. Party bets
close once the leader answers and settle when the result is committed.
The quiz card closes as soon as the result is committed. The animated road sign
shows the correct answer and the arrows show who drinks, how many sips, and the
settled bets.

## Christmas party activities

The active leader hands the phone to the named performer for charades. Once the
performer taps ready, the secret word appears on that phone and a synchronized
30-second countdown begins on the phone and TV. Tapping "Woord geraden" before
the timer expires awards 1 point per 2 remaining seconds (`Math.ceil(remaining / 2)`,
max 15). When the timer runs out, the round fails automatically and awards zero.
A team that passes the scheduled stop does not play its charades card: nothing is
carried over to the finish.

For Blinde Synchroon-Slok the whole active team plays simultaneously. Before the
active leader starts the shared 15-second countdown (`stage: 'ready'`), opposing
team leaders see `BetPanel` and can place party bets. Starting the timer closes
betting and switches opposing leaders to the countdown and watching view. The TV
and opposing phones display the countdown while every active teammate counts
silently with eyes closed, takes one sip, and sets down their glass. After the
countdown each opposing team leader votes yes if at least 3 of 4 active teammates
(`total - 1` for teams of 3+, all for teams of 2) set their glasses down within
one second of each other. The active team sees each vote and any changes. The
jury can discuss and change its votes while the outcome is open. Changing a vote
clears its confirmation and any agreement to accept a split. The round resolves
when both leaders confirm matching votes or both explicitly accept the split
verdict. If a jury team stays silent for 20 seconds after the countdown, the host
may step in for that team (`hostOverrideSynchronizedSip`). Two confirmed yes votes
award 10 points (`ResultSign` notes the 1 sip was already taken). An accepted split
or two no votes award zero points and add one extra sip per active player, on top
of the sip taken during the round (`ResultSign` shows the 1 extra sip). Any party
bets placed before the countdown settle atomically on resolution and appear on
`ResultSign`. The host screen is a read-only display.

Hive Mind names a player from another team on the phone and TV to supply a
category while the active team tries to say a matching word (at least two
matching answers) simultaneously. On a miss, every active teammate drinks one
sip first and a new opposing player is named for the next category; the team
cannot quit early and continues until it matches. Matching within 3 attempts
awards 10 points (`completed`); taking more than 3 attempts awards zero points
(`failed`). Party bets close after the first miss. In Christmas rooms, each team
plays Hive Mind once—on its planned Hive Mind stop or by upgrading an earlier
ordinary text challenge—and is never forced to play it at the finish if it
never landed on one. A planned Hive Mind stop that comes after the upgrade
uses the same fallback as an ordinary text card.

A planned Christmas text card is shown only after the active team has received
each other playable type in its own plan. After the Hive Mind check, an early
text card becomes a minigame, preferably one the team has yet to receive, while
excluding planned and already-used words, Personal Match questions, Size It Up
pairs, and GeoGuessr monuments.

Slokken op temperatuur loads the current temperature for the planned city from
Open-Meteo, rounds it to a whole degree, and freezes it for the round. The
nonnegative rounded value is the number of sips the team shares out among
themselves; the app records no per-player sips for it. A failed request can be
retried or skipped. The round ends on the temperature and awards no points.

## Content and UI extension points

- Put reusable selection and fallback logic in `constants/challenges.js`,
  `constants/personalMatch.js`, and `constants/monumentPool.js`, not in presentation
  components.
- Add authored content through the established stop/challenge data shape. Preserve
  IDs used by existing rooms.
- `getChallengeForStop` uses stop `code`, `city`, and optional `landmark`, with
  `STOP_VISUALS` fallback for legacy IDs. Country flag palettes come from
  `COUNTRY_FLAGS`.
- Add city silhouettes in `components/CityLandmark.js` and their mapping in
  `STOP_VISUALS`; absence of a landmark must remain valid.
- See [DEV_PORTAL.md](DEV_PORTAL.md) for web authoring and
  [TESTING.md](TESTING.md) for synchronized challenge checks.
