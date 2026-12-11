import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  COOKIE_MAX_AGE,
  COOKIE_NAME,
  WRONG_DELAY_MS,
  configuredPasscode,
  cookieHeader,
  handleRequest,
  readCookie,
  signPasscode,
  timingSafeEqual,
} from "../netlify/lib/gate.js";

const root = join(import.meta.dirname, "..");

function unlockRequest(code, origin = "https://ssbuildpro.example") {
  return new Request(`${origin}/__unlock`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ passcode: code }),
  });
}

test("passcode comparison is exact and constant-time helper rejects mismatches", () => {
  assert.equal(timingSafeEqual("alpha", "alpha"), true);
  assert.equal(timingSafeEqual("alpha", "alpHa"), false);
  assert.equal(timingSafeEqual("alpha", "alphabet"), false);
  assert.equal(timingSafeEqual("", "x"), false);
});

test("cookie token changes when the passcode changes", async () => {
  const first = await signPasscode("correct horse");
  const again = await signPasscode("correct horse");
  const other = await signPasscode("other horse");
  assert.equal(first, again);
  assert.notEqual(first, other);
  assert.equal(first.length, 64);
  const header = cookieHeader(first);
  assert.match(header, new RegExp(`^${COOKIE_NAME}=${first};`));
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=Lax/);
  assert.match(header, new RegExp(`Max-Age=${COOKIE_MAX_AGE}`));
  assert.equal(COOKIE_MAX_AGE, 60 * 60 * 24 * 30);
  assert.equal(readCookie(header), first);
});

test("wrong passcode is rejected and does not set a cookie", async () => {
  let passed = false;
  const started = Date.now();
  const response = await handleRequest(unlockRequest("nope"), {
    getPasscode: () => "right-code",
    next: () => {
      passed = true;
      return new Response("app");
    },
    wrongDelayMs: 20,
  });
  const body = await response.text();
  assert.equal(passed, false);
  assert.equal(response.status, 401);
  assert.match(body, /Wrong passcode/);
  assert.equal(body.includes("nope"), false);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.ok(Date.now() - started >= 20);
  assert.equal(WRONG_DELAY_MS, 1000);
});

test("default wrong-code delay is about one second", async () => {
  const started = Date.now();
  const response = await handleRequest(unlockRequest("nope"), {
    getPasscode: () => "right-code",
    next: () => new Response("app"),
  });
  assert.equal(response.status, 401);
  assert.ok(Date.now() - started >= 900);
});

test("right passcode unlocks, and the cookie keeps working", async () => {
  const secret = "right-code";
  let served = 0;
  const unlocked = await handleRequest(unlockRequest(secret), {
    getPasscode: () => secret,
    next: () => new Response("app"),
    wrongDelayMs: 5,
  });
  assert.equal(unlocked.status, 303);
  assert.equal(unlocked.headers.get("location"), "/");
  const setCookie = unlocked.headers.get("set-cookie");
  const token = readCookie(setCookie);
  assert.equal(token, await signPasscode(secret));

  const app = await handleRequest(new Request("https://ssbuildpro.example/icons/icon-192.png", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), {
    getPasscode: () => secret,
    next: () => {
      served += 1;
      return new Response("icon");
    },
  });
  assert.equal(served, 1);
  assert.equal(await app.text(), "icon");

  const stale = await handleRequest(new Request("https://ssbuildpro.example/", {
    headers: { cookie: `${COOKIE_NAME}=${token}` },
  }), {
    getPasscode: () => "a-new-passcode",
    next: () => {
      served += 1;
      return new Response("app");
    },
  });
  assert.equal(served, 1);
  assert.match(await stale.text(), /Enter the site passcode/);
});

test("missing passcode fails closed and never serves the app", async () => {
  for (const value of [undefined, null, "", "   "]) {
    let served = false;
    const response = await handleRequest(new Request("https://ssbuildpro.example/"), {
      getPasscode: () => value,
      next: () => {
        served = true;
        return new Response("app");
      },
    });
    assert.equal(served, false);
    assert.equal(response.status, 503);
    assert.match(await response.text(), /Site not configured/);
    assert.equal(configuredPasscode(value), "");
  }
  const posted = await handleRequest(unlockRequest("anything"), {
    getPasscode: () => undefined,
    next: () => new Response("app"),
  });
  assert.equal(posted.status, 503);
  assert.equal(posted.headers.get("set-cookie"), null);
});

test("passcode page has no external URLs and the repo has no secret", () => {
  const edge = readFileSync(join(root, "netlify/edge-functions/passcode.ts"), "utf8");
  const gate = readFileSync(join(root, "netlify/lib/gate.js"), "utf8");
  const toml = readFileSync(join(root, "netlify.toml"), "utf8");
  assert.match(edge, /Netlify\.env\.get\(\s*"SSBP_PASSCODE"\s*\)/);
  assert.match(edge, /path:\s*"\/\*"/);
  assert.match(edge, /from\s+"\.\.\/lib\/gate\.js"/);
  assert.match(toml, /command\s*=\s*"npm run build"/);
  assert.match(toml, /publish\s*=\s*"site"/);
  assert.match(toml, /edge_functions\s*=\s*"netlify\/edge-functions"/);
  assert.doesNotMatch(toml, /\[edge_functions\]/);
  assert.doesNotMatch(toml, /SSBP_PASSCODE\s*=/);
  assert.doesNotMatch(`${edge}\n${gate}\n${toml}`, /SSBP_PASSCODE\s*=\s*["']/);
  assert.doesNotMatch(gate, /https?:\/\//);
});