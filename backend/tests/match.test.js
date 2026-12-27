import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import WebSocket from "ws";

import app from "../src/app.js";
import Ball from "../src/models/Ball.model.js";
import Match from "../src/models/Match.model.js";
import { createMatchHub } from "../src/websocket/matchHub.js";

// Needs MONGO_URI. Uses its own database and drops it.
const DB_NAME = "krikbuzz_test_match";
let server;
let hub;
let host;
let match;

const makeBall = (seq, cycleId) => ({
  matchId: match._id,
  cycleId,
  seq,
  sourceEventId: `1:0:${seq}`,
  innings: 1,
  over: 1,
  ballInOver: 1,
  actualDelivery: "0.1",
  batter: "A",
  bowler: "B",
  nonStriker: "C",
  isLegalDelivery: true,
});

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await Promise.all([Match.init(), Ball.init()]);

  match = await Match.create({
    sourceMatchId: "1",
    cycleId: "now",
    previousCycleId: "before",
    teams: ["One", "Two"],
    venue: "Ground",
    lastSeq: 4,
  });
  await Ball.create([
    makeBall(1, "before"),
    makeBall(2, "before"),
    makeBall(3, "now"),
    makeBall(4, "now"),
  ]);

  server = app.listen(0);
  hub = createMatchHub(server);
  host = `localhost:${server.address().port}`;
});

after(async () => {
  hub?.close();
  server?.close();
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

const get = async (path) => {
  const res = await fetch(`http://${host}/api/matches${path}`);
  return { status: res.status, data: await res.json() };
};

const seqs = (balls) => balls.map((ball) => ball.seq);

test("lists the demo match", async () => {
  const { data } = await get("");
  assert.equal(data.matches[0].id, "demo");
  assert.equal(data.matches[0].lastSeq, 4);
});

test("returns the balls after since, across matches", async () => {
  assert.deepEqual(seqs((await get("/demo/balls")).data.balls), [3, 4]);
  assert.deepEqual(seqs((await get("/demo/balls?since=1")).data.balls), [2, 3, 4]);
  assert.deepEqual(seqs((await get("/demo/balls?since=4")).data.balls), []);
  assert.equal((await get("/demo/balls?since=abc")).status, 400);
  assert.equal((await get("/other/balls")).status, 404);
});

test("a reconnecting fan gets missed balls, then live ones, once each", async () => {
  const socket = new WebSocket(`ws://${host}/ws?matchId=demo&since=1`);
  const received = [];
  const done = new Promise((resolve, reject) => {
    socket.on("error", reject);
    socket.on("message", (data) => {
      const message = JSON.parse(data);
      if (message.type !== "ball") return;
      received.push(message.seq);
      if (message.seq === 5) resolve();
    });
  });
  await new Promise((resolve) => socket.on("open", resolve));

  // Published while the history is still being read
  const saved = await Ball.findOne({ seq: 4 });
  hub.publish(saved, match);
  const live = await Ball.create(makeBall(5, "now"));
  hub.publish(live, match);
  await done;
  socket.close();

  assert.deepEqual(received, [2, 3, 4, 5]);
});

test("refuses an unknown match", async () => {
  const socket = new WebSocket(`ws://${host}/ws?matchId=other`);
  const code = await new Promise((resolve) => socket.on("close", resolve));
  assert.equal(code, 1008);
});

test("ask needs a login and returns { answer }", async () => {
  const realFetch = globalThis.fetch;
  process.env.ASK_API_KEY = "test-key";
  globalThis.fetch = async (url, options) => {
    if (!String(url).includes("generativelanguage")) {
      return realFetch(url, options);
    }
    const reply = { answerable: true, answer: "A is batting." };
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
    });
  };
  const token = jwt.sign(
    { userId: "u1", role: "fan" },
    process.env.JWT_SECRET,
  );
  const ask = async (body, auth) => {
    const res = await fetch(`http://${host}/api/matches/demo/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  const auth = { Authorization: `Bearer ${token}` };

  try {
    assert.equal((await ask({ question: "Who?" })).status, 401);
    assert.equal((await ask({}, auth)).status, 400);
    const { status, data } = await ask({ question: "Who?" }, auth);
    assert.equal(status, 200);
    assert.deepEqual(data, { answer: "A is batting." });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("only an admin can pause and resume the simulator", async () => {
  const simulate = async (role, body) => {
    const token = jwt.sign({ userId: "u1", role }, process.env.JWT_SECRET);
    const res = await fetch(`http://${host}/api/matches/demo/simulate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(role && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };

  assert.equal((await simulate(null)).status, 401);
  assert.equal((await simulate("fan", { action: "pause" })).status, 403);
  assert.equal((await simulate("admin", { action: "stop" })).status, 400);
  const paused = await simulate("admin", { action: "pause" });
  assert.equal(paused.data.data.paused, true);
  assert.ok(paused.data.data.resumesAt);
  // No body resumes
  const resumed = await simulate("admin");
  assert.equal(resumed.status, 200);
  assert.equal(resumed.data.data.paused, false);
});
