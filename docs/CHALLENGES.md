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
  Typed challenges, detours, Roadside Duels, required beta landings and the last stop
  never do. The card comes up once per game (`butlerPlayed`). The replaced card is not marked as used.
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
- `ButlerOverlay.js` shows the reminder chip, the question and the banner.

## Guess the Country Word

Every bundled country includes this typed challenge with twelve country-themed entries
(word list version 3): six easier, familiar words followed by six original entries.
The challenge has a 30-second duration and 10 success points. One-player teams
skip fixed Christmas assignments for this challenge.
The action ID deterministically selects both explainer and secret word.

The active leader device runs `intro → playing → result`: pass the phone, press
`START`, show a seven-second explanation overlay while the timer runs, then reveal
the secret for the remaining time. Other clients never receive a secret-display UI.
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
2. `pinning` (20 seconds at normal pace): each multiplayer participant can open
   the Europe map during the photo stage and gets the full pin window from that
   moment. The map opens automatically at the photo deadline for anyone still
   viewing the photo. Players lock one guess each. The closest pin per team counts
   toward the result. Teams with no submission receive a fallback guess. Local
   games pass the device between teams.
3. `result`: reveal the target, connect guesses, display distances, award the closest
   team 15 points, and assign the difficulty-scaled two-sip base penalty to losing teams.

`challengeRound` stores the selected player/word or duel stage, server-adjusted start
time, results, awarded points, the resolved penalty, and the drink award ID. New
multiplayer GeoGuessr rounds snapshot participants by player ID and store each
map start and locked guess. The result appears when all participants have locked
a guess or their remaining pin windows have expired. Stage,
score, and drink transitions are transactional and idempotent. Local development
games follow the same sequence without Firebase.

## Size It Up

Every bundled country includes `size-it-up` (`type: sizeItUp`) as a normal
single-team landing challenge. It is never selected for a Roadside Duel or detour.
The active team sees one deterministic cross-category comparison from a versioned
32-round travel pool pairing different item types across animals, vehicles, objects,
and landmarks. Previously used comparisons are excluded until the pool is exhausted.

Each silhouette shows a dimension bracket (`↕ HEIGHT` or `↔ LENGTH`) indicating the
measured axis. The reference is shown at its known measurement while the target
begins at 1× scale with a live measurement and multiplier readout. The active leader
has 30 seconds to resize the target from 0.1× to 5× and lock the estimate. Time
expiry submits the latest synchronized estimate. The reveal compares the guessed and
real scales side by side and reports the guessed measurement, true measurement, and
percentage error. An estimate with absolute error at or below 15% passes. A failure
assigns the difficulty-scaled one-sip base penalty to every active-team player;
success assigns no drinks and the challenge never awards points.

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

## Christmas party activities

The active leader hands the phone to the named performer for charades. The word
appears on that phone after reveal. A separate start action begins a 30-second
countdown on the phone and TV. A successful guess awards 10 points. A miss or
timeout awards zero. A team that passes the scheduled stop does not play its
charades card: nothing is carried over to the finish.

For Blinde Synchroon-Slok the TV shows 15 seconds. The other teams judge whether
everyone sipped and set down their glasses within one second of each other. The
leader records the verdict. The ledger records one sip per player, plus one if
the team missed. Hive Mind names a player from another team on the phone and
TV to supply the category. It rotates to another player on a retry. Each miss
adds one sip per player, and the leader can stop or attempt another answer.
Both award 10 points for success and zero points for failure.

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
