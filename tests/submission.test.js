import assert from "node:assert/strict";
import test from "node:test";
import submissionCreated from "../netlify/functions/submission-created.mjs";

function formRequest(data, formName = "send-to-skylar") {
  return new Request("http://localhost/submission-created", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ payload: { form_name: formName, data } }),
  });
}

test("sends the building email with both csv attachments", async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200 };
  };
  process.env.RESEND_API_KEY = "test-key";
  process.env.SSBP_NOTIFY_TO = "notify@example.com";
  try {
    const response = await submissionCreated(formRequest({
      "location-name": "North Yard",
      "location-code": "NORTH1",
      "contact-name": "Ada",
      contact: "ada@example.com",
      "job-notes": "north bay",
      summary: "24 ft x 65 ft",
      profile: "rib",
      "roof-profile": "rib",
      "wall-profile": "batten",
      "roof-finish": "smooth",
      "wall-finish": "crinkle",
      "trim-finish": "smooth",
      "roof-color": "Ivy Green",
      "wall-color": "Tan",
      "trim-color": "Black",
      doors: "open",
      "door-list": "HM:left",
      "pitch-note": "Manufacturer recommends 3:12 minimum for this panel.",
      "structure-csv": "section,name\nframe,post",
      "sheeting-csv": "section,name\npanel,roof",
    }));
    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.equal(calls[0].init.headers.Authorization, "Bearer test-key");
    const sent = JSON.parse(calls[0].init.body);
    assert.equal(sent.from, "SSBuildPro <onboarding@resend.dev>");
    assert.deepEqual(sent.to, ["notify@example.com"]);
    assert.equal(sent.subject, "New building from North Yard (NORTH1)");
    assert.match(sent.html, /Ivy Green/);
    assert.match(sent.html, /batten/);
    assert.match(sent.html, /HM:left/);
    assert.match(sent.html, /Ada/);
    assert.equal(sent.attachments[0].filename, "structure.csv");
    assert.equal(sent.attachments[1].filename, "sheeting-trim.csv");
    assert.equal(Buffer.from(sent.attachments[0].content, "base64").toString(), "section,name\nframe,post");
    assert.equal(Buffer.from(sent.attachments[1].content, "base64").toString(), "section,name\npanel,roof");
  } finally {
    globalThis.fetch = original;
    delete process.env.RESEND_API_KEY;
    delete process.env.SSBP_NOTIFY_TO;
  }
});

test("missing email settings return 200 and do not call the provider", async () => {
  let called = false;
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    called = true;
    return { ok: true, status: 200 };
  };
  delete process.env.RESEND_API_KEY;
  delete process.env.SSBP_NOTIFY_TO;
  try {
    const response = await submissionCreated(formRequest({ "location-name": "Yard" }));
    assert.equal(response.status, 200);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
  }
});

test("a provider failure still returns 200", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("down");
  };
  process.env.RESEND_API_KEY = "test-key";
  process.env.SSBP_NOTIFY_TO = "notify@example.com";
  try {
    const response = await submissionCreated(formRequest({ "location-name": "Yard", "location-code": "YARD01" }));
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = original;
    delete process.env.RESEND_API_KEY;
    delete process.env.SSBP_NOTIFY_TO;
  }
});
