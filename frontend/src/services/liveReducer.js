// State of the live match, built from the WebSocket messages
export const initialLive = {
  status: "connecting",
  failures: 0,
  match: null,
  cycleId: null,
  balls: [],
  chat: [],
  round: null,
  leaderboard: null,
  simulator: null,
  // Stays when the next match starts, so the last innings can still be read
  summary: null,
  // Last ball seen before the connection dropped
  leftAt: null,
  // Set while the fan reads through what they missed
  catchUp: null,
};

const CHAT_LIMIT = 100;
// Missing fewer balls than this needs no catch-up view
const CATCH_UP_MIN = 3;

// A new match started: drop what belonged to the old one
const inCycle = (state, cycleId) =>
  !state.cycleId || state.cycleId === cycleId
    ? { ...state, cycleId }
    : {
        ...state,
        cycleId,
        balls: [],
        chat: [],
        round: null,
        leaderboard: null,
        leftAt: null,
        catchUp: null,
      };

export const liveReducer = (state, message) => {
  switch (message.type) {
    case "open":
      return { ...state, status: "live", failures: 0 };
    case "close":
      return {
        ...state,
        status: "reconnecting",
        failures: state.failures + 1,
        leftAt: state.leftAt ?? state.balls.at(-1)?.seq ?? null,
      };
    case "match": {
      const next = {
        ...inCycle(state, message.match.cycleId),
        match: message.match,
      };
      // On reconnect the server sends the missed balls, then the match
      if (next.leftAt === null) return next;
      const missed = next.balls.filter((ball) => ball.seq > next.leftAt);
      return {
        ...next,
        leftAt: null,
        catchUp:
          next.catchUp ??
          (missed.length >= CATCH_UP_MIN ? { after: next.leftAt } : null),
      };
    }
    case "goLive":
      return { ...state, catchUp: null };
    case "backfill": {
      // Lines written while this fan was away, for balls already held
      const lines = new Map(message.balls.map((ball) => [ball.seq, ball]));
      return {
        ...state,
        balls: state.balls.map((ball) => {
          const fresh = lines.get(ball.seq);
          return !ball.commentary && fresh?.commentary
            ? {
                ...ball,
                commentary: fresh.commentary,
                commentarySource: fresh.commentarySource,
              }
            : ball;
        }),
      };
    }
    case "ball": {
      const next = inCycle(state, message.cycleId);
      const last = next.balls.at(-1);
      if (last && message.seq <= last.seq) return next;
      return { ...next, balls: [...next.balls, message] };
    }
    case "commentary":
      return {
        ...state,
        balls: state.balls.map((ball) =>
          ball.seq === message.seq
            ? {
                ...ball,
                commentary: message.commentary,
                commentarySource: message.commentarySource,
              }
            : ball,
        ),
      };
    case "chat":
      // History is sent again after a reconnect
      if (message.id && state.chat.some((item) => item.id === message.id)) {
        return state;
      }
      return { ...state, chat: [...state.chat, message].slice(-CHAT_LIMIT) };
    case "prediction_round":
      return { ...inCycle(state, message.cycleId), round: message };
    case "leaderboard":
      return {
        ...inCycle(state, message.cycleId),
        leaderboard: message.leaderboard,
      };
    case "summary":
      return { ...state, summary: message };
    case "simulator":
      return { ...state, simulator: message };
    default:
      return state;
  }
};
