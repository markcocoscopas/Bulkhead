# Bulkhead

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25186681.svg)](https://doi.org/10.5281/zenodo.25186681)

*A hash-sealed, constraint-first workflow for Analysis of Competing Hypotheses. Formerly DBCHE (Double-Blind Constraint and Hypothesis Evaluator).*

A local-first analytical tool that enforces a **structural separation between evidence generation and hypothesis evaluation**. Evidence is generated blind to the hypotheses; hypotheses are then evaluated blind to how the evidence was produced. The separation is made permanent and irreversible at a point in the workflow called **THE WALL**, so conclusions cannot be retrofitted to the evidence.

The tool combines two established methods:

- **Stage 1 — CBEF** (Constraint-Based Evidence Framework): derive evidence from physical/operational constraints, scenarios, and bottlenecks — without reference to any hypothesis.
- **THE WALL**: a one-way commit. Once crossed, Stage 1 is frozen and cannot be edited.
- **Stage 2 — ACH** (Analysis of Competing Hypotheses): score the frozen evidence against competing hypotheses in a matrix, then subject the result to automated sensitivity testing.

Everything runs client-side in the browser. Projects are stored locally in **IndexedDB** — no server, no account, no data leaves the machine.

## Workflow (12 steps)

**Stage 1 — CBEF**
1. Problem Bounding
2. Constraint Identification
3. Parameter Estimation
4. Bounded Scenario Modelling
5. Bottleneck Identification
6. Evidence Item Generation

**⚡ THE WALL — permanent, irreversible separation point**

**Stage 2 — ACH**
7. Hypotheses
8. Additional Evidence Items
9. Matrix Scoring
10. Diagnosticity Analysis
11. Sensitivity Analysis
12. Results & Reporting

## Sensitivity analysis

Step 11 runs a battery of robustness checks on the scored matrix, including:

- **Tests A–F** — automated stressors (remove contested items, collapse correlated clusters, be maximally generous to the leading / to each hypothesis, and combined/extreme stress tests).
- **Custom item-removal test** — check ranking robustness against an arbitrary subset of evidence.
- **Test H — Degrade Key Parameter** — a read-only "what-if" that reduces a constraint parameter value by a chosen factor and reruns the matrix. Parameters with **no numeric value present are reported as _not degradable_** — a deliberate distinction from parameters that were degraded without effect, because an unbound constraint cell is itself an analytical finding, not an insensitivity result. Not-degradable parameters are excluded from "parameters tested" counts across the UI and exports.

Results export to **Markdown** and **PDF** (via jsPDF).

## Tech stack

- **[Vite](https://vite.dev/)** 8 — dev server and build
- **[React](https://react.dev/)** 19
- **[Tailwind CSS](https://tailwindcss.com/)** 4
- **[Dexie](https://dexie.org/)** 4 — IndexedDB persistence
- **[jsPDF](https://github.com/parallax/jsPDF)** — PDF export
- **[lucide-react](https://lucide.dev/)** — icons

## Getting started

**Prerequisites:** [Node.js](https://nodejs.org/) 20.19+ (or 22.12+ / 24+), which includes `npm`. No database or server is required — the app runs entirely in the browser. Node's built-in test runner is used, so there are no test dependencies to install.

### Install

```bash
git clone https://github.com/markcocoscopas/Bulkhead.git
cd Bulkhead
npm install
```

### Run (development)

```bash
npm run dev
```

Then open the URL it prints — by default **http://localhost:5173**. The dev server has hot-reload, so edits appear immediately. Your projects are saved in the browser's local storage (IndexedDB), so they persist across restarts on the same machine and browser.

### Run (production build)

To build the optimized static site and preview it locally:

```bash
npm run build      # outputs to dist/
npm run preview    # serves dist/ at a local URL
```

The contents of `dist/` are static files and can be hosted on any static host (or opened via a simple static server) — no backend needed.

### All scripts

```bash
npm run dev      # start the dev server (http://localhost:5173)
npm run build    # production build to dist/
npm run preview  # serve the production build locally
npm run lint     # run ESLint
npm test         # run the test suite (Node built-in runner)
```

## Testing

Unit tests use Node's built-in test runner (`node:test` + `node:assert`) — no Vitest/Jest, no extra install. Test files live alongside source as `*.test.js`.

```bash
npm test
```

The current suite covers two layers:

- **`sensitivity.test.js`** pins the Test H three-way status reporting (`not_degradable` / `degraded_held` / `degraded_shifted`), guarding two behaviours in particular: that an empty constraint value is reported as *not degradable* rather than silently "robust", and that a populated value (including one with thousands separators, e.g. `5,600 g`) is actually degraded rather than passed through unchanged.
- **`export.test.js`** pins the export *formatting* that consumes those results: a thousands-separated value renders its degraded value as reduced (`5,600 g` → `560 g`) in the generated Markdown report, rather than echoing the original — the string a reviewer actually reads.

## Project structure

```
src/
  App.jsx                Root app + routing between home and workspace
  ProjectHome.jsx        Project list / new / import
  ProjectWorkspace.jsx   Wizard shell hosting the 12 steps
  db.js                  Dexie schema + project persistence (IndexedDB)
  importEngine.js        CSV import (constraints, evidence, etc.)
  export.js              Markdown + PDF export
  export.test.js         Tests for export formatting
  sensitivity.js         Sensitivity-analysis engine (Step 11)
  sensitivity.test.js    Tests for the sensitivity engine
  components/            Shared UI (StepNav, ImportPanel, ui primitives)
  steps/                 Step1–Step12 + TheWall
```

## Data & privacy

Bulkhead is fully client-side. Projects persist in the browser's IndexedDB on the local machine; nothing is transmitted to any server. Use the JSON export/import to move a project between machines or to back it up.
