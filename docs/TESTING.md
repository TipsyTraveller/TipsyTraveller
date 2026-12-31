# Development, verification, and limitations

Beta content and lobby tests use Node's built-in test runner. There is no lint or
type-check command. Choose checks proportionate to the change and report only what
actually ran.

## Commands

```bash
npm install
npm start              # Expo Go over LAN; primary device workflow
npm run start:tunnel   # fallback when LAN access fails
npm run web            # web compatibility testing, normally localhost:8081
npm run ios:native     # checked-in native iOS development client
npm run android
npm run build:map      # regenerate map GLB after SVG/generator changes
npm run test:beta-content # pure beta preset, validation and snapshot tests
npm run test:beta-lobby   # editor/storage, nine-player roster and transaction retries
```

Node requirements are 22.13+ on Node 22, 24.3+ on Node 24, or Node 26. Native work
also needs the matching Xcode/CocoaPods or Android SDK toolchain.

The beta tests cover the content contract, editor/storage and lobby reducers in
[BETA_SCENARIO.md](BETA_SCENARIO.md). Serialized preview/room/reconnect/rematch copies
exercise data independence, not the live consumers. They do not verify multiplayer
Firebase SDK transactions, deployed rules, portal UI, Android bundling, photo
availability or physical devices. The lobby suite simulates optimistic conflicts
using the same reducer and transaction wrapper as the live service.
Node may emit `MODULE_TYPELESS_PACKAGE_JSON` while loading the Expo ES modules;
the test command does not change the application's module configuration.

## Minimum verification by change

- Documentation: validate links, review the diff, run `git diff --check`.
- JavaScript: focused static review plus a relevant smoke flow when practical.
- Navigation/room setup: create, join, edit settings, start, and back-navigation flow.
- Multiplayer/game rules: use at least two independent installations and verify all
  clients converge on the same canonical phase, action, progress, challenge, score,
  finish order, and rematch state.
- 3D/native/GPU: test the affected physical iOS/Android platform. Web and simulator
  results do not establish physical-device performance or Expo GL correctness.

## Focused board smoke flow

1. Use the Dev Portal instant game or temporarily enable the dev game shortcut.
2. Confirm map, pins, selected route, vehicles, route line, tracker, and die render.
3. Throw the die and verify a 1–3 result, result exit, path reveal, vehicle movement,
   camera transitions, marker occupancy, and challenge opening.
4. Complete the challenge and verify the next unfinished team becomes active.
5. Use tracker Roll and verify it shares gameplay behavior without 3D die animation.
6. Start several instant games and confirm each 6/9/12-stop route starts in an
   allowed edge country, ends in Greece, has readable spacing, and never crosses.
7. Force roadblocks after rolls of 1–3 on multiple route families. Confirm either
   roadblock resolution ends the triggering turn. For a detour, let the other teams
   act, then roll 1–3 on the affected team's later turns and confirm the roll advances
   that many detour legs. Verify skipped temporary stops do not open challenges,
   landed temporary stops do, and completing one passes play to the next team.
   Confirm the final destination is the next route stop beyond the barricade and
   arrival opens no ordinary landing challenge. Ineligible detours must roll normally.
8. Complete the hard roadblock challenge, confirm play passes to the next team, and
   verify the affected team resumes the original route on its following turn.
9. Restore any temporary development flag.

## Onboarding and feedback smoke flow

1. Clear the gameplay-onboarding AsyncStorage key, open GameScreen, page through the
   guide, and verify Skip and Let’s Play both dismiss it and persist completion.
2. With two team devices, verify the active leader sees “you’re up” while the other
   device names the team it is waiting for; disconnect once and verify the recovery
   message replaces the turn prompt.
3. Open a named-player challenge and confirm only the controlling device asks for the
   phone to be passed to the synchronized target player.
4. Toggle sound effects and haptics separately, then exercise a roll, movement,
   challenge, roadblock, and finish. Confirm each cue follows its local setting.
5. Finish the game and verify the winner celebration dismisses automatically after
   four seconds, can be skipped immediately, and leaves the full standings visible.

## Focused multiplayer flow

For Beta Test setup, open the portal tab, edit and save a concept, reload the app,
and check the route/team content is preserved. Preview the secret content as host
before play. Create a lobby with seven names, then join from two other phones:
verify 3/3/3 people, three leaders, rejection of a fourth phone, and disabled Start
until all nine are present. Check duplicate joins, guest removal/re-addition and
concurrent start/roster attempts. Ordinary settings and dev bot tools must not
change this room. Confirm the saved scenario reaches vehicle selection. These
live/device checks remain separate from the local transaction harness.

1. Create on device A, join on B, verify team/leader assignment and realtime roster.
2. Start character selection, choose each required model, and verify synchronized game
   entry with Team 1 active and the immutable edge-country-to-Greece itinerary.
3. Verify only the active leader can roll/complete, results are 1–3, route points and
   challenges match, finished teams are skipped, and re-entry restores current state.
4. Exercise word challenge secrecy/timer/result, GeoGuessr pin/result/score, and
   Size It Up resize/timeout/reveal. For Size It Up, verify 14.99% and 15% errors pass,
   an error just above 15% fails, failure assigns the scaled sip penalty to every
   active-team player exactly once, and no result changes challenge points.
   For GeoGuessr, use two teammates and a player on another team. Open the map
   at different times, verify each gets the full pin timer, and leave one player
   on the photo until the map opens automatically. Reopen one device mid-timer
   and check that its deadline persists. Verify each player can lock one pin and
   the result waits for the remaining players, uses the closest pin per team,
   and awards points once. Check tap, drag, pinch, and zoom buttons on a phone.
5. During Size It Up, confirm only the active leader can adjust or lock the estimate,
   the host shows both silhouettes and the estimate while the leader drags the
   slider, and the actual target measurement first appears in the reveal. Verify
   every client converges on the same result and drinks. Disconnect the leader
   before expiry and verify another connected client finalizes the last
   synchronized estimate after the recovery grace period.
6. Exercise both roadblock choices, reconnect during the choice and between detour
   turns, and verify turn ownership, intermediate challenges, per-team detour
   progress, and final canonical progress on both clients.
7. Finish the tour and verify every client shows the same winner, finish positions,
   scores, and per-player drinks under the correct team.
8. Start a rematch as host and verify the room, roster, teams, vehicles, difficulty,
   and room rules remain while the route, session ID, scores, drinks, progress,
   challenges, roadblocks, and used content reset on every client. Verify a non-host
   cannot start it and every player can leave to Home.

For a quicker sync check, use **Dev Portal → Screens → Live Lobby**, join from a
second client by PIN before starting, and use **Multiplayer → Auto-Pick Vehicles**
if bots are waiting on vehicle selection. Finish the host's turn on the board,
then pick a rival roll in the Multiplayer tab. Compare the roll and movement on
both clients. Reopen the tab to resolve a roadblock or skip the challenge; check
that both clients agree on the next team and revision. In a three-team test room,
repeat for Team 3. Verify the controls are unavailable on non-host clients and in
regular rooms. For a single-client smoke test, use **Multiplayer → Quick Host**.

## Christmas challenge plan

In Dev Portal → Kerstplanner, assign Guess the Country Word to two teams at the
same stop using different words, and write a text challenge for Team 3. Reload the
planner and verify the three assignments. Use **Test op kerstbord** to check local
landings. For a live test, open **Kersteditie** in the same browser and at the same
web address, and check that it opens a fresh lobby directly. Land two teams on
that stop and verify that the players receive their own content. Resume the room
after changing the local plan and verify that it still uses the original assignments.
Assign a quiz and test both outcomes. A wrong answer adds 3 sips to each active
teammate and zero quiz points. A correct answer prompts the active leader to
choose a different team, then adds 10 points and 3 sips to each recipient.
On the phone and TV, check that the quiz goes straight to the animated road sign
after a wrong answer or after choosing a recipient. Check that the arrows show
the recipient and sip count, plus the bets placed. Verify that repeating a
submission has no effect.
For Blinde Synchroon-Slok, confirm opposing leader phones show the betting panel
before the timer starts, then start the 15-second clock from the active phone and
check that betting closes, opposing phones switch to the countdown, and the TV
displays the round without controls. After the countdown, vote from each opposing
leader phone (using the 3-of-4-within-1-second rule) and watch both votes appear
on the active phone. Confirm a split and check that either team can still switch.
Verify that both jurors must accept the split to close it, two confirmed yes votes
award points, and any bets placed before the countdown settle on `ResultSign`.
For the other activities, check charades word visibility and the synchronized
30-second countdown, Hive Mind retries, and the weather round ending on a
whole-degree temperature with that many sips to share.
On the Christmas board, roll across the Ukraine–Moldova border. Verify the barrier
appears once per game and either choice ends the triggering turn. On the detour,
verify checkpoint challenges award zero points. In Moldova, verify the team's
regular landing challenge opens and a successful result can earn points.
At the finish, check that the standings order teams by points and display their
arrival positions separately.

## Reconnection and performance

For reconnection, let Firebase write `disconnectedAt`, rejoin from the same
installation, verify host recovery and marker clearing, then separately verify a
timestamp older than ten minutes is rejected.

On representative devices inspect first load, blank scene frequency, pointer input,
frame rate during simultaneous effects, GLTF textures, cache/memory growth, safe-area
landscape layout, and camera motion.

## Known limitations

- Client-generated rolls are peer-authoritative; trusted rolls require backend logic.
- Animation deadlines use server offset but frames remain local; slow/backgrounded
  clients may snap to canonical state.
- Difficulty is unused; duration changes only route length/snapshot.
- Ordinary penalties are honor-based and not scored.
- There is no Firebase Authentication; device IDs and host UI checks are not security.
- Room code reservation is not atomic; Realtime Database rules are not in the repo;
  Dev Portal country/challenge writes are unauthenticated.
- Expo GL is unreliable in the iOS Simulator. Android release currently uses debug
  signing. There is no CI or environment-based Firebase project selection.
- Native folders are intentionally checked in; Expo config/native changes must agree.
- No TypeScript, error boundary or lint command exists. Automated tests currently
  cover beta content, editor/storage and pure lobby transaction behavior.
- Several legacy/unused components and imports remain; do not clean them up as part of
  unrelated work.

## High-value future tests

Prioritize pure tests for team count, initial progress, next unfinished team, roll
clamping, capacity/balancing, challenge lookup, model fallback, and route-distance
monotonicity; then cover navigation and Firebase adapters.

## Minotaur finale

Run `node --no-warnings --import ./scripts/test-support/register.mjs --test tests/minotaur-finale.test.mjs tests/party-activities.test.mjs tests/christmas-event.test.mjs`.
On two independent clients, arrive in Greece, verify individual cards are skipped,
start as host, compare countdowns, reconnect during play, make wrong turns and
finish one team early. Let the other time out. Verify points and at most two total
personal sips per team, host podium reveal, and a fresh finale after rematch.
Check the board on portrait and landscape phones and the spectator TV.
