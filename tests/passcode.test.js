import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  COOKIE_MAX_AGE,
  COOKIE_NAME,
  FORM_NAME,
  LOCKOUT_AFTER,
  WRONG_DELAY_MS,
  handleRequest,
  parseUsers,
  readCookie,
  signingSecret,
  tokenFor,
  userFromToken,
} from "../netlify/lib/gate.js";

const root = join(import.meta.dirname, "..");
const USERS = "shop1=North Yard; Yard2=South Yard;nope=;bad=X";

function login(code) {
  return new Request("https://ssbuildpro.example/__unlock", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code }),
  });
}

function gateOptions(extra = {}) {
  return {
    getUsersRaw: () => USERS,
    getCookieKey: () => "test-key",
    next: () => new Response("app"),
    wrongDelayMs: 5,
    failureStore: new Map(),
    clientIp: "203.0.113.5",
    ...extra,
  };
}

test("location codes parse, trim, and ignore bad entries", () => {
  const users = parseUsers("  shop1 = North Yard ;YARD2=South Yard;nope=;ab=CD; ");
  assert.deepEqual(users, [
    { code: "SHOP1", name: "North Yard" },
    { code: "YARD2", name: "South Yard" },
  ]);
  assert.deepEqual(parseUsers(""), []);
  assert.deepEqual(parseUsers(undefined), []);
});

test("location codes match case-insensitively", async () => {
  const secret = signingSecret("test-key", USERS);
  const lower = await handleRequest(login("shop1"), gateOptions());
  const upper = await handleRequest(login("SHOP1"), gateOptions());
  assert.equal(lower.status, 303);
  assert.equal(upper.status, 303);
  assert.equal(readCookie(lower.headers.get("set-cookie")), await tokenFor("SHOP1", secret));
  assert.equal(readCookie(upper.headers.get("set-cookie")), readCookie(lower.headers.get("set-cookie")));
  assert.match(lower.headers.get("set-cookie"), /HttpOnly/);
  assert.match(lower.headers.get("set-cookie"), /Secure/);
  assert.match(lower.headers.get("set-cookie"), /SameSite=Lax/);
  assert.match(lower.headers.get("set-cookie"), new RegExp(`Max-Age=${COOKIE_MAX_AGE}`));
});

test("wrong location code is rejected after a delay", async () => {
  let served = false;
  const started = Date.now();
  const response = await handleRequest(login("zzzzz"), gateOptions({
    next: () => {
      served = true;
      return new Response("app");
    },
  }));
  assert.equal(served, false);
  assert.equal(response.status, 401);
  assert.match(await response.text(), /Wrong location code/);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.ok(Date.now() - started >= 5);
  assert.equal(WRONG_DELAY_MS, 1000);
  assert.equal(LOCKOUT_AFTER, 5);
});

test("repeated failures lock the address out", async () => {
  const store = new Map();
  const options = gateOptions({ failureStore: store, lockoutAfter: 3, lockoutMs: 1000, wrongDelayMs: 1 });
  for (let i = 0; i < 3; i++) {
    assert.equal((await handleRequest(login("nope1"), options)).status, 401);
  }
  const locked = await handleRequest(login("SHOP1"), options);
  assert.equal(locked.status, 429);
  assert.match(await locked.text(), /Too many tries/);
  assert.equal(locked.headers.get("set-cookie"), null);
});

test("a removed location code is locked out on the next request", async () => {
  const secret = signingSecret("test-key", USERS);
  const token = await tokenFor("SHOP1", secret);
  let served = 0;
  const response = await handleRequest(new Request("https://ssbuildpro.example/", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), gateOptions({
    getUsersRaw: () => "YARD2=South Yard",
    next: () => {
      served += 1;
      return new Response("app");
    },
  }));
  assert.equal(served, 0);
  assert.match(await response.text(), /location code/i);
  assert.equal(await userFromToken(token, parseUsers("YARD2=South Yard"), secret), null);
});

test("editing the user list signs cookies out when no separate key is set", async () => {
  const token = await tokenFor("SHOP1", signingSecret("", USERS));
  let served = 0;
  const response = await handleRequest(new Request("https://ssbuildpro.example/__me", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), gateOptions({
    getCookieKey: () => "",
    getUsersRaw: () => "SHOP1=North Yard;NEW99=New Shop",
    next: () => {
      served += 1;
      return new Response("app");
    },
  }));
  assert.equal(served, 0);
  assert.equal(response.status, 401);
});

test("signed-in cookie serves the app and /__me", async () => {
  const secret = signingSecret("test-key", USERS);
  const token = await tokenFor("yard2", secret);
  let served = 0;
  const app = await handleRequest(new Request("https://ssbuildpro.example/icons/icon-192.png", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), gateOptions({
    next: () => {
      served += 1;
      return new Response("icon");
    },
  }));
  assert.equal(await app.text(), "icon");
  const me = await handleRequest(new Request("https://ssbuildpro.example/__me", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), gateOptions());
  assert.deepEqual(await me.json(), { code: "YARD2", name: "South Yard" });
  assert.equal(served, 1);
});

test("form post overwrites a spoofed location with the cookie location", async () => {
  const secret = signingSecret("test-key", USERS);
  const token = await tokenFor("SHOP1", secret);
  let forwarded = null;
  const response = await handleRequest(new Request("https://ssbuildpro.example/", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: `${COOKIE_NAME}=${token}`,
    },
    body: new URLSearchParams({
      "form-name": FORM_NAME,
      "location-code": "YARD2",
      "location-name": "South Yard",
      "contact-name": "Ada",
    }),
  }), gateOptions({
    next: (req) => {
      forwarded = req;
      return new Response("ok", { status: 200 });
    },
  }));
  assert.equal(response.status, 200);
  const body = new URLSearchParams(await forwarded.text());
  assert.equal(body.get("location-code"), "SHOP1");
  assert.equal(body.get("location-name"), "North Yard");
  assert.equal(body.get("contact-name"), "Ada");
});

test("a form post without a cookie is not forwarded", async () => {
  let served = false;
  const response = await handleRequest(new Request("https://ssbuildpro.example/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ "form-name": FORM_NAME, "location-code": "SHOP1" }),
  }), gateOptions({
    next: () => {
      served = true;
      return new Response("ok");
    },
  }));
  assert.equal(served, false);
  assert.equal(response.status, 401);
});

test("missing location list fails closed", async () => {
  for (const value of [undefined, "", "   ", "bad=X"]) {
    let served = false;
    const response = await handleRequest(new Request("https://ssbuildpro.example/"), gateOptions({
      getUsersRaw: () => value,
      next: () => {
        served = true;
        return new Response("app");
      },
    }));
    assert.equal(served, false);
    assert.equal(response.status, 503);
    assert.match(await response.text(), /Site not configured/);
  }
});

test("hosted gate has no secret and no shared passcode setting", () => {
  const edge = readFileSync(join(root, "netlify/edge-functions/passcode.ts"), "utf8");
  const gate = readFileSync(join(root, "netlify/lib/gate.js"), "utf8");
  const toml = readFileSync(join(root, "netlify.toml"), "utf8");
  assert.match(edge, /Netlify\.env\.get\(\s*"SSBP_USERS"\s*\)/);
  assert.match(edge, /Netlify\.env\.get\(\s*"SSBP_COOKIE_KEY"\s*\)/);
  assert.match(edge, /from\s+"\.\.\/lib\/gate\.js"/);
  assert.doesNotMatch(edge, /SSBP_PASSCODE/);
  assert.doesNotMatch(gate, /SSBP_PASSCODE/);
  assert.doesNotMatch(`${edge}\n${gate}\n${toml}`, /SSBP_USERS\s*=\s*["']/);
  assert.doesNotMatch(gate, /https?:\/\//);
  assert.match(toml, /edge_functions\s*=\s*"netlify\/edge-functions"/);
});
