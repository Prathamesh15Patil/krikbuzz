# Krikbuzz Live: Progress

Tracks what is built. The design and requirements are in [plan.md](plan.md).

Last updated: 2026-12-27

## Status by requirement

| Requirement | Status | Still to do |
|---|---|---|
| `GET /api/health` | Done | |
| M1 Auth and roles | Done | |
| M2 Live feed and scorecard | Done | |
| M3 Realtime and reconnect | Done, 50-client test passed on the live backend | |
| M4 Predictions and leaderboard | Done | |
| M5 Fan chat | Done | |
| M6 AI commentary and Ask | Done | |
| M7 Frontend | Built (React screens wired to the backend) | Review on a real phone, keyboard and screen-reader pass |
| Deployment | API on Render, app on the custom domain | Contract routes on the app domain |
| README and architecture notes | Done | |

## Done

- [x] Models: User, Match, Ball, PredictionRound, Prediction
- [x] Normalizer and replay provider for both fixtures
- [x] Event processor: sequence numbers, scores, overs, run rate, safe resume
- [x] Simulator: starts with the server, loops both matches, keeps the
  previous match
- [x] Auth: signup, login, logout, current user, admin seed script
- [x] Matches and balls REST endpoints
- [x] WebSocket at `/ws` with catch-up by `since`
- [x] Manual testing of the current build in Postman (2026-12-27)
- [x] Chat: rate limit, word list and Gemini moderation, live delivery
- [x] AI commentary and simulated fan chat, one call per two overs,
  reused on replay

## Next

1. [x] Commit the auth, match and WebSocket work
2. [x] Chat and AI commentary
3. [x] Admin `simulate` (pause and resume)
4. [x] Deploy the backend, then run the 50-client test
5. [x] Predictions and leaderboard
6. [x] Ask the Match
7. [x] Frontend (React screens; run with `npm run dev` in `frontend/`)
8. [x] README and architecture notes

Good to have, after the above: two instances with Redis pub/sub, AI innings
summary. Bonus: wicket notifications, offline scorecard, voice Ask.

## Open items

- Gemini sometimes answers slowly or with 503. After one retry, chat falls
  back to the word list, and an over gets plain (non-AI) lines.
- Rename the key in `.env` to `COMMENTORY_API_KEY` (all capitals) before
  deploying, since Linux treats names as case sensitive.
- The break between matches has not been timed on a running server.
- `socket.io` is still listed in `backend/package.json` but unused.

## How to run

Run these in `backend`. `.env` needs `MONGO_URI`, `JWT_SECRET` and `PORT`.
AI features need `COMMENTORY_API_KEY` and `ASK_API_KEY` (`GEMINI_MODEL` is optional).
The admin seed also needs `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

| Command | What it does |
|---|---|
| `npm start` | API, WebSocket and simulator |
| `npm test` | All tests (needs MongoDB) |
| `npm run seed:admin` | Creates or updates the admin account |
| `node dataFetch.js` | Console replay only; not while the server is running |
