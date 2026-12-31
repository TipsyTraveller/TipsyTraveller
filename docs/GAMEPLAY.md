# Gameplay rules and state machine

## Session and teams

1. A host chooses difficulty, duration, and player range, creates a four-digit room,
   and joins Team 1 as leader.
2. Joining devices are assigned to the least populated valid team. The first member
   of an empty team becomes its leader.
3. Leaders name their teams and select vehicles. Once all required teams are ready,
   the host creates the gameplay record and starts the game.
4. Teams roll 1–3, move that many route legs (capped at Greece), and perform a
   challenge after a non-final landing.
5. Finished teams are skipped. The game ends after every team finishes.

In beta rooms, plans marked `mustPlay` guarantee the challenge for every team.
A team plays it in its original country when landing there. Skipping that country
carries the card to the team's next landing without shortening its roll. Multiple
due cards play in route order at that landing, including Greece, before the turn
or game ends. These cards take priority over Roadside Duels and roadblocks.

| Player setting | Teams | Capacity | Minimum to start |
|---|---:|---:|---:|
| `1-4` | 2 | 4 | 2 |
| `5-8` | 2 | 8 | 2 |
| `9-12` | 3 | 12 | 3 |

Difficulty scales authored drink penalties by ×1, ×2, or ×3 with a nine-sip cap.
Duration targets roughly 20, 30, or 40 minutes for Short, Medium, and Long by choosing a fresh
6-, 9-, or 12-stop route snapshot from a curated family beginning in Iceland,
Ireland, Portugal, Norway, or Finland and ending in Greece. Selection preserves
geographic order, unique countries, at least 0.75 board units between stops, turns
no sharper than 110 degrees, and non-crossing legs. The route families and the
51-country fallback catalogue are in `constants/countryStops.js`; a session snapshot
does not change when authored content later changes. Regular rematches generate a
new route for the same duration. Christmas rematches start on the fixed 25-stop
Iceland-to-Greece itinerary and keep the room's challenge plan. New Christmas
rooms snapshot the fixed challenge and round content for each team at each
playable stop. A team plays its own assignment when it lands. Stops passed
during a roll are skipped as usual, charades included: the plan holds one
Christmas charades challenge per team, and a team that passes that country
does not play it at the finish. Greece opens the shared Minotaur finale after all teams arrive.
The bundled catalogue provides at least
six valid route variants for every duration, and route generation avoids the five
most recently selected variants for that duration while alternatives remain.

## Scoring and movement

- Each route leg reached is worth 10 points.
- Finishing bonuses are 30, 15, and 5 for first, second, and third.
- Challenge points are added separately. Guess the Country Word, Match Your
  Teammate and Quiz award 10 for success. In Christmas rooms, ordinary country
  cards, Size It Up, and Blinde Synchroon-Slok award 10 for success, Hive Mind
  awards 10 when matched within 3 attempts (0 afterwards), while charades awards
  1 point per 2 remaining seconds on the 30-second timer (`Math.ceil(remaining / 2)`,
  max 15). GeoGuessr awards 15 to the winning team.
- Christmas games open with a Monopoly-style `starterRoll` phase (1–6 die per team,
  re-rolling ties among the highest rollers) to randomly pick the starting team.
  Christmas standings use total points, with finish order breaking ties once teams
  have finished. The finish bonus is included in the total. After final gifts and
  the Minotaur finale complete, `PodiumSign` displays both the Team Podium (with
  arrival positions) and an individual Top Drinkers podium.
- Rolls never overshoot the finish. Landing in Greece marks the team done and
  skips its former individual finish assignment. In Christmas rooms, after every
  team finishes, the host opens the shared Minotaur finale. A three-second countdown
  precedes an eight-second route preview across one of four dense 7×7 labyrinths and thirty
  seconds of simultaneous play where the golden path, distant walls, and uncollected
  checkpoints hide outside radius-1 torchlight. Team leaders choose adjacent cells.
  Each ordered symbol locks a checkpoint (+5 points); mistakes push the team back to its
  latest checkpoint (or start). Escaping awards five more points.
  The first two mistakes each add one sip to a team member's personal ledger,
  rotating through members. Each team's total penalty is capped at two sips.
  After all teams finish or time expires, the host reveals the podium.
  Local shared-device play uses team selectors within the same timer.
- Multiple teams may share a stop. Passing a parked vehicle triggers a visual
  kickflip without changing state; landing on or passing a team guarantees a
  GeoGuessr Roadside Duel in regular rooms. Christmas uses each team's fixed landing card.
- Challenge and bet sips go to the recipient's personal ledger. A team's sip total
  is the sum of those entries and is separate from its points.

## Canonical phases

| Phase | Meaning | Allowed player action |
|---|---|---|
| `starterRoll` | Christmas opening 1–6 die roll (ties re-roll) | Contender leaders roll 1–6 (host override after 15s) |
| `waiting` | Active team may roll | Active leader rolls |
| `rolling` | Physical die result animation | No additional roll |
| `roadblock` | Leader chooses hard challenge or detour | Active leader chooses |
| `moving` | Vehicle travels to a canonical target | No roll |
| `challenge` | Landing or detour challenge is open | Active leader completes it |
| `done` | All teams finished | Host may start a rematch; everyone may leave |

`GameScreen` renders the local state machine. In real rooms, the versioned Firebase
record is authoritative; development mock rooms use the local path. The controller
tracks the phase, active team, latest roll, current challenge, movement target and
progress, team progress, piece refs, and animation timing. `getNextActiveTeamId`
wraps through teams and skips those with `isDone`.

Host room rules are immutable for a session. Speed timer mode scales timed word,
GeoGuessr, Match Your Teammate, and roadblock phases without changing scoring.
Fast-dice mode shortens the shared result/reveal lead-in used to calculate each
movement deadline. When
auto-advance is enabled, a four-second countdown starts only from a synchronized
typed-challenge result timestamp, after score and drink changes are recorded; the
active leader can cancel it for every client.

Rematch is host-only in multiplayer and transactionally replaces the route snapshot
and gameplay record together. It keeps the room, roster, team vehicles, difficulty,
duration, and room rules, while assigning a new session ID and clearing scores,
drinks, progress, finish order, challenges, roadblocks, and used content.

Match Your Teammate is eligible only for teams with at least two players. Its selected
respondent rotates independently per team. The respondent drinks on a correct team
prediction; on a miss or 25-second timeout every other teammate drinks. The authored
three-sip base penalty follows the normal difficulty multiplier and nine-sip cap.

## Onboarding and turn feedback

The first GameScreen visit shows a skippable four-page guide covering one leader
phone per team, named-player phone handoff, turn flow, scoring, roadblocks, and
reconnection. The lobby Rules action and Settings game guide keep the same essential
instructions available later.

During `waiting`, every device shows the active team explicitly. The controlling
device is prompted to roll while other teams see who they are waiting for; offline
devices show that synchronized game state will be restored. Targeted challenge cards
name the player who must receive the phone. Dice, movement, challenges, roadblocks,
results, and victory use local sound/haptic feedback according to presentation
settings. A completed game opens with a short, skippable winner celebration before
the full standings remain available.

## Roadblocks

A roadblock can occur only when the active team is at least two stops ahead of the
closest unfinished opponent, has reached leg 2, and is not moving to the finish.
Eligible rolls use a deterministic 38% check based on the synchronized action ID;
the same team has a three-turn cooldown.

Christmas allows one barrier per game, between Ukraine and Moldova, before any
team finishes. The team can complete the roadblock challenge or take a detour
that rejoins in Moldova (approaching via Ukraine when triggered from an earlier
stop). The detour has one to four checkpoints depending on the gap to the closest
unfinished opponent, using drinking/bar cards from the European pool with
whole-team failure penalties and `ResultSign`. A team that lands on a checkpoint
plays its challenge and records the result before passing the turn. Checkpoint
challenges award zero points regardless of the result. In Moldova, the team
plays its regular landing challenge and can earn points.

In regular rooms the synchronized `roadblock` event stores one hard challenge and a
validated two-country detour outside the room itinerary. Ordered candidate pairs must progress
toward the destination, stay on one side of the blocked movement, avoid route
crossings and severe turns, and remain a bounded extension of the direct trip. If no
pair passes validation, the roll proceeds normally without a roadblock. Resolving
the roadblock consumes the triggering turn. Completing the timed hard challenge
removes the barrier, passes play to the next team, and lets the affected team resume
the original route on its next turn. Choosing the detour, or timing out, stores a
per-team detour and immediately passes play to the next team.

On each later turn, a detouring team rolls normally and advances that many detour
legs. In regular rooms the detour runs through two temporary countries to the
rejoin destination. Landing on a temporary country opens its standard challenge.
Completing it ends that turn.
A sufficiently high roll may skip a temporary country or complete the entire detour
in one turn. Temporary stops do not change the immutable route or award route
points. Canonical progress is committed only when the team reaches the stop
immediately beyond the barricade. In regular rooms that arrival ends the turn.
The per-team detour remains canonical while other teams take their turns.

## Ownership rules

- Keep rules, state transitions, score calculation, and turn selection in
  `GameScreen`, `gameplayState.js`, and `useMultiplayerGame.js`.
- Keep movement, camera, and presentation components event-driven and free of
  independent rule decisions.
- Preserve gameplay schema/action revisions and idempotent transactions when adding
  states or transitions. See [MULTIPLAYER.md](MULTIPLAYER.md).
