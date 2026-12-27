import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import app from "../src/app.js";
import { verifyAdmin } from "../src/middleware/auth.middleware.js";
import User from "../src/models/User.model.js";

// Needs MONGO_URI and JWT_SECRET. Uses its own database and drops it.
const DB_NAME = "krikbuzz_test_auth";
const account = { name: "Fan", email: "fan@example.com", password: "password1" };
let server;
let baseUrl;

before(async () => {
  dotenv.config({
    path: fileURLToPath(new URL("../.env", import.meta.url)),
    quiet: true,
  });
  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  assert.equal(mongoose.connection.name, DB_NAME);
  await mongoose.connection.dropDatabase();
  await User.init();
  server = app.listen(0);
  baseUrl = `http://localhost:${server.address().port}/api/auth`;
});

after(async () => {
  server?.close();
  if (mongoose.connection.name === DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

const call = async (path, { body, token, cookie } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}/${path}`, {
    method: path === "me" ? "GET" : "POST",
    headers,
    body: body && JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, data: await res.json() };
};

test("signup returns a token and a fan, never the password", async () => {
  const { status, data } = await call("signup", {
    body: { ...account, role: "admin" },
  });

  assert.equal(status, 201);
  assert.ok(data.token);
  assert.equal(data.user.email, account.email);
  assert.equal(data.user.role, "fan");
  assert.equal("password" in data.user, false);
});

test("signup rejects a repeated email and bad input", async () => {
  assert.equal((await call("signup", { body: account })).status, 409);
  for (const body of [
    {},
    { ...account, email: "not-an-email" },
    { ...account, email: "new@example.com", password: "short" },
  ]) {
    assert.equal((await call("signup", { body })).status, 400);
  }
});

test("login works with the right password only", async () => {
  const { status, data } = await call("login", { body: account });
  assert.equal(status, 200);
  assert.ok(data.token);
  assert.equal("password" in data.user, false);

  for (const body of [
    { ...account, password: "wrong-password" },
    { ...account, email: "nobody@example.com" },
  ]) {
    assert.equal((await call("login", { body })).status, 401);
  }
  const injected = { email: { $ne: null }, password: account.password };
  assert.equal((await call("login", { body: injected })).status, 400);
});

test("me and logout accept a Bearer token or the cookie", async () => {
  const login = await call("login", { body: account });
  const cookie = login.headers.get("set-cookie").split(";")[0];

  for (const auth of [{ token: login.data.token }, { cookie }]) {
    const { status, data } = await call("me", auth);
    assert.equal(status, 200);
    assert.equal(data.data.user.email, account.email);
  }
  assert.equal((await call("me")).status, 401);
  const forged = jwt.sign({ role: "admin" }, "wrong-secret");
  assert.equal((await call("me", { token: forged })).status, 401);
  assert.equal((await call("logout", { cookie })).status, 200);
});

test("only an admin passes verifyAdmin", () => {
  const check = (role) => {
    let error;
    verifyAdmin({ user: { role } }, {}, (e) => (error = e));
    return error?.statusCode ?? 200;
  };

  assert.equal(check("fan"), 403);
  assert.equal(check("admin"), 200);
});
