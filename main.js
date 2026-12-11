import { APP, DEFAULTS, LIMITS, QUANTITY_NOTES } from "./specs.js";
import { formatFeet, rowsToCsv, rowsToText, sheetingRows, structureRows, summaryLine } from "./takeoff.js";
import { SHEETS, buildAllSheets, buildSheet, sheetToSvg } from "./drawings.js";
import { toDxf } from "./dxf.js";
import { DOORS, GAUGE_26_NOTE, PROFILES, RIB_PITCH_NOTE, colorsFor } from "./src/catalog.js";
import { createViewer } from "./viewer.js";

const params = new URLSearchParams(location.search);
const state = {
  widthFt: clamp(numberParam("width", DEFAULTS.widthFt), LIMITS.width),
  lengthFt: clamp(numberParam("length", DEFAULTS.lengthFt), LIMITS.length),
  eaveFt: clamp(numberParam("eave", DEFAULTS.eaveFt), LIMITS.eave),
  overhangFt: clamp(numberParam("overhang", DEFAULTS.overhangFt), LIMITS.overhang),
  pitchId: pitchParam(params.get("pitch")),
  roofProfileId: params.get("roofProfile") || (params.get("profile") === "seam" || params.get("profile") === "snap" ? "seam" : "rib"),
  wallProfileId: params.get("wallProfile") || "rib",
  roofFinish: params.get("roofFinish") === "crinkle" ? "crinkle" : "smooth",
  wallFinish: params.get("wallFinish") === "crinkle" ? "crinkle" : "smooth",
  trimFinish: "smooth",
  extraDoors: parseExtraDoors(params.get("extra")),
  doorWall: "left",
  roofColor: DEFAULTS.roofColor,
  wallColor: DEFAULTS.wallColor,
  trimColor: DEFAULTS.trimColor,
  colorTarget: "roof",
  filter: "all",
  xray: params.get("xray") === "1" || params.get("view") === "xray" || params.get("view") === "eave",
  doors: params.get("doors") === "1",
  gauge: gaugeParam(params.get("gauge")),
  mode: params.get("mode") === "2d" ? "2d" : "3d",
  sheetId: SHEETS.some((sheet) => sheet.id === params.get("sheet")) ? params.get("sheet") : "plan",
};

const viewer = createViewer(document.getElementById("viewport"));
const modal = document.getElementById("cutlist-modal");

window.addEventListener("error", (event) => {
  const el = document.getElementById("boot-error");
  el.hidden = false;
  el.textContent = event.message || "The viewer failed to start.";
});

bindSlider("ctrl-width", "widthFt", (v) => `${trimNum(v)}'`);
bindSlider("ctrl-length", "lengthFt", (v) => `${trimNum(v)}'`);
bindSlider("ctrl-height", "eaveFt", (v) => formatFeet(v));
bindSlider("ctrl-overhang", "overhangFt", (v) => `${v.toFixed(1)}'`);

document.querySelectorAll("[data-pitch]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.pitchId = btn.dataset.pitch;
    syncPitchButtons();
    refresh();
  });
});
document.querySelectorAll("#gauge-group [data-gauge]").forEach((btn) => {
  btn.addEventListener("click", () => setGauge(Number(btn.dataset.gauge)));
});
buildProfilePickers();
buildDoorPicker();
document.querySelectorAll(".swatch-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.colorTarget = btn.dataset.target;
    document.querySelectorAll(".swatch-tab").forEach((b) => b.classList.toggle("active", b === btn));
    renderSwatches();
  });
});

document.getElementById("ctrl-xray").addEventListener("change", (event) => {
  state.xray = event.target.checked;
  viewer.setXray(state.xray);
});
document.getElementById("ctrl-doors").addEventListener("change", (event) => {
  state.doors = event.target.checked;
  viewer.setDoors(state.doors);
});

document.querySelectorAll("[data-cam]").forEach((btn) => {
  btn.addEventListener("click", () => applyView(btn.dataset.cam));
});

document.getElementById("open-cutlist").addEventListener("click", openCutList);
document.getElementById("open-cutlist-mobile").addEventListener("click", openCutList);
document.getElementById("close-cutlist").addEventListener("click", closeCutList);
modal.addEventListener("click", (event) => {
  if (event.target === modal) closeCutList();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (modal.classList.contains("open")) closeCutList();
  }
});
document.getElementById("mode-3d").addEventListener("click", () => setMode("3d"));
document.getElementById("mode-2d").addEventListener("click", () => setMode("2d"));
document.getElementById("dl-svg").addEventListener("click", () => {
  const sheet = currentSheet();
  if (!sheet) return;
  downloadBlob(new Blob([sheetToSvg(sheet)], { type: "image/svg+xml" }), `${fileBase(sheet)}.svg`);
});
document.getElementById("dl-dxf").addEventListener("click", () => {
  const sheet = currentSheet();
  if (!sheet) return;
  downloadBlob(new Blob([toDxf(sheet.entities)], { type: "application/dxf" }), `${fileBase(sheet)}.dxf`);
});
document.getElementById("dl-pdf").addEventListener("click", () => downloadPdf());

syncControls();
renderSwatches();
buildSheetTabs();
bindSettingsSheet();
bindSheetZoom();
refresh();
applyView(params.get("view") || "iso", { keepXray: params.get("xray") === "1" });
setMode(state.mode);
if (params.get("cutlist") === "1") openCutList();
registerHostedWorker();
bindSendToSkylar();
window.__ssReady = true;
window.__exportPdf = downloadPdf;

function refresh() {
  const building = viewer.rebuild(currentInput());
  viewer.setXray(state.xray);
  viewer.setDoors(state.doors);
  paintHud(building);
  if (modal.classList.contains("open")) renderCutList();
}

function currentInput() {
  return {
    widthFt: state.widthFt,
    lengthFt: state.lengthFt,
    eaveFt: state.eaveFt,
    overhangFt: state.overhangFt,
    pitchId: state.pitchId,
    profileId: state.roofProfileId,
    roofProfileId: state.roofProfileId,
    wallProfileId: state.wallProfileId,
    roofFinish: state.roofFinish,
    wallFinish: state.wallFinish,
    trimFinish: state.trimFinish,
    gauge: state.gauge,
    roofColor: state.roofColor,
    wallColor: state.wallColor,
    trimColor: state.trimColor,
    extraOpenings: state.extraDoors,
  };
}

function paintHud(building) {
  const footprint = `${trimNum(building.widthFt)}' × ${trimNum(building.lengthFt)}'`;
  document.getElementById("hud-footprint").textContent = footprint;
  document.getElementById("sheet-footprint").textContent = footprint;
  document.getElementById("sheet-takeoff").textContent =
    `${Math.round(building.areas.roofFt).toLocaleString()} sq ft roof · ${building.bays} bays · peak ${formatFeet(building.peakFt)}`;
  document.getElementById("hud-roof").textContent = `${Math.round(building.areas.roofFt).toLocaleString()} sq ft`;
  document.getElementById("hud-wall").textContent = `${Math.round(building.areas.netWallFt).toLocaleString()} sq ft`;
  document.getElementById("hud-bays").textContent =
    `${building.bays} bays · ${formatFeet(building.baySpacingFt)}`;
  document.getElementById("hud-peak").textContent = formatFeet(building.peakFt);
  document.getElementById("pitch-readout").textContent =
    `Eave ${formatFeet(building.eaveFt)} · straight column ${formatFeet(building.straightFt)} · peak ${formatFeet(building.peakFt)}`;
  const pitchNote = document.getElementById("pitch-panel-note");
  pitchNote.hidden = !building.pitchNote;
  pitchNote.textContent = building.pitchNote || "";
  const gaugeNote = document.getElementById("gauge-note");
  const showGauge = state.gauge === 26 && (state.roofProfileId === "rib" || state.wallProfileId === "rib");
  gaugeNote.hidden = !showGauge;
  gaugeNote.textContent = showGauge ? GAUGE_26_NOTE : "";
  const doorNote = document.getElementById("door-note");
  const placed = (building.input.extraOpenings || []).length - (building.doorConflicts || []).length;
  doorNote.textContent = [
    building.doorConflicts?.length ? building.doorConflicts.join(" ") : "",
    state.extraDoors.length ? `${placed} added door${placed === 1 ? "" : "s"}.` : "Standard openings stay on the front, rear, and right wall.",
  ].filter(Boolean).join(" ");
  for (const id of ["pitch-badge", "pitch-badge-side"]) {
    const el = document.getElementById(id);
    el.hidden = !building.badge;
    el.textContent = building.badge || "";
  }
  document.getElementById("modal-summary").textContent = summaryLine(building);
  syncCustomDoorLimits(building);
  if (state.mode === "2d") renderDrawing();
}

function syncCustomDoorLimits(building = viewer.building) {
  if (!building) return;
  const side = state.doorWall === "left" || state.doorWall === "right";
  const maxWidth = Math.max(4, Math.floor((side ? building.baySpacingFt - 0.5 : building.widthFt - 4)));
  const maxHeight = Math.max(6, Math.floor(building.eaveFt - 1));
  const width = document.getElementById("custom-door-width");
  const height = document.getElementById("custom-door-height");
  width.max = String(maxWidth);
  height.max = String(maxHeight);
  if (Number(width.value) > maxWidth) width.value = String(maxWidth);
  if (Number(height.value) > maxHeight) height.value = String(maxHeight);
}

function renderCutList() {
  const building = viewer.building;
  if (!building) return;
  const body = document.getElementById("cutlist-body");
  body.replaceChildren();
  if (building.badge) {
    const alert = document.createElement("div");
    alert.className = "modal-alert";
    alert.textContent = `${building.badge}. ${building.placeholderNote}`;
    body.appendChild(alert);
  }
  body.appendChild(listBlock(building, "Structure List", structureRows(building), "structure"));
  body.appendChild(listBlock(building, "Sheeting & Trim List", sheetingRows(building), "sheeting"));
  const notes = document.createElement("div");
  notes.className = "notes";
  const label = document.createElement("strong");
  label.textContent = "How the counts are made";
  notes.appendChild(label);
  const list = document.createElement("ul");
  for (const note of QUANTITY_NOTES) {
    const item = document.createElement("li");
    item.textContent = note;
    list.appendChild(item);
  }
  notes.appendChild(list);
  body.appendChild(notes);
}

function listBlock(building, title, rows, kind) {
  const section = document.createElement("section");
  section.className = "bom-section";
  section.dataset.list = kind;
  const head = document.createElement("div");
  head.className = "list-head";
  const heading = document.createElement("h3");
  heading.textContent = `${title} · ${rows.reduce((sum, row) => sum + row.qty, 0)} pieces`;
  head.appendChild(heading);
  const actions = document.createElement("div");
  actions.className = "export-actions";
  if (kind === "sheeting") {
    const gauge = document.createElement("div");
    gauge.className = "gauge-inline";
    gauge.appendChild(document.createTextNode("Gauge"));
    for (const value of [29, 26]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill${state.gauge === value ? " active" : ""}`;
      btn.textContent = `${value}ga`;
      btn.addEventListener("click", () => setGauge(value));
      gauge.appendChild(btn);
    }
    actions.appendChild(gauge);
  }
  actions.appendChild(actionButton("Copy", async (btn) => {
    const text = `${rowsToText(building, rows, `${APP.name} — ${title}`)}\n\n${QUANTITY_NOTES.join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
    } catch {
      btn.textContent = "Unavailable";
    }
    setTimeout(() => { btn.textContent = "Copy"; }, 1200);
  }));
  actions.appendChild(actionButton("Download CSV", () => {
    const slug = kind === "structure" ? "structure" : "sheeting-trim";
    downloadBlob(
      new Blob([rowsToCsv(rows)], { type: "text/csv;charset=utf-8" }),
      `${APP.name}-${Math.round(building.widthFt)}x${Math.round(building.lengthFt)}-${slug}.csv`,
    );
  }));
  head.appendChild(actions);
  section.appendChild(head);
  const wrap = document.createElement("div");
  wrap.className = "table-scroll";
  wrap.appendChild(renderTable(rows));
  section.appendChild(wrap);
  return section;
}

function actionButton(label, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-secondary";
  btn.textContent = label;
  btn.addEventListener("click", () => onClick(btn));
  return btn;
}

function renderTable(rows) {
  const table = document.createElement("table");
  const head = document.createElement("thead");
  head.innerHTML = "<tr><th>Member</th><th>Spec</th><th class=\"num\">Qty</th><th class=\"num\">Cut</th><th class=\"num\">Total</th></tr>";
  table.appendChild(head);
  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.append(
      cell(row.name),
      cell(row.spec),
      cell(String(row.qty), true),
      cell(row.cutFt == null ? "each" : formatFeet(row.cutFt), true),
      cell(row.totalFt == null ? "—" : `${Math.round(row.totalFt).toLocaleString()} ft`, true),
    );
    if (row.note) tr.title = row.note;
    body.appendChild(tr);
  }
  table.appendChild(body);
  return table;
}

function cell(text, numeric) {
  const td = document.createElement("td");
  if (numeric) td.className = "num";
  td.textContent = text;
  return td;
}

function setGauge(gauge) {
  state.gauge = gauge;
  document.querySelectorAll("[data-gauge]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.gauge) === gauge);
  });
  refresh();
}

function setMode(mode) {
  state.mode = mode;
  document.body.classList.toggle("mode-2d", mode === "2d");
  document.getElementById("drawings").hidden = mode !== "2d";
  document.getElementById("mode-3d").classList.toggle("active", mode === "3d");
  document.getElementById("mode-2d").classList.toggle("active", mode === "2d");
  if (mode === "2d") {
    document.getElementById("settings-sheet").classList.remove("expanded");
    document.getElementById("sheet-toggle").setAttribute("aria-expanded", "false");
    renderDrawing();
  }
  window.dispatchEvent(new Event("resize"));
}

function buildSheetTabs() {
  const host = document.getElementById("sheet-tabs");
  host.replaceChildren();
  for (const sheet of SHEETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill";
    btn.dataset.sheet = sheet.id;
    btn.textContent = `${sheet.number} ${sheet.title}`;
    btn.addEventListener("click", () => {
      state.sheetId = sheet.id;
      renderDrawing();
    });
    host.appendChild(btn);
  }
}

function renderDrawing() {
  const building = viewer.building;
  if (!building) return;
  document.querySelectorAll("[data-sheet]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.sheet === state.sheetId);
  });
  const sheet = currentSheet();
  document.getElementById("sheet-zoom").innerHTML = sheetToSvg(sheet);
  resetSheetZoom();
}

function currentSheet() {
  return buildSheet(viewer.building, state.sheetId, { date: today() });
}

async function downloadPdf() {
  const building = viewer.building;
  if (!building || !window.jspdf) return;
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "in", format: [17, 11] });
  const sheets = buildAllSheets(building, { date: today() });
  for (let i = 0; i < sheets.length; i++) {
    if (i > 0) pdf.addPage([17, 11]);
    const svg = new DOMParser().parseFromString(sheetToSvg(sheets[i]), "image/svg+xml").documentElement;
    await pdf.svg(svg, { x: 0, y: 0, width: 17, height: 11 });
  }
  const name = `${APP.name}-${Math.round(building.widthFt)}x${Math.round(building.lengthFt)}-drawings.pdf`;
  if (params.get("pdf") === "base64") {
    window.__pdfBase64 = pdf.output("datauristring");
    return;
  }
  await downloadBlob(pdf.output("blob"), name);
}

function fileBase(sheet) {
  const building = viewer.building;
  return `${APP.name}-${Math.round(building.widthFt)}x${Math.round(building.lengthFt)}-${sheet.id}`;
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

async function downloadBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
  if (isIos() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

let sheetZoom = { scale: 1, x: 0, y: 0 };

function resetSheetZoom() {
  sheetZoom = { scale: 1, x: 0, y: 0 };
  applySheetZoom();
}

function applySheetZoom() {
  const zoom = document.getElementById("sheet-zoom");
  if (!zoom) return;
  zoom.style.transform = `translate(${sheetZoom.x}px, ${sheetZoom.y}px) scale(${sheetZoom.scale})`;
}

function bindSheetZoom() {
  const stage = document.getElementById("sheet-stage");
  const pointers = new Map();
  let pinch = null;
  stage.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        scale: sheetZoom.scale,
        x: sheetZoom.x,
        y: sheetZoom.y,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
      };
    }
  });
  stage.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    const prev = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      sheetZoom.scale = Math.min(6, Math.max(1, pinch.scale * (dist / pinch.dist)));
      sheetZoom.x = pinch.x + (mx - pinch.mx);
      sheetZoom.y = pinch.y + (my - pinch.my);
      applySheetZoom();
    } else if (pointers.size === 1 && sheetZoom.scale > 1) {
      sheetZoom.x += event.clientX - prev.x;
      sheetZoom.y += event.clientY - prev.y;
      applySheetZoom();
    }
  });
  const end = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    const next = Math.min(6, Math.max(1, sheetZoom.scale * (event.deltaY < 0 ? 1.08 : 0.92)));
    sheetZoom.scale = next;
    if (next === 1) {
      sheetZoom.x = 0;
      sheetZoom.y = 0;
    }
    applySheetZoom();
  }, { passive: false });
}

function bindSettingsSheet() {
  const sheet = document.getElementById("settings-sheet");
  const toggle = document.getElementById("sheet-toggle");
  const phone = () => window.matchMedia("(max-width: 820px)").matches;
  let startY = 0;
  let tracking = false;
  let moved = false;

  function setOpen(open) {
    sheet.classList.toggle("expanded", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  toggle.addEventListener("pointerdown", (event) => {
    if (!phone()) return;
    tracking = true;
    moved = false;
    startY = event.clientY;
    toggle.setPointerCapture(event.pointerId);
  });
  toggle.addEventListener("pointermove", (event) => {
    if (!tracking) return;
    if (Math.abs(event.clientY - startY) > 10) moved = true;
  });
  toggle.addEventListener("pointerup", (event) => {
    if (!tracking) return;
    tracking = false;
    const dy = event.clientY - startY;
    if (dy <= -28) setOpen(true);
    else if (dy >= 28) setOpen(false);
    else if (!moved) setOpen(!sheet.classList.contains("expanded"));
  });
  toggle.addEventListener("click", (event) => {
    if (!phone()) return;
    event.preventDefault();
  });
}

function isHosted() {
  return document.querySelector('meta[name="ssbuildpro-host"]')?.content === "site"
    && location.protocol !== "file:";
}

function bindSendToSkylar() {
  const modal = document.getElementById("send-modal");
  const form = document.getElementById("send-skylar-form");
  const status = document.getElementById("send-status");
  const offline = document.getElementById("send-offline");
  const open = () => {
    if (!isHosted()) {
      offline.hidden = false;
      return;
    }
    status.textContent = "";
    modal.classList.add("open");
  };
  document.getElementById("send-skylar").addEventListener("click", open);
  document.getElementById("send-skylar-mobile").addEventListener("click", open);
  document.getElementById("close-send").addEventListener("click", () => modal.classList.remove("open"));
  document.getElementById("sign-out").addEventListener("click", async () => {
    await fetch("/__signout", { method: "POST" });
    location.href = "/";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isHosted()) {
      status.textContent = "Send is available on the web version.";
      return;
    }
    fillSendForm();
    status.textContent = "Sending…";
    try {
      const response = await fetch("/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)),
      });
      if (!response.ok) throw new Error(String(response.status));
      status.textContent = "Sent to Skylar.";
      form.reset();
    } catch {
      status.textContent = "Could not send. Try again.";
    }
  });
  if (!isHosted()) return;
  fetch("/__me").then(async (response) => {
    if (!response.ok) return;
    const me = await response.json();
    document.getElementById("session-label").textContent = `Signed in as ${me.name}`;
    document.getElementById("session-line").hidden = false;
    form.elements["location-code"].value = me.code;
    form.elements["location-name"].value = me.name;
  }).catch(() => {});
}

function fitField(text) {
  const value = String(text ?? "");
  if (value.length <= 7000) return value;
  return `${value.slice(0, 7000)}\n[truncated]`;
}

function fillSendForm() {
  const form = document.getElementById("send-skylar-form");
  const building = viewer.building;
  const set = (name, value) => {
    form.elements[name].value = value == null ? "" : String(value);
  };
  set("app-version", APP.version);
  set("submitted-at", new Date().toISOString());
  set("width", state.widthFt);
  set("length", state.lengthFt);
  set("eave", state.eaveFt);
  set("overhang", state.overhangFt);
  set("pitch", state.pitchId);
  set("gauge", state.gauge);
  set("profile", state.roofProfileId);
  set("roof-profile", state.roofProfileId);
  set("wall-profile", state.wallProfileId);
  set("roof-finish", state.roofFinish);
  set("wall-finish", state.wallFinish);
  set("trim-finish", state.trimFinish);
  set("roof-color", state.roofColor);
  set("wall-color", state.wallColor);
  set("trim-color", state.trimColor);
  set("doors", state.doors ? "open" : "closed");
  set("door-list", state.extraDoors.map((door) => (
    door.custom ? `custom:${door.wall}:${door.widthFt}x${door.heightFt}` : `${door.sku}:${door.wall}`
  )).join(";"));
  set("pitch-note", building ? building.pitchNote || "" : "");
  if (!building) return;
  set("summary", summaryLine(building));
  set("structure-csv", fitField(rowsToCsv(structureRows(building))));
  set("sheeting-csv", fitField(rowsToCsv(sheetingRows(building))));
}

function registerHostedWorker() {
  const hosted = document.querySelector('meta[name="ssbuildpro-host"]')?.content === "site";
  if (!hosted || location.protocol === "file:" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function gaugeParam(value) {
  return value === "26" ? 26 : 29;
}

function profileChoices(surface) {
  return Object.values(PROFILES).filter((profile) => profile.surfaces.includes(surface));
}

function buildProfilePickers() {
  fillProfileGroup("roof-profile-group", "roof", "roofProfileId", "roofFinish", "roof-finish-group");
  fillProfileGroup("wall-profile-group", "wall", "wallProfileId", "wallFinish", "wall-finish-group");
}

function fillProfileGroup(groupId, surface, profileKey, finishKey, finishGroupId) {
  const group = document.getElementById(groupId);
  group.replaceChildren();
  for (const profile of profileChoices(surface)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.profile = profile.id;
    const small = document.createElement("small");
    small.textContent = `${profile.coverageIn} in coverage`;
    btn.append(document.createTextNode(profile.name.replace(/ \(.*/, "")), small);
    btn.addEventListener("click", () => {
      state[profileKey] = profile.id;
      if (!profile.finishes.includes(state[finishKey])) state[finishKey] = "smooth";
      keepColor(surface === "roof" ? "roof" : "wall");
      syncProfileButtons();
      renderSwatches();
      refresh();
    });
    group.appendChild(btn);
  }
  const finishGroup = document.getElementById(finishGroupId);
  finishGroup.replaceChildren();
  for (const finish of ["smooth", "crinkle"]) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seg-btn";
    btn.dataset.finish = finish;
    btn.textContent = finish === "smooth" ? "Smooth" : "Crinkle";
    btn.addEventListener("click", () => {
      state[finishKey] = finish;
      keepColor(surface === "roof" ? "roof" : "wall");
      syncProfileButtons();
      renderSwatches();
      refresh();
    });
    finishGroup.appendChild(btn);
  }
}

function syncProfileButtons() {
  markProfile("roof-profile-group", state.roofProfileId);
  markProfile("wall-profile-group", state.wallProfileId);
  const roof = PROFILES[state.roofProfileId];
  const wall = PROFILES[state.wallProfileId];
  const roofFinish = document.getElementById("roof-finish-group");
  const wallFinish = document.getElementById("wall-finish-group");
  roofFinish.hidden = !roof.finishes.includes("crinkle");
  wallFinish.hidden = !wall.finishes.includes("crinkle");
  markFinish(roofFinish, state.roofFinish);
  markFinish(wallFinish, state.wallFinish);
}

function markProfile(id, profileId) {
  document.querySelectorAll(`#${id} [data-profile]`).forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.profile === profileId);
  });
}

function markFinish(group, finish) {
  group.querySelectorAll("[data-finish]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.finish === finish);
  });
}

function colorList(target) {
  if (target === "trim") return colorsFor(state.wallProfileId, "smooth", state.gauge);
  if (target === "roof") return colorsFor(state.roofProfileId, state.roofFinish, state.gauge);
  return colorsFor(state.wallProfileId, state.wallFinish, state.gauge);
}

function keepColor(target) {
  const key = `${target}Color`;
  const list = colorList(target);
  if (!list.some((color) => color.name === state[key])) state[key] = list[0].name;
}

function buildDoorPicker() {
  const select = document.getElementById("door-product");
  const groups = [
    ["Walk doors", (door) => door.kind === "walk"],
    ["Mini roll-up doors", (door) => door.kind === "rollup"],
    ["Sliding door kits", (door) => door.kind === "sliding" && door.sku.startsWith("SLIDE-")],
    ["Double sliding door kits", (door) => door.sku.startsWith("DSLIDE-")],
  ];
  for (const [label, match] of groups) {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const door of DOORS.filter(match)) {
      const option = document.createElement("option");
      option.value = door.sku;
      option.textContent = door.name;
      group.appendChild(option);
    }
    select.appendChild(group);
  }
  document.querySelectorAll("[data-door-wall]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.doorWall = btn.dataset.doorWall;
      document.querySelectorAll("[data-door-wall]").forEach((item) => {
        item.classList.toggle("active", item === btn);
      });
      syncCustomDoorLimits();
    });
  });
  const custom = document.createElement("option");
  custom.value = "custom";
  custom.textContent = "Custom roll-up door (special order)";
  select.appendChild(custom);
  const sizeFields = document.getElementById("custom-door-size");
  select.addEventListener("change", () => {
    sizeFields.hidden = select.value !== "custom";
  });
  document.querySelector('[data-door-wall="left"]').classList.add("active");
  document.getElementById("add-door").addEventListener("click", () => {
    if (select.value === "custom") {
      state.extraDoors.push({
        custom: true,
        wall: state.doorWall,
        widthFt: Math.round(Number(document.getElementById("custom-door-width").value)),
        heightFt: Math.round(Number(document.getElementById("custom-door-height").value)),
      });
    } else {
      state.extraDoors.push({ sku: select.value, wall: state.doorWall });
    }
    refresh();
  });
}

function parseExtraDoors(value) {
  if (!value) return [];
  return value.split(",").map((part) => {
    const bits = part.split(":");
    if (bits[0] === "custom") {
      return {
        custom: true,
        wall: bits[1] || "left",
        widthFt: Number(bits[2]),
        heightFt: Number(bits[3]),
      };
    }
    return { sku: bits[0], wall: bits[1] || "left" };
  }).filter((door) => door.custom || door.sku);
}

function renderSwatches() {
  const grid = document.getElementById("swatch-grid");
  const key = `${state.colorTarget}Color`;
  const colors = colorList(state.colorTarget);
  grid.replaceChildren();
  for (const color of colors) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `swatch${color.name === state[key] ? " active" : ""}`;
    btn.style.background = color.hex;
    btn.title = color.name;
    btn.addEventListener("click", () => {
      state[key] = color.name;
      renderSwatches();
      refresh();
    });
    grid.appendChild(btn);
  }
  const labels = { roof: "Roof color", wall: "Wall color", trim: "Trim color" };
  document.getElementById("active-color-target").textContent = labels[state.colorTarget];
  const current = colors.find((color) => color.name === state[key]);
  document.getElementById("active-color-name").textContent = current
    ? `${current.name}${current.alsoNoWarranty ? " (also sold as a no-warranty panel)" : ""}${current.crinkle ? " (crinkle available)" : ""}`
    : state[key];
}

function applyView(view, options = {}) {
  if (view === "xray" || view === "eave") state.xray = true;
  else if (view === "iso" && !options.keepXray) state.xray = false;
  document.getElementById("ctrl-xray").checked = state.xray;
  viewer.setXray(state.xray);
  viewer.frameCamera(view === "xray" ? "iso" : view);
  syncCamButtons(view);
}

function syncCamButtons(view = state.xray ? "xray" : "iso") {
  document.querySelectorAll("[data-cam]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cam === view);
  });
}

function syncPitchButtons() {
  document.querySelectorAll("[data-pitch]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.pitch === state.pitchId);
  });
}

function syncControls() {
  setSlider("ctrl-width", state.widthFt, (v) => `${trimNum(v)}'`);
  setSlider("ctrl-length", state.lengthFt, (v) => `${trimNum(v)}'`);
  setSlider("ctrl-height", state.eaveFt, (v) => formatFeet(v));
  setSlider("ctrl-overhang", state.overhangFt, (v) => `${v.toFixed(1)}'`);
  document.getElementById("ctrl-xray").checked = state.xray;
  document.getElementById("ctrl-doors").checked = state.doors;
  document.querySelectorAll("[data-gauge]").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.gauge) === state.gauge);
  });
  viewer.setDoors(state.doors);
  syncPitchButtons();
  syncProfileButtons();
}

function bindSlider(id, key, fmt) {
  const el = document.getElementById(id);
  el.addEventListener("input", () => {
    state[key] = Number(el.value);
    document.getElementById(id.replace("ctrl-", "val-")).textContent = fmt(state[key]);
    refresh();
  });
}

function setSlider(id, value, fmt) {
  const el = document.getElementById(id);
  el.value = String(value);
  document.getElementById(id.replace("ctrl-", "val-")).textContent = fmt(value);
}

function openCutList() {
  renderCutList();
  modal.classList.add("open");
}
function closeCutList() {
  modal.classList.remove("open");
}

function numberParam(name, fallback) {
  const raw = params.get(name);
  if (raw == null || raw === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}
function pitchParam(value) {
  if (value === "10" || value === "10:12") return "10:12";
  if (value === "4" || value === "4:12") return "4:12";
  return "2:12";
}
function clamp(value, limit) {
  return Math.min(limit.max, Math.max(limit.min, value));
}
function trimNum(value) {
  return Number.isInteger(value) ? String(value) : String(value);
}
