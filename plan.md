# Krikbuzz Live --- Project Plan

**Assessment:** AccioJob India AI --- Full Stack Developer\
**Stack:** MongoDB, Express, React, Node.js, WebSocket (`ws`)\
**Current priority:** Make the simulator meet the timing and sequence rules,
then broadcast over WebSocket (see section 11).

## 1. Project overview

Krikbuzz Live is a real-time cricket match centre with live scores,
ball-by-ball updates, fan predictions, a leaderboard, moderated chat, AI
commentary, and grounded Ask the Match.

The application uses two actual IPL 2026 ball-by-ball JSON datasets as
replay fixtures: - Match 54: Mumbai Indians vs Royal Challengers
Bengaluru. - Match 46: Punjab Kings vs Gujarat Titans.

The datasets contain 502 delivery events in total. Preserve source
delivery-array order and keep the original JSON files unchanged. The
backend replays deliveries progressively, as if they were arriving from
an external cricket data provider.

## 2. Match lifecycle and persistence policy

The demo match is always live and loops forever, with at least one ball
every 3 seconds.

Run one active match at a time: 1. Replay MI vs RCB. 2. Process
deliveries and serve predictions, leaderboard and chat. 3. Complete the
match and settle outstanding predictions. 4. Broadcast final score and
leaderboard. 5. Start PBKS vs GT with a fresh cycle ID. 6. Delete records
older than the previous cycle. 7. Repeat the fixtures.

Timing: the delay between deliveries is 2000 ms, which leaves room for
saving within the 3-second limit. The break between innings or matches
must also keep the gap between two balls under 3 seconds.

Keep User accounts permanently and keep source JSON files unchanged.
MongoDB stores the active cycle and the previous one, so the last
scorecard, leaderboard and chat stay available. Cleanup must happen only
after prediction scoring and final result broadcasts. Cleanup should be
safe to retry.

`seq` never restarts: it keeps increasing across cycles, so a client's
last seen `seq` stays valid after a fixture change.

Identity: - Permanent assessment-facing room/code: `demo`. - One
permanent `Match` document for this room. - `sourceMatchId` identifies
the current source fixture. - Generate a fresh unique `cycleId` for
every replay. - Increment `cycleNumber` on each replay. - Every
match-specific record carries `cycleId`. - Reject stale requests/events
from previous cycle IDs.

A separate `MatchCycle` collection is not currently needed.

## 3. Technology

  -----------------------------------------------------------------------
  Area                    Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                React + Vite            Match Centre

  Styling                 Tailwind CSS            Responsive UI

  Backend                 Node.js + Express       REST API and business
                                                  logic

  Database                MongoDB + Mongoose      Persistent application
                                                  state

  Realtime                WebSocket (ws)          Ball updates,
                                                  leaderboard updates and
                                                  chat

  Authentication          JWT + bcryptjs          Authentication and
                                                  password hashing

  AI                      Gemini or configured    Commentary, moderation
                          provider                and Ask
  -----------------------------------------------------------------------

Avoid extra infrastructure unless justified. Redis is optional and
should be deferred until the single-instance implementation is reliable.

Use the plain WebSocket protocol through `ws`, not Socket.IO. The contract
is a WebSocket at `/ws` carrying JSON messages, which a plain client
cannot read through Socket.IO's own protocol.

## 4. Agreed database model scope

The core database has **six models**: 1. `User` 2. `Match` 3. `Ball`
4. `PredictionRound` 5. `Prediction` 6. `ChatMessage`

Do not create these initially: - `LeaderboardEntry`: calculate rankings by
aggregating `Prediction.pointsAwarded`. Add a cache/model only if measured
performance requires it. - `MatchCycle`: the active replay is represented
by `cycleId` on Match and associated records.

### User

Purpose: fan/admin accounts.

Expected fields: - `name` - `email`: required, unique, lowercase,
trimmed. - `password`: bcrypt hash, excluded from normal query
selection. - `role`: enum `fan`/`admin`, default `fan`.

Security: - Public signup always creates `fan`; never trust
client-supplied role. - Admin creation/promotion is controlled
server-side. - Hash before saving; avoid double hashing. - Login
explicitly selects the password hash when required.

### Match

Purpose: permanent `demo` room, current fixture, score and replay
checkpoint.

Expected fields: - `code` (unique, `demo`) - `sourceMatchId` -
`cycleId` - `cycleNumber` - `teams` - `venue` - `status`: `scheduled`,
`live`, `paused`, `completed` - `currentInnings` - `score`:
innings-specific runs, wickets, legal balls, overs and run rate -
`lastSeq` (never reset) - `replayState`: source innings/over/delivery position -
`startedAt` - `completedAt`. Each innings score also stores `battingTeam`.

Initialize/update the existing `demo` document; do not create
duplicates.

### Ball

Purpose: persist each processed delivery for live display and reconnect
catch-up.

Expected fields: - `matchId` reference to Match - `cycleId` - `seq`
(monotonically increasing sequence) - `innings` - `over` - `ballInOver`
(legal-ball position, not blindly copied from source notation) -
`actualDelivery` (original source notation) - `batter`, `bowler`,
`nonStriker` - `runs`: `batter`, `extras`, `total` - `extras`: byes,
legbyes, wides, noballs, penalty; extend only if source requires it -
`wickets`: player out, dismissal kind, fielders - `isLegalDelivery` -
`sourceEventId` (provider's delivery identity) - `commentary` (filled in
later, asynchronously)

Indexes: - Unique `{ matchId, cycleId, seq }`, also used for retrieval. -
Unique `{ matchId, cycleId, sourceEventId }`.

Cricket data rules: - `actual_delivery` is not a unique event
identifier. A wide/no-ball may share displayed notation with another
event. - Preserve source array order and assign our own increasing
`seq`. - Count legal deliveries only for overs; wides and no-balls are
not legal balls. - Total runs include batter runs and extras. - Wickets
come from wicket events. - Validate calculated innings totals against
source data.

### PredictionRound

Purpose: one prediction opportunity per innings/over.

Expected fields: - `matchId` - `cycleId` - `innings` - `over` -
`status`: `open`, `locked`, `completed` - `opensAt` - `locksAt` -
`actualRuns` - `completedAt`

Unique index `{ cycleId, innings, over }`.

The backend owns the prediction window and lock. A frontend timer is
display-only. Do not pause the replay to wait for predictions.

The round for over N opens when over N-1 starts and locks when over N
starts, a window of about 12 seconds. The first over of each innings has
no round, because no over comes before it.

### Prediction

Purpose: one fan's prediction and awarded points.

Expected fields: - `matchId` - `cycleId` - `roundId` reference to
PredictionRound - `userId` reference to User - `bucket`: `0-5`, `6-10`,
`11+` - `pointsAwarded` (default 0) - `scoredAt`

Indexes: - Unique `{ userId, roundId }`. - `{ cycleId, userId }` for
leaderboard aggregation.

Scoring: - Exact bucket: 10 points. - Adjacent bucket: 3 points. -
Incorrect: 0 points.

Scoring must be idempotent.

### ChatMessage

Purpose: stored fan chat.

Expected fields: - `matchId` - `cycleId` - `userId` reference to User -
`name` - `text` (length limited) - `createdAt`

Index `{ cycleId, createdAt }` for recent messages. Only messages that pass
moderation are stored.

## 5. Replay and event architecture

Use a provider-agnostic event pipeline:

1.  Replay provider reads the next delivery from a JSON fixture.
2.  Normalizer converts it into the application's standard delivery
    event.
3.  Match event processor validates it, allocates sequence, calculates
    score changes, persists Ball and updates Match.
4.  WebSocket publisher broadcasts the committed ball to every client of
    the match.
5.  AI commentary worker generates commentary asynchronously.

A future external cricket API adapter should be able to feed the same
event processor.

MongoDB is the source of truth. WebSocket transports events. React
displays them and must not calculate authoritative scores, prediction
locks or points.

Reliability: - The simulator starts inside the API server, so the live
deployment is always playing and can broadcast. `dataFetch.js` stays as a
console tool using the same scheduler; do not run both against one
database. - It is independent of fan sessions and continues when all fans
disconnect. - Persist replay position to resume after server restart. -
Prevent multiple schedulers from processing the same delivery. - Persist
delivery and update match state consistently. - Broadcast only after
database commit, within 1 second to every client. - Avoid duplicate
sequence allocation and duplicate delivery writes. - Implement
single-instance correctness first; Redis pub/sub (G1) comes later.

## 6. Reconnection

REST: `GET /api/matches/:id/balls?since=<seq>`

Response: `{ "balls": [...] }`

WebSocket: `/ws?matchId=<id>&since=<seq>`

Reconnect must retrieve all persisted events after `since`, deliver them
in ascending sequence order, and transition to live events without a
gap. Clients deduplicate by `seq`. Avoid the race caused by querying
history before subscribing to live events: subscribe first, hold live
balls while sending history, then send the held ones.

When `since` is missing or 0, return the current cycle only. Otherwise
return every stored ball after `since`. Each ball carries its `cycleId`,
so a client can tell that the match changed.

Every ball message is JSON with `"type": "ball"` and an integer `seq`.
Score, commentary, leaderboard and chat updates use other `type` values.

## 7. Required API contract

  ------------------------------------------------------------------------------
  Endpoint                                   Purpose
  ------------------------------------------ -----------------------------------
  `GET /api/health`                          Returns `{ "status": "ok" }`

  `POST /api/auth/signup`                    Register using
                                             `{ email, password, name }`

  `POST /api/auth/login`                     Login using `{ email, password }`

  `GET /api/matches`                         Return current/available match

  `GET /api/matches/:id/balls?since=<seq>`   Retrieve missed deliveries

  `WS /ws?matchId=<id>&since=<seq>`          Realtime updates and catch-up

  `POST /api/matches/:id/predictions`        Submit `{ innings, over, bucket }`

  `GET /api/matches/:id/leaderboard`         Aggregate rankings

  `POST /api/matches/:id/chat`               Submit chat; abusive content
                                             returns HTTP 422

  `POST /api/matches/:id/ask`                Answer from stored match data

  `POST /api/matches/:id/simulate`           Admin-only simulator control
  ------------------------------------------------------------------------------

In every route, `:id` accepts `demo` (the `Match.code`).

Protect admin operations with server-side role middleware. The admin
account is created from environment variables by a seed step.
`simulate` pauses or resumes the replay.

## 8. Predictions and leaderboard

-   One prediction per authenticated fan per innings/over.
-   Buckets: `0-5`, `6-10`, `11+`.
-   Backend controls open/lock times.
-   Lock at the start of the predicted over.
-   Do not pause replay for the prediction window.
-   Score after the over completes, including extras.
-   Exact = 10, adjacent = 3, otherwise 0.
-   Scoring must be idempotent.
-   Leaderboard is aggregated from Prediction and can be requested at
    any time.
-   Broadcast leaderboard updates after scoring.
-   Old cycle data deletion resets the next match's leaderboard
    naturally.
-   Virtual crowd is a clearly labelled aggregate simulation, never fake
    User accounts or fake clients, and is excluded from real-user
    rankings.

## 9. Chat and AI

### Chat

-   Per-match realtime chat over the match WebSocket.
-   Maximum 5 messages per user per 10 seconds.
-   Authenticate users.
-   Moderate before broadcast.
-   Rejected abusive messages return HTTP 422 and are not broadcast.
-   Sending uses the REST endpoint; delivery to fans uses the WebSocket.
-   Store accepted messages in `ChatMessage`.
-   If the moderation model is unavailable, fall back to a word list rather
    than accepting everything.
-   Clearly label any simulated crowd messages.

### Commentary

-   One short line per delivery, based only on delivery and known match
    context.
-   Run asynchronously. AI latency/failure must not block ball
    persistence or broadcasting.
-   Match continues if AI fails.
-   Every ball gets a line. A ball every 2 seconds is about 30 requests a
    minute, which free tiers may throttle, so use a template line built
    from the ball data when the model is slow, limited or down.
-   Send commentary as a separate message after the ball.

### Ask the Match

-   Answer using stored match/delivery data.
-   Compute statistics in code (top scorer, wickets, run rate). The model
    only phrases the computed facts and never calculates them.
-   Do not invent unavailable statistics.
-   State clearly when information is unavailable.
-   Generated commentary is not authoritative match data.

Optional: innings summary with three highlights, after mandatory
features work.

## 10. Frontend

Build after backend APIs and WebSocket messages are testable.

Screens/components: - Signup/login - Match Centre - Scoreboard and
innings summary - Ball-by-ball feed - Prediction panel and lock state -
Leaderboard - Match chat - Ask the Match - Admin simulator controls, if
needed

Requirements: - Responsive mobile-first layout. - Loading, empty, error
and disconnected states. - Accessible labels and keyboard interaction. -
Reconnect gracefully and deduplicate by sequence. - Display
server-provided authoritative state.

## 11. Implementation phases

Done: models reviewed, normalizer, replay provider, event processor and
score updates, console scheduler with fixture switching.

1.  Simulator fixes (to be done):
    -   Break between matches under 3 seconds, so no gap is longer than
        3 seconds for live fans. Currently 20 seconds.
    -   `seq` continues across cycles instead of restarting at 1, so a
        reconnect `since` stays valid after a fixture change.
    -   Keep the previous cycle's balls, predictions and chat until the
        next cycle has finished. Currently deleted as soon as the next
        match starts.
    -   Commit the simulator work (currently uncommitted).
2.  WebSocket inside the server: broadcast, catch-up by `since`, start the
    simulator with the server.
3.  REST: matches, balls, contract tests.
4.  Authentication and roles, admin `simulate`.
5.  Deploy, and run the 50-client test against the live link.
6.  Predictions and leaderboard.
7.  Chat, rate limit and moderation.
8.  AI commentary and Ask the Match.
9.  Frontend.
10. README and architecture notes, including how reconnect works, how
    invented statistics are prevented and what breaks first at 100,000
    fans.

Commit after each step. Deploy again after each step from 6 onwards.

Good to have, only after the above: Redis pub/sub across two instances
(G1), AI innings summary with three highlights (G2). Bonus: wicket push
notifications, offline PWA scorecard, voice Ask.

## 12. Acceptance checklist

-   [ ] Health endpoint returns `{ "status": "ok" }`.
-   [ ] Signup/login work and passwords are hashed.
-   [ ] Public signup cannot create an admin.
-   [ ] Admin-only simulator endpoint rejects fans.
-   [ ] Both fixtures replay in intended order.
-   [ ] All 502 delivery events are processed in source order.
-   [ ] Every event has a unique sequence that keeps increasing across
    matches.
-   [ ] A ball arrives at least every 3 seconds, including between matches.
-   [ ] 50 clients each receive every ball within 1 second on the live link.
-   [ ] A plain WebSocket client can connect to `/ws`.
-   [ ] Legal overs, runs, wickets and run rate are correct.
-   [ ] Every delivery is persisted.
-   [ ] Two clients receive the same committed live events.
-   [ ] Reconnecting clients recover missed events in order.
-   [ ] Duplicate predictions are rejected.
-   [ ] Prediction locks are server-controlled.
-   [ ] Scoring is idempotent.
-   [ ] Leaderboard totals match prediction points.
-   [ ] Chat enforces 5 messages per 10 seconds per user.
-   [ ] Moderation rejects abusive content with HTTP 422.
-   [ ] AI failure does not block the live match.
-   [ ] Ask the Match refuses unsupported facts.
-   [ ] Final predictions are scored and final results broadcast before
    cleanup.
-   [ ] Cleanup removes records older than the previous cycle.
-   [ ] Accepted chat messages are stored.
-   [ ] Next fixture starts with a fresh cycle ID and clean match state.

## 13. Instructions for Claude

Act as a senior full-stack engineering partner. Implement incrementally
and explain important decisions.

1.  Inspect before editing. Read the current repository structure,
    package files, DB connection and every existing model.
2.  Treat this plan as the agreed product/architecture direction, but
    verify the actual code before assuming something exists.
3.  Review the core models (`User`, `Match`, `Ball`,
    `PredictionRound`, `Prediction`, `ChatMessage`) for correctness, redundancy,
    missing fields, validation and indexes.
4.  Do not create `LeaderboardEntry` or `MatchCycle` models
    unless a concrete requirement emerges and the reason is explained
    first.
5.  Do not blindly replace working code. Explain proposed changes and
    their impact.
6.  Work in small milestones. Test one logical unit before moving on.
7.  Prefer straightforward MERN implementations over unnecessary
    abstractions.
8.  Preserve original JSON datasets. Never modify source fixtures during
    normalization.
9.  Do not fabricate fields absent from source data. Distinguish source
    fields from derived fields.
10. Backend is authoritative for scores, sequence numbers, prediction
    locks, scoring, permissions and cleanup.
11. AI calls must not block the live event pipeline.
12. For code changes, specify exact file paths and provide complete
    files when clearer than patches.
13. Include commands and concrete expected results for each test.
14. Call out trade-offs, race conditions, failure cases and security
    implications honestly.
15. Do not claim a feature is complete until tested.

### Immediate task for Claude

Follow section 11 in order, one step at a time, and stop for review after
each.
