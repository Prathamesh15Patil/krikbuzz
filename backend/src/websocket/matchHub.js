import { WebSocketServer } from "ws";

import {
  findBallsSince,
  findMatch,
  findRecentChat,
  parseSince,
  toBallMessage,
  toMatchSummary,
} from "../services/matchFeed.js";
import { findOpenRound, toRoundMessage } from "../services/predictions.js";

const PING_MS = 30000;

// Fans connect to /ws?matchId=demo&since=<seq>
export const createMatchHub = (server) => {
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
  const fans = new Set();
  // Kept for fans who connect after the innings has ended
  let lastSummary = null;

  const send = (fan, message) => {
    if (message.type === "ball") {
      // Already sent as part of the catch-up
      if (message.seq <= fan.lastSeq) return;
      fan.lastSeq = message.seq;
    }
    if (fan.socket.readyState === fan.socket.OPEN) {
      fan.socket.send(JSON.stringify(message));
    }
  };

  const broadcast = (message) => {
    if (message.type === "summary") lastSummary = message;
    for (const fan of fans) {
      if (fan.held) fan.held.push(message);
      else send(fan, message);
    }
  };

  wss.on("connection", async (socket, request) => {
    socket.on("error", () => socket.terminate());
    socket.isAlive = true;
    socket.on("pong", () => (socket.isAlive = true));

    const params = new URL(request.url, "http://localhost").searchParams;
    const since = parseSince(params.get("since"));
    if (since === null) return socket.close(1008, "Invalid since");

    // Join before reading history, and hold live messages until it is sent,
    // so no ball is lost in between
    const fan = { socket, lastSeq: 0, held: [] };
    fans.add(fan);
    socket.on("close", () => fans.delete(fan));

    try {
      const match = await findMatch(params.get("matchId"));
      if (!match) return socket.close(1008, "Match not found");

      for (const ball of await findBallsSince(match, since)) send(fan, ball);
      // Read again, so the score includes balls saved during the catch-up
      const current = await findMatch(match.code);
      send(fan, { type: "match", match: toMatchSummary(current) });

      const chat = await findRecentChat(current);
      for (const message of chat) send(fan, message);
      const round = await findOpenRound(current);
      if (round) send(fan, toRoundMessage(round));
      if (lastSummary) send(fan, lastSummary);

      const { held } = fan;
      fan.held = null;
      const sentChat = new Set(chat.map((message) => message.id));
      for (const message of held) {
        if (message.type === "chat" && sentChat.has(message.id)) continue;
        send(fan, message);
      }
    } catch (error) {
      console.error(`WebSocket catch-up failed: ${error.message}`);
      socket.close(1011, "Catch-up failed");
    }
  });

  // Drops connections that vanished without closing, such as a lost network
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, PING_MS);

  const publish = (ball, match) => {
    broadcast(toBallMessage(ball));
    broadcast({ type: "match", match: toMatchSummary(match) });
  };

  const close = () => {
    clearInterval(heartbeat);
    for (const socket of wss.clients) socket.terminate();
    wss.close();
  };

  return { publish, broadcast, close };
};
