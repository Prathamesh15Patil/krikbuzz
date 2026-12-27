# Krikbuzz Live

A real-time, mobile-first cricket match centre: live score and ball-by-ball
feed, over predictions with a leaderboard, moderated fan chat, AI commentary and
"Ask the match".

| What              | Address                              |
| ----------------- | ------------------------------------ |
| Web app           | https://krikbuzz.prathameshvibe.xyz/ |
| API and WebSocket | https://krikbuzz-xhgg.onrender.com   |

Design, data model and trade-offs are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Test logins

| Role | Email                    | Password          |
| ---- | ------------------------ | ----------------- |
| Fan  | `demo.fan@krikbuzz.test` | `KrikbuzzFan2026` |

You can also sign up as a new fan.

## Feature status

| Requirement                                   | Status                                  |
| --------------------------------------------- | --------------------------------------- |
| M1 Auth and roles (fan, admin)                | Done                                    |
| M2 Live feed and scorecard                    | Done                                    |
| M3 Realtime and replay on reconnect           | Done, tested with 50 clients            |
| M4 Predictions and leaderboard                | Done; none for a match's first over     |
| M5 Fan chat, rate limit, AI moderation        | Done                                    |
| M6 AI commentary and Ask the match            | Done                                    |
| M7 Mobile UI, loading, empty and error states | Done; screen readers not tested         |
| Bonus: voice "Ask the match"                  | Done, where the browser supports speech |

## Features

- Live scoreboard, feed, scorecard and stats, updated over WebSocket
- Automatic reconnect with a "You missed N balls" catch-up view
- Predict the runs in the next over (0-5, 6-10, 11+), with a live leaderboard
- Fan chat with a rate limit and AI moderation
- One line of AI commentary per ball
- Ask the match, by typing or by voice (voice needs a browser with speech
  recognition, such as Chrome)
- Admin pause and resume of the simulator

## Architecture

```
 JSON fixtures (2 matches)
          |
   Replay simulator  -> one delivery every 2 s, loops for ever
          |
  Event processor    -> seq, score and replay position, in one transaction
          |
       MongoDB  <----  REST API (Express)  <----  React web app
          |                                            |
     WebSocket hub  ---- ball, match, chat, ... -------+
          |
   Off the live feed: AI commentary, prediction scoring
```

- **Backend:** Node, Express 5, Mongoose, `ws`, JWT, bcrypt
- **Frontend:** React, Vite, Tailwind
- **AI:** Gemini Flash-Lite, with `gemini-3.1-flash-lite` as a backup when the
  first is out of quota or busy
- **Code layout:** `backend/src` (controllers, routes, services, ingestion,
  websocket, models) and `frontend/src` (pages, components, services)

## Implementation

### Simulator and event processor

- Two real IPL matches are kept as JSON files: MI v RCB and PBKS v GT.
- A replay provider reads them one delivery at a time, and a normalizer turns
  each into the app's own format, so a real data provider could replace the
  files without changing the rest.
- The event processor saves the delivery, the new score and the replay position
  in one MongoDB transaction. A delivery sent twice is stored once, and after a
  restart the replay carries on from the last saved ball.
- When a match ends the next one starts, for ever. The demo keeps the id `demo`.

### Realtime

- One WebSocket server at `/ws` sends each saved ball and the updated score to
  every fan of the match.
- On connecting, a fan gets the balls after `since`, the score, recent chat and
  the open prediction round.
- A ping every 30 seconds drops connections that died without closing.

### Predictions and leaderboard

- When the first ball of an over arrives, that over locks and the next one
  opens.
- When the over ends, its runs are added up and each prediction is scored.
- The leaderboard is calculated from the scored predictions and pushed to
  everyone. All of this runs off the live feed, so it never delays a ball.

### Chat and moderation

- A message is checked for length, then the rate limit, then a word list, then
  by Gemini, which also handles Hinglish. Only a clean message is saved and
  sent.

### AI commentary and Ask

- Commentary is written after every second over and matched to each ball by id.
- Ask the match builds a fact sheet from the stored balls and sends it with the
  question. The model never reads the database itself.

### Web app

- One hook holds the WebSocket connection and builds the live state from its
  messages; every screen reads from it.
- Screens: Home, Match centre (Live, Chat, Scorecard, Stats), Predict,
  Rankings, Ask AI and Log in.
- The scorecard and stats are calculated in the browser from the balls.

## Run locally

Needs Node 22 and a MongoDB **replica set** (MongoDB Atlas works), because each
delivery is saved in a transaction. Copy `backend/.env.example` to
`backend/.env` and fill it in.

```bash
cd backend
npm install
npm run seed:admin   # creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD
npm start            # port 3001, starts the simulator too
```

```bash
cd frontend
npm install
npm run dev          # proxies /api and /ws to localhost:3001
```

Run only one backend against a database. Two would run two simulators on the
same match.

### Environment variables (`backend/.env`)

| Name                            | Purpose                                  |
| ------------------------------- | ---------------------------------------- |
| `MONGO_URI`                     | MongoDB connection string                |
| `JWT_SECRET`                    | Signs login tokens                       |
| `COMMENTORY_API_KEY`            | Gemini key for commentary and moderation |
| `ASK_API_KEY`                   | Gemini key for Ask the match             |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by `seed:admin`                     |
| `PORT`                          | Optional, default 3001                   |
| `REPLAY_DELAY_MS`               | Optional, default 2000                   |
| `GEMINI_MODEL`                  | Optional, replaces the main model        |

The frontend needs `VITE_API_URL` (no trailing slash) only when the API is on
another address.

## API

| Method and path                          | Access | Notes                                                  |
| ---------------------------------------- | ------ | ------------------------------------------------------ |
| `GET /api/health`                        | Public | `{ "status": "ok" }`                                   |
| `POST /api/auth/signup`                  | Public | `{ email, password, name }`, password of 8+ characters |
| `POST /api/auth/login`                   | Public | Returns `{ token, user }`                              |
| `GET /api/matches`                       | Public | The demo match has id `demo`                           |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls }` after `seq`                                |
| `GET /api/matches/:id/leaderboard`       | Public |                                                        |
| `POST /api/matches/:id/predictions`      | Fan    | `{ innings, over, bucket }`                            |
| `POST /api/matches/:id/chat`             | Fan    | `{ text }`, 422 if abusive, 429 if too fast            |
| `POST /api/matches/:id/ask`              | Fan    | `{ question }`, returns `{ answer }`                   |
| `POST /api/matches/:id/simulate`         | Admin  | `{ action: "pause" or "resume" }`                      |
| `WS /ws?matchId=<id>&since=<seq>`        | Public | Every ball has `type: "ball"` and `seq`                |

Send the token as `Authorization: Bearer <token>`.

## How it works

### A reconnecting fan gets the missed balls

1. Every delivery is stored with a `seq` that only increases, also across
   matches.
2. The app remembers the last `seq` it received and reconnects with
   `since=<seq>`.
3. The server adds the fan first and **holds** new live messages, then sends the
   stored balls after `since`, then releases the held ones. Nothing is lost
   between the two, and a ball already sent is skipped.
4. Commentary written while the fan was away is fetched again, and three or more
   missed balls open a catch-up view, oldest first, with a "Go live" button.

Balls of the current and previous match are kept.

### The AI is stopped from inventing statistics

- **Ask the match:** code calculates every figure (scores, batting, bowling,
  runs per over, fall of wickets) from the stored balls. The model receives only
  that fact sheet and must copy numbers, not calculate them.
- An answer containing a number that is not in the fact sheet is replaced by
  "I can't answer that from this match's data." The same reply is used when the
  model says the data cannot answer.
- **Commentary:** the model receives ball data only. A line that contradicts the
  ball (a "six" that was not a six, a wicket that did not happen) is rejected and
  a plain line marked as not AI is used.
- **Limit:** the number check cannot catch a real number attached to the wrong
  player, or a number written as a word.

Commentary is requested once per two overs, off the live feed, saved per
delivery and reused on every replay.

### What breaks first at 100,000 fans

This has been tested with 50 clients, not at scale. From the code, the expected
order is:

1. **The connect and reconnect rush on MongoDB.** Each new socket reads the
   match, up to about 250 balls, recent chat and the open prediction round. A
   match start, or a server restart, brings that all at once.
   Fix: keep the current match in memory and serve catch-up from it.
2. **One Node process doing the fan-out.** Every message is converted to JSON
   once per fan, and all sockets sit in one process.
   Fix: convert once per message, run many WebSocket servers behind a load
   balancer, and pass events between them with Redis pub/sub. The simulator then
   has to run in exactly one place.
3. **AI moderation quota.** Each chat message is a model call. When it fails,
   only the word list applies.
   Fix: a paid quota, a queue, and a stricter fallback.

Chat also grows fast, since every message goes to every fan, so large rooms
would need sampling or slow mode. The rate limiter is in memory and would have
to move to Redis.

## Decisions

- **Scoring:** 10 points for the right range, 3 for the range next to it.
- A prediction locks when the first ball of the over is saved. A database index
  allows one per fan per over.
- The first over of a match has no prediction round, as there is no over before
  it in which to open one.
- Overs count legal balls only; wides and no-balls do not advance them.
- The demo includes **simulated** fans in chat (written by the model) and on the
  leaderboard (random picks). Both are labelled "Simulated", and real fans rank
  first on a tie.
- A pause ends by itself after 60 seconds, so the demo cannot be left stopped.

## Tests

```bash
cd backend
npm test             # needs MONGO_URI and JWT_SECRET
```

The tests cover the API contract, roles, event processing, replay, predictions
and scoring, chat limits and moderation, commentary, and Ask guardrails. Tests
that write data use their own databases and drop them, and Gemini is faked.

Frontend checks: `npm run lint` and `npm run build`.

## Not done

- Redis pub/sub across two instances
- AI innings summary
- Push notifications and offline (PWA) scorecard
- Full keyboard and screen-reader testing

## AI usage log

| Tool                    | Used for                                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Claude Code             | Wrote most of the backend, frontend, tests and documentation from my instructions, and ran the checks |
| ChatGPT                 | The reference design image the UI follows                                                             |
| Gemini (inside the app) | Commentary, crowd chat, moderation and Ask the match                                                  |

How I worked: one milestone at a time, discussing the design before the code and
testing as I went.

Decisions I made or changed:

- Feed the app from real match files as if they were a live provider
- Choose the simpler event processor first, edge cases later
- Keep to the required contract: plain WebSocket, Ask under matches
- Generate commentary by over, not by ball, to fit the free quota
- Simulated chat and predictions so the demo feels alive
- Admin pause and resume, one-tap prediction, clearer next-over wording
- The catch-up view with "Go live" after a lost connection
- Voice input for Ask the match
