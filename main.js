import { DEFAULTS, QUANTITY_NOTES } from "./specs.js";
import { formatFeet, rowsToCsv, rowsToText, summaryLine } from "./takeoff.js";
import { COLORS, createViewer } from "./viewer.js";

const params = new URLSearchParams(location.search);
const state = {
  widthFt: numberParam("width", DEFAULTS.widthFt),
  lengthFt: numberParam("length", DEFAULTS.lengthFt),
  eaveFt: numberParam("eave", DEFAULTS.eaveFt),
  overhangFt: numberParam("overhang", DEFAULTS.overhangFt),
  pitchId: pitchParam(params.get("pitch")),
  profileId: params.get("profile") === "snap" ? "snap" : DEFAULTS.profileId,
  roofColor: DEFAULTS.roofColor,
  wallColor: DEFAULTS.wallColor,
  trimColor: DEFAULTS.trimColor,
  colorTarget: "roof",
  filter: "all",
  xray: params.get("xray") === "1" || params.get("view") === "xray" || params.get("view") === "eave",
  doors: params.get("doors") === "1",
  skylights: params.get("skylights") !== "0",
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
document.querySelectorAll("[data-profile]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.profileId = btn.dataset.profile;
    document.querySelectorAll("[data-profile]").forEach((b) => b.classList.toggle("active", b === btn));
    refresh();
  });
});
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
document.getElementById("ctrl-skylights").addEventListener("change", (event) => {
  state.skylights = event.target.checked;
  viewer.setSkylights(state.skylights);
  refresh();
});

document.querySelectorAll("[data-cam]").forEach((btn) => {
  btn.addEventListener("click", () => applyView(btn.dataset.cam));
});

document.getElementById("open-cutlist").addEventListener("click", openCutList);
document.getElementById("close-cutlist").addEventListener("click", closeCutList);
modal.addEventListener("click", (event) => {
  if (event.target === modal) closeCutList();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeCutList();
});
document.querySelectorAll("[data-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.filter = btn.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
    renderCutList();
  });
});
document.getElementById("copy-cutlist").addEventListener("click", async () => {
  const building = viewer.building;
  if (!building) return;
  const text = `${rowsToText(building)}\n\n${QUANTITY_NOTES.join("\n")}`;
  await navigator.clipboard.writeText(text);
  const btn = document.getElementById("copy-cutlist");
  btn.textContent = "Copied";
  setTimeout(() => { btn.textContent = "Copy text"; }, 1400);
});
document.getElementById("export-csv").addEventListener("click", () => {
  const building = viewer.building;
  if (!building) return;
  const csv = rowsToCsv(building.rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const w = Math.round(building.widthFt);
  const l = Math.round(building.lengthFt);
  link.href = url;
  link.download = `steel-building-${w}x${l}-cutlist.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

syncControls();
renderSwatches();
refresh();
applyView(params.get("view") || "iso", { keepXray: params.get("xray") === "1" });
if (params.get("cutlist") === "1") openCutList();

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
    profileId: state.profileId,
    roofColor: state.roofColor,
    wallColor: state.wallColor,
    trimColor: state.trimColor,
  };
}

function paintHud(building) {
  document.getElementById("hud-footprint").textContent =
    `${trimNum(building.widthFt)}' × ${trimNum(building.lengthFt)}'`;
  document.getElementById("hud-roof").textContent = `${Math.round(building.areas.roofFt).toLocaleString()} sq ft`;
  document.getElementById("hud-wall").textContent = `${Math.round(building.areas.netWallFt).toLocaleString()} sq ft`;
  document.getElementById("hud-bays").textContent =
    `${building.bays} bays · ${formatFeet(building.baySpacingFt)}`;
  document.getElementById("hud-peak").textContent = formatFeet(building.peakFt);
  document.getElementById("pitch-readout").textContent =
    `Eave ${formatFeet(building.eaveFt)} · straight column ${formatFeet(building.straightFt)} · peak ${formatFeet(building.peakFt)}`;
  for (const id of ["pitch-badge", "pitch-badge-side"]) {
    const el = document.getElementById(id);
    el.hidden = !building.badge;
    el.textContent = building.badge || "";
  }
  document.getElementById("modal-summary").textContent = summaryLine(building);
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
  const rows = filterRows(building.rows, state.filter);
  const sections = [
    ["frame", "Primary frame"],
    ["secondary", "Purlins, girts, posts, and headers"],
    ["panel", "Sheeting"],
    ["trim", "Trim"],
  ];
  for (const [key, title] of sections) {
    const part = rows.filter((row) => row.section === key);
    if (!part.length) continue;
    const section = document.createElement("section");
    section.className = "bom-section";
    const heading = document.createElement("h3");
    heading.textContent = `${title} · ${part.reduce((sum, row) => sum + row.qty, 0)} pieces`;
    section.appendChild(heading);
    section.appendChild(renderTable(part));
    body.appendChild(section);
  }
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

function filterRows(rows, filter) {
  if (filter === "steel") return rows.filter((row) => row.section === "frame" || row.section === "secondary");
  if (filter === "roof") return rows.filter((row) => row.category === "roof");
  if (filter === "wall") return rows.filter((row) => row.category === "wall");
  return rows;
}

function renderSwatches() {
  const grid = document.getElementById("swatch-grid");
  const key = `${state.colorTarget}Color`;
  grid.replaceChildren();
  for (const color of COLORS) {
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
  document.getElementById("active-color-name").textContent = state[key];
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
  document.getElementById("ctrl-skylights").checked = state.skylights;
  viewer.setSkylights(state.skylights);
  viewer.setDoors(state.doors);
  syncPitchButtons();
  document.querySelectorAll("[data-profile]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.profile === state.profileId);
  });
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
  if (value === "4" || value === "4:12") return "4:12";
  return "2:12";
}
function trimNum(value) {
  return Number.isInteger(value) ? String(value) : String(value);
}
