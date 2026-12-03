import { beamTheory, cantileverViewer } from "./beam.js";

const reference = Object.freeze({
  brief: "Check the displacement and stress of a rectangular steel cantilever under a downward load applied at its free end.",
  length: 100,
  width: 20,
  height: 10,
  load: 100,
  modulus: 200,
});
const recorded = Object.freeze({
  displacementMm: 0.09964792921575177,
  stressMpa: 29.885778687934497,
  beamEstimateMm: 0.1,
  displacementDifferencePercent: 0.3520707842482318,
  reactionResidualN: 3.8896002183468676e-10,
  meshTargetMm: 3,
  nodes: 7761,
  elements: 4346,
});
const draftKey = "agentic-cae.beam-draft.v1";
const fields = [
  { name: "length", label: "Length (mm)", min: 10, max: 1000, step: 0.1 },
  { name: "width", label: "Width (mm)", min: 1, max: 300, step: 0.1 },
  { name: "height", label: "Height (mm)", min: 1, max: 300, step: 0.1 },
  { name: "load", label: "Tip load (N)", min: 0, max: 10000, step: 0.1 },
  { name: "modulus", label: "Modulus (GPa)", min: 1, max: 500, step: 0.1 },
];
const stages = {
  brief: { label: "Design brief", view: "geometry" },
  geometry: { label: "CAD review", view: "geometry" },
  setup: { label: "FEM setup", view: "setup" },
  results: { label: "Results", view: "deflection" },
};
const views = {
  geometry: ["ISOMETRIC", '<span class="key solid"></span><span>Rectangular solid</span>'],
  setup: ["BOUNDARY CONDITIONS", '<span class="key fixed"></span><span>Fixed face</span><span class="key force"></span><span>Downward load</span>'],
  deflection: ["BEAM THEORY", '<span class="key deflection"></span><span>Magnified deflection · fixed to free end</span>'],
};
const $ = id => document.getElementById(id);
const steps = [...document.querySelectorAll("[data-stage]")];
const viewButtons = [...document.querySelectorAll("[data-view]")];
const viewer = cantileverViewer($("model"));
const state = { kind: "reference", stage: "results", view: "geometry", draft: loadDraft() };

function loadDraft() {
  try {
    const data = JSON.parse(localStorage.getItem(draftKey));
    if (data && fields.every(({ name, min, max }) => Number.isFinite(data[name]) && data[name] >= min && data[name] <= max)) {
      return Object.fromEntries([["brief", typeof data.brief === "string" ? data.brief.slice(0, 600) : ""],
        ...fields.map(({ name }) => [name, data[name]])]);
    }
  } catch {
    // The workspace still works when storage is unavailable.
  }
  return null;
}

function persistDraft() {
  try {
    localStorage.setItem(draftKey, JSON.stringify(state.draft));
    return true;
  } catch {
    return false;
  }
}

function dimensions(model) {
  return `${model.length} × ${model.width} × ${model.height} mm`;
}

function detail(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function metric(label, value, units, lead = false) {
  return `<div${lead ? ' class="lead-metric"' : ""}><dt>${label}</dt><dd>${value} <span>${units}</span></dd></div>`;
}

function number(value, precision) {
  if (value && (Math.abs(value) < 10 ** -precision || Math.abs(value) >= 100000)) return value.toExponential(3);
  return value.toFixed(precision);
}

function draftFields(model) {
  return `<form class="draft-form" id="draft-form">
    <label for="brief-input">Design intent</label>
    <textarea id="brief-input" name="brief" maxlength="600" placeholder="What should the beam support?"></textarea>
    <div class="field-grid">
      ${fields.map(({ name, label, min, max, step }) => `<div><label for="field-${name}">${label}</label><input type="number" id="field-${name}" name="${name}" min="${min}" max="${max}" step="${step}" value="${model[name]}" required></div>`).join("")}
    </div>
    <button type="submit" class="button primary full">Save and preview</button>
    <p class="small-copy">Drafts are saved in this browser. Dimensions and load drive the beam-theory calculation.</p>
  </form>`;
}

function inspector(model, isReference) {
  const target = $("inspector-content");
  $("inspector-label").textContent = stages[state.stage].label;
  if (state.stage === "brief") {
    $("inspector-title").textContent = isReference ? "Design intent" : "Beam design";
    if (isReference) {
      target.innerHTML = `<p class="brief-copy"></p><dl class="detail-list">${detail("Geometry", dimensions(model))}
        ${detail("Material", "Generic steel")}${detail("Target", "Compare FEA with beam theory")}</dl>`;
      target.querySelector(".brief-copy").textContent = model.brief;
    } else {
      target.innerHTML = draftFields(model);
      $("brief-input").value = model.brief;
      $("draft-form").addEventListener("submit", saveDraft);
    }
    return;
  }

  if (state.stage === "geometry") {
    $("inspector-title").textContent = "Rectangular solid";
    target.innerHTML = `<dl class="detail-list">
      ${detail("Overall size", dimensions(model))}${detail("Cross-section", `${model.width} × ${model.height} mm`)}
      ${detail("Axis", "Length along X")}</dl><p class="small-copy">The viewer draws this solid from its dimensions.</p>
      <button type="button" class="button secondary full" data-next="setup">Review load and support <span aria-hidden="true">→</span></button>`;
  } else if (state.stage === "setup") {
    $("inspector-title").textContent = "Load and support";
    target.innerHTML = `<dl class="detail-list">
      ${detail("Support", "Fixed face at X = 0")}${detail("Applied load", `${model.load} N along −Z at X = ${model.length} mm`)}
      ${detail("Young’s modulus", `${model.modulus} GPa`)}
      ${isReference ? detail("Solver mesh", "3 mm target · quadratic tetrahedra") : ""}</dl>
      <button type="button" class="button secondary full" data-next="results">${isReference ? "View recorded results" : "Calculate estimate"} <span aria-hidden="true">→</span></button>`;
  } else if (isReference) {
    $("inspector-title").textContent = "Static structural";
    target.innerHTML = `<dl class="metric-grid">
      ${metric("Max displacement · CalculiX", number(recorded.displacementMm, 5), "mm", true)}
      ${metric("Max von Mises stress", number(recorded.stressMpa, 2), "MPa")}
      ${metric("Beam theory estimate", number(recorded.beamEstimateMm, 5), "mm")}
      ${metric("Displacement difference", number(recorded.displacementDifferencePercent, 3), "%")}</dl>
      <p class="small-copy">${recorded.nodes.toLocaleString("en-US")} nodes · ${recorded.elements.toLocaleString("en-US")} elements</p>
      <button type="button" class="button secondary full" data-export>Download result summary <span aria-hidden="true">↓</span></button>`;
  } else {
    const estimate = beamTheory(model);
    $("inspector-title").textContent = "Beam theory";
    target.innerHTML = `<dl class="metric-grid">
      ${metric("Estimated tip displacement", number(estimate.displacement, 5), "mm", true)}
      ${metric("Estimated root bending stress", number(estimate.stress, 2), "MPa")}</dl>
      <p class="small-copy">Euler–Bernoulli estimate for a slender, linear-elastic beam under small deflection.</p>
      ${model.length / model.height < 10 || estimate.displacement / model.length > .05
        ? '<p class="small-copy">These inputs may exceed the slender-beam or small-deflection assumptions.</p>' : ""}
      <button type="button" class="button secondary full" data-export>Download estimate <span aria-hidden="true">↓</span></button>`;
  }
}

function renderView() {
  const [label, legend] = views[state.view];
  $("mode-label").textContent = label;
  $("plot-legend").innerHTML = legend;
  viewButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === state.view)));
  viewer.show(state.kind === "reference" ? reference : state.draft, state.view);
}

function render() {
  const isReference = state.kind === "reference";
  const model = isReference ? reference : state.draft;
  $("project-type").textContent = isReference ? "Reference project" : "Local project";
  $("project-title").textContent = isReference ? "Cantilever study" : "Cantilever draft";
  $("project-description").textContent = isReference
    ? "A steel cantilever under a 100 N tip load, with a recorded FreeCAD FEM and CalculiX solve."
    : "Set the geometry and tip load, inspect the model, and calculate an analytical baseline.";
  $("session-label").textContent = isReference ? "REFERENCE CASE" : "BROWSER DRAFT";
  $("session-note").textContent = isReference
    ? "Recorded FEM results with an interactive geometry preview."
    : "Parametric beam preview and local calculation.";
  $("reference-button").hidden = isReference;
  $("design-button").hidden = !isReference;
  $("design-button").firstChild.nodeValue = state.draft ? "Open draft " : "New design ";
  steps.forEach(button => {
    if (button.dataset.stage === state.stage) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  inspector(model, isReference);
  renderView();
}

function selectStage(stage, moveFocus = false) {
  state.stage = stage;
  state.view = stages[stage].view;
  render();
  if (moveFocus) document.querySelector(`[data-stage="${stage}"]`).focus();
}

function saveDraft(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  state.draft = { brief: String(values.get("brief")).trim(),
    ...Object.fromEntries(fields.map(({ name }) => [name, Number(values.get(name))])) };
  const saved = persistDraft();
  selectStage("geometry", true);
  $("status").textContent = saved ? "Draft saved in this browser." : "Draft updated for this session.";
}

function download() {
  const isReference = state.kind === "reference";
  const estimate = isReference ? null : beamTheory(state.draft);
  const data = isReference ? {
    kind: "recorded-fem-summary", inputs: reference,
    solver: "FreeCAD FEM / Gmsh / CalculiX", results: recorded,
  } : {
    kind: "euler-bernoulli-estimate", inputs: state.draft,
    results: { displacementMm: estimate.displacement, stressMpa: estimate.stress },
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = isReference ? "cantilever-solver-summary.json" : "cantilever-beam-estimate.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

steps.forEach(button => button.addEventListener("click", () => selectStage(button.dataset.stage)));
viewButtons.forEach(button => button.addEventListener("click", () => {
  state.view = button.dataset.view;
  renderView();
}));
document.querySelectorAll("[data-camera]").forEach(button => button.addEventListener("click", () => viewer.camera(button.dataset.camera)));
$("inspector-content").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button?.dataset.next) selectStage(button.dataset.next, true);
  if (button?.hasAttribute("data-export")) download();
});

$("design-button").addEventListener("click", () => {
  state.draft ??= { ...reference, brief: "" };
  state.kind = "draft";
  $("status").textContent = "";
  selectStage("brief");
  $("brief-input").focus();
});
$("reference-button").addEventListener("click", () => {
  state.kind = "reference";
  state.stage = "results";
  state.view = "geometry";
  $("status").textContent = "";
  viewer.camera("reset");
  render();
  $("design-button").focus();
});

render();
