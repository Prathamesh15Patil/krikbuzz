import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { generateJson } from "../src/services/gemini.js";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

// Answers each call with the next status, and records which model was asked
const fakeGemini = (...statuses) => {
  const models = [];
  globalThis.fetch = async (url) => {
    models.push(url.match(/models\/(.+):/)[1]);
    const status = statuses[models.length - 1];
    const body = { candidates: [{ content: { parts: [{ text: "{}" }] } }] };
    return new Response(JSON.stringify(body), { status });
  };
  return models;
};

const call = () => generateJson({ apiKey: "key", timeoutMs: 1000 });

test("uses the backup model when the first is out of quota or busy", async () => {
  for (const status of [429, 503]) {
    const models = fakeGemini(status, 200);
    assert.deepEqual(await call(), {});
    assert.equal(models.length, 2);
    assert.equal(models[1], "gemini-3.1-flash-lite");
  }
});

test("reports the failure when the backup is used up too", async () => {
  fakeGemini(429, 429);
  await assert.rejects(call, { status: 429 });
});

test("does not try the backup for other errors", async () => {
  const models = fakeGemini(400);
  await assert.rejects(call, { status: 400 });
  assert.equal(models.length, 1);
});
