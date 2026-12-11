/**
 * Netlify form event. Emails a send-to-skylar submission when the
 * provider key and recipient are configured. A missing setting or a
 * provider error must not fail the submission.
 */

export default async function submissionCreated(request) {
  try {
    await sendSubmission(request);
  } catch (error) {
    console.warn("Submission email skipped.", error && error.message ? error.message : error);
  }
  return new Response(null, { status: 200 });
}

async function sendSubmission(request) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.SSBP_NOTIFY_TO;
  if (!key || !to) {
    console.warn("RESEND_API_KEY or SSBP_NOTIFY_TO is not set; submission saved without email.");
    return;
  }
  const payload = await readPayload(request);
  const form = payload.payload || payload;
  if (form.form_name && form.form_name !== "send-to-skylar") return;
  const data = form.data || {};
  const location = text(data["location-name"]) || "Unknown location";
  const code = text(data["location-code"]) || "no code";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "SSBuildPro <onboarding@resend.dev>",
      to: [to],
      subject: `New building from ${location} (${code})`,
      html: messageHtml(data, location, code),
      attachments: [
        { filename: "structure.csv", content: encode(data["structure-csv"]) },
        { filename: "sheeting-trim.csv", content: encode(data["sheeting-csv"]) },
      ],
    }),
  });
  if (!response.ok) console.warn("Submission email was not accepted.", response.status);
}

async function readPayload(request) {
  if (request && typeof request.json === "function") return request.json();
  const body = request && request.body;
  if (typeof body === "string") return JSON.parse(body || "{}");
  return body || {};
}

function messageHtml(data, location, code) {
  const rows = [
    ["Location", `${location} (${code})`],
    ["Contact", `${text(data["contact-name"])} · ${text(data.contact)}`],
    ["Notes", text(data["job-notes"])],
    ["Building", text(data.summary)],
    ["Roof panel", `${text(data["roof-profile"] || data.profile)} · ${text(data["roof-finish"])} · ${text(data["roof-color"])}`],
    ["Wall panel", `${text(data["wall-profile"])} · ${text(data["wall-finish"])} · ${text(data["wall-color"])}`],
    ["Trim", `${text(data["trim-finish"])} · ${text(data["trim-color"])}`],
    ["Doors", text(data["door-list"]) || text(data.doors)],
    ["Pitch note", text(data["pitch-note"])],
  ];
  const body = rows.map(([label, value]) => `<p><strong>${escapeHtml(label)}.</strong> ${escapeHtml(value || "—")}</p>`).join("");
  return `<div>${body}</div>`;
}

function text(value) {
  return value == null ? "" : String(value);
}

function encode(value) {
  return Buffer.from(text(value), "utf8").toString("base64");
}

function escapeHtml(value) {
  return text(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
