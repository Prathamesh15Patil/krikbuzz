import { useEffect, useReducer } from "react";

import { api, API_URL } from "./api.js";
import { initialLive, liveReducer } from "./liveReducer.js";

const socketUrl = (since) => {
  const base = new URL(API_URL || window.location.origin);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  return `${base.origin}/ws?matchId=demo&since=${since}`;
};

export const useLiveMatch = () => {
  const [live, dispatch] = useReducer(liveReducer, initialLive);

  useEffect(() => {
    let socket;
    let timer;
    let stopped = false;
    let attempts = 0;
    // Sent on reconnect, so the server replays every ball missed
    let lastSeq = 0;
    let clientSimulated = 0;
    // Balls held without commentary, which may be written while offline
    const waiting = new Set();

    const backfill = () => {
      if (!waiting.size) return;
      api
        .balls(Math.min(...waiting) - 1)
        .then(({ balls }) => {
          for (const ball of balls) {
            if (ball.commentary) waiting.delete(ball.seq);
          }
          dispatch({ type: "backfill", balls });
        })
        .catch(() => {});
    };

    const connect = () => {
      socket = new WebSocket(socketUrl(lastSeq));
      socket.onopen = () => {
        attempts = 0;
        dispatch({ type: "open" });
        backfill();
      };
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "ball") {
          lastSeq = Math.max(lastSeq, message.seq);
          if (!message.commentary) waiting.add(message.seq);
        }
        if (message.type === "commentary") waiting.delete(message.seq);
        if (message.type === "chat" && !message.id) {
          clientSimulated += 1;
          message.key = `sim-${clientSimulated}`;
          message.createdAt = new Date().toISOString();
        }
        dispatch(message);
      };
      socket.onclose = () => {
        if (stopped) return;
        dispatch({ type: "close" });
        attempts += 1;
        timer = setTimeout(connect, Math.min(1000 * attempts, 5000));
      };
    };

    // A lost network does not always close the socket by itself
    const drop = () => socket.close();
    window.addEventListener("offline", drop);
    connect();

    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("offline", drop);
      socket.close();
    };
  }, []);

  // The socket only sends the leaderboard after an over is scored
  useEffect(() => {
    if (!live.cycleId) return;
    api
      .leaderboard()
      .then(({ leaderboard }) =>
        dispatch({ type: "leaderboard", cycleId: live.cycleId, leaderboard }),
      )
      .catch(() => {});
  }, [live.cycleId]);

  return { ...live, goLive: () => dispatch({ type: "goLive" }) };
};
