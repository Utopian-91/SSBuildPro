/**
 * Location-code gate for the hosted site. Secrets are passed in by the caller.
 * Nothing in this file is a real location code.
 */

export const COOKIE_NAME = "ssbp_auth";
export const COOKIE_MESSAGE = "ssbuildpro-location";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
export const WRONG_DELAY_MS = 1000;
export const FORM_NAME = "send-to-skylar";
export const LOCKOUT_AFTER = 5;
export const LOCKOUT_MS = 60 * 1000;
const FIELD_LIMIT = 8000;

const failures = new Map();

export function parseUsers(raw) {
  const users = [];
  const seen = new Set();
  if (raw == null) return users;
  for (const part of String(raw).split(";")) {
    const piece = part.trim();
    if (!piece) continue;
    const eq = piece.indexOf("=");
    if (eq <= 0) continue;
    const code = piece.slice(0, eq).trim();
    const name = piece.slice(eq + 1).trim();
    if (!/^[A-Za-z0-9]{5,6}$/.test(code) || !name) continue;
    const key = code.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    users.push({ code: key, name });
  }
  return users;
}

export function signingSecret(cookieKey, usersRaw) {
  const explicit = cookieKey == null ? "" : String(cookieKey);
  if (explicit.trim() !== "") return explicit;
  return usersRaw == null ? "" : String(usersRaw);
}

export function timingSafeEqual(a, b) {
  const left = new TextEncoder().encode(String(a));
  const right = new TextEncoder().encode(String(b));
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

function hex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function signCode(code, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${COOKIE_MESSAGE}:${String(code).toUpperCase()}`),
  );
  return hex(mac);
}

export async function tokenFor(code, secret) {
  const key = String(code).trim().toUpperCase();
  return `${key}.${await signCode(key, secret)}`;
}

export function readCookie(header, name = COOKIE_NAME) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const item = part.trim();
    const split = item.indexOf("=");
    if (split === -1) continue;
    if (item.slice(0, split) === name) return decodeURIComponent(item.slice(split + 1));
  }
  return "";
}

export function cookieHeader(value) {
  return `${COOKIE_NAME}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${COOKIE_MAX_AGE}`;
}

export function clearCookieHeader() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function userFromToken(token, users, secret) {
  const split = String(token || "").indexOf(".");
  if (split <= 0 || !secret) return null;
  const code = token.slice(0, split).toUpperCase();
  const sig = token.slice(split + 1);
  const expected = await signCode(code, secret);
  if (!timingSafeEqual(sig, expected)) return null;
  return users.find((user) => user.code === code) || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function lockedFor(store, ip, now) {
  const rec = store.get(ip);
  if (!rec || rec.until <= now) return 0;
  return rec.until - now;
}

function noteFailure(store, ip, now, lockoutAfter, lockoutMs) {
  const rec = store.get(ip) || { count: 0, until: 0 };
  rec.count += 1;
  if (rec.count >= lockoutAfter) {
    const steps = Math.min(rec.count - lockoutAfter + 1, 15);
    rec.until = now + lockoutMs * steps;
  }
  store.set(ip, rec);
}

export function renderLoginPage({ configured, error, locked }) {
  const note = !configured
    ? "Site not configured"
    : locked
      ? "Too many tries. Wait a minute."
      : error
        ? "Wrong location code."
        : "Enter your location code to continue.";
  const form = configured && !locked
    ? `<form method="post" action="/__unlock">
        <label for="code">Location code</label>
        <input id="code" name="code" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" required />
        <button type="submit">Sign in</button>
      </form>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#101820" />
  <title>SSBuildPro</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100dvh; display: grid; place-items: center;
      background: #101820; color: #f4f7fb;
      font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    main {
      width: min(420px, calc(100% - 32px));
      background: rgba(15, 23, 32, 0.96);
      border: 1px solid rgba(168, 184, 200, 0.22);
      border-left: 4px solid #2f8eae;
      border-radius: 16px; padding: 28px 22px;
    }
    h1 { margin: 0; font-size: 22px; }
    p { color: #9aa8b8; line-height: 1.4; }
    .error { color: #fde68a; }
    label { display: block; font-size: 13px; margin-bottom: 6px; }
    input, button {
      width: 100%; min-height: 44px; font: inherit; font-size: 16px; border-radius: 10px;
    }
    input {
      padding: 0 12px; border: 1px solid rgba(168, 184, 200, 0.35);
      background: #0e1620; color: #f4f7fb;
    }
    button {
      margin-top: 12px; border: 0; font-weight: 700; color: white; cursor: pointer;
      background: linear-gradient(135deg, #2f8eae, #1d6a85);
    }
  </style>
</head>
<body>
  <main>
    <h1>SSBuildPro</h1>
    <p class="${!configured || error || locked ? "error" : ""}">${note}</p>
    ${form}
  </main>
</body>
</html>`;
}

function pageResponse({ configured, error, locked, status }) {
  return new Response(renderLoginPage({ configured, error, locked }), {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    },
  });
}

function fitField(value) {
  const text = String(value ?? "");
  if (text.length <= FIELD_LIMIT) return text;
  return `${text.slice(0, FIELD_LIMIT)}\n[truncated]`;
}

async function formParams(request) {
  const data = await request.formData();
  const params = new URLSearchParams();
  for (const [key, value] of data.entries()) {
    if (typeof value === "string") params.append(key, fitField(value));
  }
  return params;
}

export async function handleRequest(request, options) {
  const {
    getUsersRaw,
    getCookieKey,
    next,
    clientIp = "",
    wrongDelayMs = WRONG_DELAY_MS,
    lockoutAfter = LOCKOUT_AFTER,
    lockoutMs = LOCKOUT_MS,
    failureStore = failures,
    now = () => Date.now(),
  } = options;
  const usersRaw = getUsersRaw();
  const users = parseUsers(usersRaw);
  const secret = signingSecret(getCookieKey ? getCookieKey() : "", usersRaw);
  const url = new URL(request.url);
  const ip = clientIp || "unknown";

  if (!users.length || !secret) {
    return pageResponse({ configured: false, error: false, locked: false, status: 503 });
  }

  if (url.pathname === "/__signout" && request.method === "POST") {
    return new Response(null, {
      status: 303,
      headers: {
        location: "/",
        "set-cookie": clearCookieHeader(),
        "cache-control": "no-store",
      },
    });
  }

  if (url.pathname === "/__unlock" && request.method === "POST") {
    const wait = lockedFor(failureStore, ip, now());
    if (wait > 0) {
      await sleep(wrongDelayMs);
      return pageResponse({ configured: true, error: false, locked: true, status: 429 });
    }
    const form = await request.formData();
    const submitted = String(form.get("code") ?? "").trim().toUpperCase();
    let user = null;
    for (const item of users) {
      if (timingSafeEqual(submitted, item.code)) user = item;
    }
    if (!user) {
      noteFailure(failureStore, ip, now(), lockoutAfter, lockoutMs);
      await sleep(wrongDelayMs);
      return pageResponse({ configured: true, error: true, locked: false, status: 401 });
    }
    failureStore.delete(ip);
    const token = await tokenFor(user.code, secret);
    return new Response(null, {
      status: 303,
      headers: {
        location: "/",
        "set-cookie": cookieHeader(token),
        "cache-control": "no-store",
      },
    });
  }

  if (request.method === "POST") {
    const params = await formParams(request);
    if (params.get("form-name") === FORM_NAME) {
      const sender = await userFromToken(readCookie(request.headers.get("cookie")), users, secret);
      if (!sender) {
        return pageResponse({ configured: true, error: false, locked: false, status: 401 });
      }
      params.set("location-code", sender.code);
      params.set("location-name", sender.name);
      const headers = new Headers(request.headers);
      headers.set("content-type", "application/x-www-form-urlencoded");
      headers.delete("content-length");
      const forwarded = new Request(request.url, { method: "POST", headers, body: params });
      return next(forwarded);
    }
  }

  const user = await userFromToken(readCookie(request.headers.get("cookie")), users, secret);
  if (url.pathname === "/__me") {
    if (!user) {
      return new Response(JSON.stringify({ error: "signed-out" }), {
        status: 401,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    return new Response(JSON.stringify({ code: user.code, name: user.name }), {
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }

  if (user) return next();
  return pageResponse({ configured: true, error: false, locked: false, status: 200 });
}
