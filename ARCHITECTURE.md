# Architecture

## Diagram

```mermaid
flowchart LR
  JSON[Match JSON files] --> SIM[Replay simulator]
  SIM --> PROC[Event processor<br/>one transaction per delivery]
  PROC --> DB[(MongoDB)]
  PROC --> HUB[WebSocket hub /ws]
  PROC -. off the live feed .-> COM[AI commentary]
  PROC -. off the live feed .-> PRED[Prediction rounds]
  COM --> HUB
  PRED --> HUB
  COM <--> LLM[Gemini]
  WEB[React web app] <-->|balls, chat, rounds| HUB
  WEB -->|REST| API[Express API]
  API --> DB
  API -->|moderation, Ask| LLM
  API -->|new chat message| HUB
```

Everything on the server runs in one Node process.

## Data model

| Collection | Holds | Key fields | Unique index |
|---|---|---|---|
| `users` | Accounts | name, email, password hash, role | email |
| `matches` | The one demo match | code `demo`, cycleId, score per innings, lastSeq, replay position | code |
| `balls` | Every delivery | seq, innings, over, players, runs, extras, wickets, commentary | (match, cycle, seq) and (match, cycle, source event) |
| `predictionrounds` | One per over | innings, over, status open, locked or completed, actualRuns | (cycle, innings, over) |
| `predictions` | A fan's pick | roundId, userId, bucket, points | (user, round) |
| `chatmessages` | Fan chat | userId, name, text | none |
| `inningssummaries` | AI summary of each innings | source match, innings, summary, highlights | (source match, innings) |
| `commentaries` | Saved AI lines and crowd messages | source match, source event, line, fanChat | (source match, source event) |

A **cycle** is one replay of a match. Match data carries its cycleId; the current
and previous cycles are kept, older ones are deleted. `seq` never restarts.

## Trade-offs

| Choice | Why | What it costs |
|---|---|---|
| Plain `ws`, not Socket.IO | The required contract is `/ws` with plain JSON | Reconnect and replay are our own code |
| MongoDB with a transaction per delivery | Ball, score and replay position never disagree | Needs a replica set; adds time to each ball |
| One process for API, hub and simulator | Simple to run and deploy | Cannot be scaled out as it is |
| Replay of real match files | Real, checkable scores | Two matches repeat |
| Commentary for two overs at a time, saved for replays | Fits the free model quota | On a first play, lines arrive after the over |
| Fixed template line when AI output fails the check | A wrong line is never shown | That ball has no AI line until a later replay |
| Moderation falls back to a word list | Chat keeps working when the model is down | Some abuse can pass during an outage |
| Ask works from a fact sheet built in code | The model never calculates or queries | Only questions covered by the sheet are answered |
| Predictions for the next over only | What the requirement asks | The window is about one over, roughly 12 seconds |
| Leaderboard calculated on read | No stored totals to drift | Costs more as predictions grow |
| Rate limiter in memory | No extra service | Resets on restart, one instance only |

## What breaks first at 100,000 fans

See [README.md](README.md#what-breaks-first-at-100000-fans).
