# Krikbuzz Live --- Project Plan

**Assessment:** AccioJob India AI --- Full Stack Developer\
**Stack:** MongoDB, Express, React, Node.js, Socket.IO\
**Current priority:** Inspect and finalize backend models before
controllers or routes.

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

Run one active match at a time: 1. Replay MI vs RCB. 2. Process
deliveries and serve predictions, leaderboard and chat. 3. Complete the
match and settle outstanding predictions. 4. Broadcast final score and
leaderboard. 5. Delete match-specific database records. 6. Initialize
PBKS vs GT with a fresh cycle ID and replay it. 7. Repeat the fixtures.

Keep User accounts permanently and keep source JSON files unchanged.
MongoDB stores only the active match's operational data. Cleanup must
happen only after prediction scoring and final result broadcasts.
Cleanup should be safe to retry.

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

  Realtime                Socket.IO               Ball updates,
                                                  leaderboard updates and
                                                  chat

  Authentication          JWT + bcryptjs          Authentication and
                                                  password hashing

  AI                      Gemini or configured    Commentary, moderation
                          provider                and Ask
  -----------------------------------------------------------------------

Avoid extra infrastructure unless justified. Redis is optional and
should be deferred until the single-instance implementation is reliable.

## 4. Agreed database model scope

The proposed core database has **five models**: 1. `User.js` 2.
`Match.js` 3. `Ball.js` 4. `PredictionRound.js` 5. `Prediction.js`

Do not create these initially: - `Chat.js`: chat is realtime and uses a
bounded in-memory recent-message buffer. It is authenticated,
rate-limited, moderated and broadcast through Socket.IO. Messages
disappear on server restart or match cleanup. - `LeaderboardEntry.js`:
calculate rankings by aggregating `Prediction.pointsAwarded`. Add a
cache/model only if measured performance requires it. - `MatchCycle.js`:
the active replay is represented by `cycleId` on Match and associated
records.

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
`lastSeq` - `replayState`: source innings/over/delivery position -
`startedAt` - `completedAt`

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
`wickets`: player out, dismissal kind, fielders - `isLegalDelivery`

Indexes: - Unique `{ matchId, seq }`. - Retrieval index
`{ matchId, cycleId, seq }`.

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
display-only. Do not pause the replay to wait for predictions; fit the
prediction window into the replay schedule and lock at the correct over
boundary.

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

## 5. Replay and event architecture

Use a provider-agnostic event pipeline:

1.  Replay provider reads the next delivery from a JSON fixture.
2.  Normalizer converts it into the application's standard delivery
    event.
3.  Match event processor validates it, allocates sequence, calculates
    score changes, persists Ball and updates Match.
4.  Socket publisher broadcasts the committed event to the `demo` room.
5.  AI commentary worker generates commentary asynchronously.

A future external cricket API adapter should be able to feed the same
event processor.

MongoDB is the source of truth. Socket.IO transports events. React
displays them and must not calculate authoritative scores, prediction
locks or points.

Reliability: - Simulator is independent of fan sessions and continues
when all fans disconnect. - Persist replay position to resume after
server restart. - Prevent multiple schedulers from processing the same
delivery. - Persist delivery and update match state consistently. -
Broadcast only after database commit. - Avoid duplicate sequence
allocation and duplicate delivery writes. - An in-memory `setInterval`
alone is insufficient for restart safety. - Implement single-instance
correctness first; defer Redis/multi-instance coordination.

## 6. Reconnection

REST: `GET /api/matches/:id/balls?since=<seq>`

Response: `{ "balls": [...] }`

WebSocket: `/ws?matchId=<id>&since=<seq>`

Reconnect must retrieve all persisted events after `since`, deliver them
in ascending sequence order, and transition to live events without a
gap. Clients deduplicate by `seq`. Avoid the race caused by querying
history before subscribing to live events.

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

Protect admin operations with server-side role middleware.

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

-   Per-match realtime chat through Socket.IO.
-   Maximum 5 messages per user per 10 seconds.
-   Authenticate users.
-   Moderate before broadcast.
-   Rejected abusive messages return HTTP 422 and are not broadcast.
-   REST and Socket.IO use the same validation/moderation service.
-   Keep a bounded in-memory recent-message buffer; no Chat collection
    initially.
-   Clearly label any simulated crowd messages.

### Commentary

-   One short line per delivery, based only on delivery and known match
    context.
-   Run asynchronously. AI latency/failure must not block ball
    persistence or broadcasting.
-   Match continues if AI fails.

### Ask the Match

-   Answer using stored match/delivery data.
-   Do not invent unavailable statistics.
-   State clearly when information is unavailable.
-   Generated commentary is not authoritative match data.

Optional: innings summary with three highlights, after mandatory
features work.

## 10. Frontend

Build after backend APIs and socket events are testable.

Screens/components: - Signup/login - Match Centre - Scoreboard and
innings summary - Ball-by-ball feed - Prediction panel and lock state -
Leaderboard - Match chat - Ask the Match - Admin simulator controls, if
needed

Requirements: - Responsive mobile-first layout. - Loading, empty, error
and disconnected states. - Accessible labels and keyboard interaction. -
Reconnect gracefully and deduplicate by sequence. - Display
server-provided authoritative state.

## 11. Implementation phases

### Phase 1 --- Inspect and finalize backend foundation

-   Inspect repository, package configuration, ES module setup, DB
    connection and current models.
-   Review the five proposed schemas against requirements.
-   Identify missing/redundant fields, validation and indexes.
-   Make only justified changes; do not rewrite working files without
    reason.
-   Verify model imports and index creation.

### Phase 2 --- Dataset normalization

-   Inspect both actual JSON files.
-   Preserve source delivery order.
-   Normalize batter, bowler, non-striker, runs, extras and wickets.
-   Calculate legal-ball position correctly.
-   Assign application sequence numbers.
-   Validate totals, wickets and legal balls against source data.
-   Keep original files unchanged.

### Phase 3 --- Match engine

-   Initialize Match and switch fixtures.
-   Implement replay provider and scheduler.
-   Implement event processing and score calculation.
-   Persist each delivery and update Match.
-   Broadcast committed ball events.
-   Verify both fixtures and innings.

### Phase 4 --- Reconnection and reliability

-   REST catch-up by `since`.
-   WebSocket catch-up/live transition without gaps.
-   Test ordering, duplicates, disconnects and server restart recovery.

### Phase 5 --- Authentication and fan features

-   Signup/login and JWT middleware.
-   Fan/admin role enforcement.
-   Prediction round lifecycle and submission.
-   Idempotent scoring.
-   Leaderboard aggregation and realtime updates.

### Phase 6 --- Chat and AI

-   Chat rate limiting and moderation.
-   In-memory recent-message buffer.
-   Asynchronous commentary.
-   Grounded Ask the Match.
-   Optional innings summary if time allows.

### Phase 7 --- Frontend, integration and deployment

-   Responsive Match Centre.
-   API and Socket.IO integration.
-   Full user-flow and error-state testing.
-   Deployment and architecture/demo walkthrough.

## 12. Acceptance checklist

-   [ ] Health endpoint returns `{ "status": "ok" }`.
-   [ ] Signup/login work and passwords are hashed.
-   [ ] Public signup cannot create an admin.
-   [ ] Admin-only simulator endpoint rejects fans.
-   [ ] Both fixtures replay in intended order.
-   [ ] All 502 delivery events are processed in source order.
-   [ ] Every event has a unique increasing sequence.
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
-   [ ] Cleanup removes all records for the completed cycle.
-   [ ] Next fixture starts with a fresh cycle ID and clean match state.

## 13. Instructions for Claude

Act as a senior full-stack engineering partner. Implement incrementally
and explain important decisions.

1.  Inspect before editing. Read the current repository structure,
    package files, DB connection and every existing model.
2.  Treat this plan as the agreed product/architecture direction, but
    verify the actual code before assuming something exists.
3.  Review the current five models (`User`, `Match`, `Ball`,
    `PredictionRound`, `Prediction`) for correctness, redundancy,
    missing fields, validation and indexes.
4.  Do not create `Chat`, `LeaderboardEntry` or `MatchCycle` models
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

Start with Phase 1 only: - Inspect the existing backend structure and
all current model files. - Review the schemas against this plan. -
Report which fields/indexes should stay, change, be added or removed. -
Explain mismatches between current code and this plan. - Do not start
controllers or routes until the model review is complete and the user
agrees with the proposed schema changes.
