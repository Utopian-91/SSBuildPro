/**
 * Passcode gate for the hosted site. The secret is passed in by the caller.
 * Nothing in this file is a passcode.
 */

export const COOKIE_NAME = "ssbp_auth";
export const COOKIE_MESSAGE = "ssbuildpro-unlock";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
export const WRONG_DELAY_MS = 1000;

export function configuredPasscode(value) {
  if (value == null) return "";
  const text = String(value);
  return text.trim() === "" ? "" : text;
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

export async function signPasscode(passcode) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passcode),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(COOKIE_MESSAGE),
  );
  return hex(mac);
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function renderPasscodePage({ configured, error }) {
  const note = configured
    ? (error ? "Wrong passcode." : "Enter the site passcode to continue.")
    : "Site not configured";
  const form = configured
    ? `<form method="post" action="/__unlock">
        <label for="passcode">Passcode</label>
        <input id="passcode" name="passcode" type="password" autocomplete="current-password" required />
        <button type="submit">Unlock</button>
      </form>`
    : "";
  const html = `<!DOCTYPE html>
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
    <p class="${error || !configured ? "error" : ""}">${note}</p>
    ${form}
  </main>
</body>
</html>`;
  return html;
}

function pageResponse({ configured, error, status }) {
  return new Response(renderPasscodePage({ configured, error }), {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    },
  });
}

export async function handleRequest(request, { getPasscode, next, wrongDelayMs = WRONG_DELAY_MS }) {
  const passcode = configuredPasscode(getPasscode());
  const url = new URL(request.url);
  if (!passcode) {
    return pageResponse({ configured: false, error: false, status: 503 });
  }

  if (url.pathname === "/__unlock" && request.method === "POST") {
    const form = await request.formData();
    const submitted = String(form.get("passcode") ?? "");
    if (!timingSafeEqual(submitted, passcode)) {
      await sleep(wrongDelayMs);
      return pageResponse({ configured: true, error: true, status: 401 });
    }
    const token = await signPasscode(passcode);
    return new Response(null, {
      status: 303,
      headers: {
        location: "/",
        "set-cookie": cookieHeader(token),
        "cache-control": "no-store",
      },
    });
  }

  const token = readCookie(request.headers.get("cookie"));
  const expected = await signPasscode(passcode);
  if (token && timingSafeEqual(token, expected)) {
    return next();
  }
  const error = url.searchParams.get("error") === "1";
  return pageResponse({ configured: true, error, status: error ? 401 : 200 });
}
