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
};

const CHAT_LIMIT = 100;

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
      };
    case "match":
      return {
        ...inCycle(state, message.match.cycleId),
        match: message.match,
      };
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
    case "simulator":
      return { ...state, simulator: message };
    default:
      return state;
  }
};
