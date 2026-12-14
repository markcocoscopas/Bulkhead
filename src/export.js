import { jsPDF } from 'jspdf';
import { verifyStage1, describeIntegrity } from './integrity.js';

// Bug 1: Scoring legend, included before every matrix
const SCORING_LEGEND = `Scoring Key:
CC = Strongly consistent (evidence directly predicted by hypothesis)
C  = Consistent (evidence compatible with hypothesis)
N  = Neutral (evidence neither supports nor contradicts)
I  = Inconsistent (evidence difficult to reconcile with hypothesis)
II = Strongly inconsistent (evidence directly contradicts hypothesis)
Weighting: I = 1 point, II = 2 points. CC, C, N = 0 points.
Highest inconsistency count = least supported hypothesis.`;

// Bug 3: Normalise text for jsPDF (Helvetica covers only ISO-8859-1).
// Replace Unicode superscripts/subscripts and other non-Latin chars that
// would cause jsPDF to silently drop or corrupt characters.
const SUPERSCRIPT_MAP = {
  '⁰':'0','¹':'1','²':'2','³':'3','⁴':'4',
  '⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9',
  '⁻':'-','⁺':'+','ⁿ':'n','ⁱ':'i',
};
const SUBSCRIPT_MAP = {
  '₀':'0','₁':'1','₂':'2','₃':'3','₄':'4',
  '₅':'5','₆':'6','₇':'7','₈':'8','₉':'9',
  '₋':'-','₊':'+',
};

function sanitizePDFText(str) {
  if (!str) return '';
  let s = String(str);
  // Replace superscripts: e.g. 10⁻⁸ → 10^-8
  // Group consecutive superscript chars into one ^(...) expression
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱ]+/g, m =>
    '^' + m.split('').map(c => SUPERSCRIPT_MAP[c] || c).join('')
  );
  // Replace subscripts similarly
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉₋₊]+/g, m =>
    '_' + m.split('').map(c => SUBSCRIPT_MAP[c] || c).join('')
  );
  // Replace common Unicode punctuation/symbols with ASCII equivalents
  s = s
    .replace(/[‘’]/g, "'")   // smart single quotes
    .replace(/[“”]/g, '"')   // smart double quotes
    .replace(/–/g, '-')           // en dash
    .replace(/—/g, '--')          // em dash
    .replace(/…/g, '...')         // ellipsis
    .replace(/×/g, 'x')           // multiplication sign
    .replace(/÷/g, '/')           // division sign
    .replace(/≈/g, '~=')          // approximately equal
    .replace(/≠/g, '!=')          // not equal
    .replace(/≥/g, '>=')          // greater-or-equal
    .replace(/≤/g, '<=')          // less-or-equal
    .replace(/°/g, 'deg')         // degree sign
    .replace(/µ/g, 'u')           // micro sign
    // eslint-disable-next-line no-control-regex -- intentional: replaces anything outside Latin-1 for the PDF font
    .replace(/[^\x00-\xFF]/g, '?');    // remaining non-Latin-1 → ?
  return s;
}

// Bug 2: Build constraint label map (UUID → "C1", "C2", ...)
function constraintLabelMap(project) {
  const map = {};
  (project.cbef.step2.constraints || []).forEach((c, i) => {
    map[c.id] = `C${i + 1} — ${c.name}`;
  });
  return map;
}

// Escape pipe chars in markdown table cells (Bug 4 related — pipes break tables)
function mdCell(str) {
  return String(str || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function generateMarkdown(project, integrity = null) {
  const { cbef, ach, auditLog, title, author } = project;
  const cMap = constraintLabelMap(project);
  const lines = [];

  lines.push(`# ${title}`);
  lines.push(`**Author:** ${author || 'Unknown'}  `);
  lines.push(`**Domain:** ${cbef.step1.domain}  `);
  lines.push(`**Generated:** ${new Date().toISOString()}`);
  lines.push('');

  lines.push('---');
  lines.push('');
  lines.push('## Methodology');
  lines.push('This report was generated using the CBEF→ACH Double-Blind Constraint and Hypothesis Evaluator (DBCHE). ');
  lines.push('Evidence was generated blind to hypotheses (Stage 1: CBEF), and hypotheses were evaluated blind to evidence source (Stage 2: ACH). ');
  lines.push('The wall between stages is enforced by the tool. See Copas (2026h, 2026k) for the underlying methodology.');
  lines.push('');

  // Stage 1
  lines.push('---');
  lines.push('');
  lines.push('## Stage 1: CBEF — Constraint-Based Evaluation Framework');
  lines.push('');
  lines.push('### Step 1: Problem Statement');
  lines.push(`**Claim under evaluation:** ${cbef.step1.claim}`);
  lines.push(`**Scope (included):** ${cbef.step1.scopeIncluded}`);
  lines.push(`**Scope (excluded):** ${cbef.step1.scopeExcluded}`);
  lines.push(`**Source restriction:** ${cbef.step1.sourceRestriction}`);
  lines.push('');

  lines.push('### Step 2–3: Constraints and Parameters');
  (cbef.step2.constraints || []).forEach((c, i) => {
    lines.push(`#### C${i + 1}: ${c.name} *(${c.category})*`);
    if (c.description) lines.push(`${c.description}  `);
    lines.push(`**Unit:** ${c.unit}`);
    lines.push('');
    lines.push('| Scenario | Value | Source |');
    lines.push('|---|---|---|');
    // Bug 4: mdCell ensures full source citation survives — no truncation
    lines.push(`| Conservative | ${mdCell(c.conservative?.value)} | ${mdCell(c.conservative?.source)} |`);
    lines.push(`| Central | ${mdCell(c.central?.value)} | ${mdCell(c.central?.source)} |`);
    lines.push(`| Aggressive | ${mdCell(c.aggressive?.value)} | ${mdCell(c.aggressive?.source)} |`);
    lines.push('');
  });

  lines.push('### Step 4: Scenario Modelling');
  lines.push(cbef.step4.userNotes || '*No notes recorded.*');
  lines.push('');

  lines.push('### Step 5: Bottleneck Identification');
  lines.push(cbef.step5.userNotes || '*No notes recorded.*');
  if (cbef.step5.bottlenecks?.length) {
    lines.push('');
    lines.push('| Constraint | Deficit | Scenario | Convergent |');
    lines.push('|---|---|---|---|');
    for (const b of cbef.step5.bottlenecks) {
      // Bug 2: use human-readable label, not UUID
      const label = cMap[b.constraintId] || b.constraintId;
      lines.push(`| ${mdCell(label)} | ${mdCell(b.deficitMagnitude)} | ${b.scenario} | ${b.convergent ? 'Yes' : 'No'} |`);
    }
  }
  lines.push('');

  lines.push('### Step 6: CBEF Evidence Items');
  lines.push('');
  lines.push('| ID | Description | Source | Category | Confidence |');
  lines.push('|---|---|---|---|---|');
  for (const e of cbef.step6.evidenceItems || []) {
    lines.push(`| ${e.id} | ${mdCell(e.description)} | ${mdCell(e.source)} | ${e.category} | ${e.confidence} |`);
  }
  lines.push('');
  if (cbef.lockedHash) {
    lines.push(`**Stage 1 lock hash:** \`${cbef.lockedHash}\`  `);
    lines.push(`**Locked at:** ${cbef.lockedAt ? new Date(cbef.lockedAt).toISOString() : '—'}  `);
    if (integrity) lines.push(`**Stage 1 integrity at export:** ${describeIntegrity(integrity)}`);
  }
  lines.push('');

  // Stage 2
  lines.push('---');
  lines.push('');
  lines.push('## Stage 2: ACH — Analysis of Competing Hypotheses');
  lines.push('');

  lines.push('### Step 7: Hypotheses');
  for (const h of ach.step7.hypotheses || []) {
    lines.push(`#### ${h.id}: ${h.label}`);
    lines.push(h.description);
    if (h.assumptions) lines.push(`**Key assumptions:** ${h.assumptions}`);
    lines.push('');
  }

  lines.push('### Step 8: Additional Evidence');
  lines.push('');
  lines.push('| ID | Description | Source | Category | Contested |');
  lines.push('|---|---|---|---|---|');
  for (const e of ach.step8.additionalEvidence || []) {
    lines.push(`| ${e.id} | ${mdCell(e.description)} | ${mdCell(e.source)} | ${e.category} | ${e.contested ? 'Yes' : 'No'} |`);
  }
  lines.push('');

  // Bug 1: Scoring legend before matrix
  lines.push('### Step 9: Scoring Matrix');
  lines.push('');
  lines.push('```');
  lines.push(SCORING_LEGEND);
  lines.push('```');
  lines.push('');

  const allEvidence = [...(cbef.step6.evidenceItems || []), ...(ach.step8.additionalEvidence || [])];
  const hypotheses = ach.step7.hypotheses || [];
  if (hypotheses.length && allEvidence.length) {
    const header = ['Evidence Item', ...hypotheses.map(h => h.label)].join(' | ');
    lines.push(`| ${header} |`);
    lines.push(`| ${Array(hypotheses.length + 1).fill('---').join(' | ')} |`);
    for (const e of allEvidence) {
      const cells = hypotheses.map(h => {
        const cell = ach.step9.matrix?.[`${e.id}__${h.id}`];
        return cell ? cell.score : '—';
      });
      lines.push(`| ${mdCell(e.description)} | ${cells.join(' | ')} |`);
    }
  }
  lines.push('');

  lines.push('#### Cell Rationales');
  for (const e of allEvidence) {
    for (const h of hypotheses) {
      const cell = ach.step9.matrix?.[`${e.id}__${h.id}`];
      if (cell?.rationale) {
        lines.push(`**${e.id} × ${h.id}:** ${cell.score} — ${cell.rationale}`);
      }
    }
  }
  lines.push('');

  lines.push('### Step 11: Sensitivity Analysis');
  if (ach.step11.results) {
    const standardTests = ['testA', 'testB', 'testC', 'testE', 'testF'];
    for (const key of standardTests) {
      const t = ach.step11.results[key];
      if (!t) continue;
      lines.push(`#### ${t.label}`);
      lines.push(t.description);
      lines.push(`**Ranking preserved:** ${t.preserved ? 'Yes' : 'No'}`);
      if (key === 'testF' && t.margin !== null) {
        lines.push(`**Floor margin:** ${t.margin} points`);
      }
      lines.push('');
    }
    // Test D
    if (ach.step11.results.testD) {
      const d = ach.step11.results.testD;
      lines.push(`#### ${d.label}`);
      lines.push(d.description);
      lines.push(`**Any ranking changed:** ${d.anyChangedRanking ? 'Yes' : 'No'}`);
      lines.push('');
    }
    // Test H results
    const testHRuns = ach.step11.testHRuns || [];
    if (testHRuns.length) {
      // Not-degradable runs (no numeric value) are excluded from the tested count;
      // their absence of a value is the finding, not a robustness result.
      const isDegradable = (run) => (run.status ? run.status !== 'not_degradable' : true);
      const testedCount = testHRuns.filter(isDegradable).length;
      lines.push(`#### Test H: Degrade Key Parameter (${testedCount} parameter${testedCount === 1 ? '' : 's'} tested; ${testHRuns.length} run${testHRuns.length === 1 ? '' : 's'} total)`);
      for (const run of testHRuns) {
        lines.push('');
        lines.push(`**Parameter:** ${run.constraintLabel} — ${run.scenario} scenario`);
        lines.push(`**Original value:** ${run.originalValue}`);
        if (!isDegradable(run)) {
          lines.push(`**Result:** Not degradable — no numeric value present. This parameter cannot be degraded, so no robustness verdict applies; the absence of a defensible value is itself the finding.`);
          continue;
        }
        lines.push(`**Degradation factor:** ${run.factor}x`);
        lines.push(`**Degraded value:** ${run.degradedValue}`);
        lines.push(`**Deficit persists:** ${run.deficitPersists ? 'Yes' : 'No'}`);
        if (!run.deficitPersists) {
          lines.push(`**Affected evidence items:** ${run.affectedItems.join(', ')}`);
        }
        lines.push(`**Ranking preserved:** ${run.preserved ? 'Yes' : 'No'}`);
        if (run.newRanking) {
          const rankStr = run.newRanking.map((h, i) => `#${i + 1} ${h.id} (${h.score})`).join(', ');
          lines.push(`**New ranking:** ${rankStr}`);
        }
      }
      lines.push('');
    }

    // Priority 3: Margin interpretation note (after testF)
    const testF = ach.step11.results.testF;
    if (testF && testF.margin !== null) {
      lines.push('#### Note on margin interpretation');
      lines.push(
        `A floor margin of ${testF.margin} point(s) means that even under the most extreme adjustments (Test F), ` +
        `the least supported hypothesis remains ${testF.margin} point(s) above the next hypothesis. ` +
        `Whether this margin is analytically significant depends on the total number of evidence items and the domain. ` +
        `As a general guideline, a margin that survives the extreme stress test (Test F) is considered robust ` +
        `regardless of absolute size, since Test F applies the maximum possible adjustment.`
      );
      lines.push('');
    }
  } else {
    lines.push('*Sensitivity analysis not yet run.*');
  }
  lines.push('');

  // Audit trail
  lines.push('---');
  lines.push('');
  lines.push('## Audit Trail');
  lines.push('');
  lines.push('| Timestamp | Action | Detail |');
  lines.push('|---|---|---|');
  for (const entry of auditLog || []) {
    lines.push(`| ${new Date(entry.ts).toISOString()} | ${mdCell(entry.action)} | ${mdCell(entry.detail)} |`);
  }

  return lines.join('\n');
}

export function generatePDF(project, integrity = null) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  const pageW = doc.internal.pageSize.getWidth();
  const maxW = pageW - margin * 2;
  let y = margin;

  const checkPage = (needed = 6) => {
    if (y + needed > 282) { doc.addPage(); y = margin; }
  };

  const addLine = (rawText, size = 10, bold = false, color = [30, 30, 30], indent = 0) => {
    // Bug 3: sanitize before rendering
    const text = sanitizePDFText(rawText);
    doc.setFontSize(size);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(...color);
    const wrapped = doc.splitTextToSize(text, maxW - indent);
    for (const line of wrapped) {
      checkPage(size * 0.5);
      doc.text(line, margin + indent, y);
      y += size * 0.45;
    }
    y += 1.5;
  };

  const addHRule = () => {
    checkPage(6);
    y += 2;
    doc.setDrawColor(180, 180, 180);
    doc.line(margin, y, pageW - margin, y);
    y += 4;
  };

  const addLegendBox = () => {
    checkPage(40);
    doc.setFillColor(30, 30, 50);
    doc.setDrawColor(80, 80, 120);
    const boxY = y;
    doc.rect(margin, boxY, maxW, 38, 'FD');
    y = boxY + 4;
    addLine('Scoring Key', 9, true, [160, 180, 255], 3);
    const rows = [
      'CC = Strongly consistent (evidence directly predicted by hypothesis)',
      'C  = Consistent (evidence compatible with hypothesis)',
      'N  = Neutral (evidence neither supports nor contradicts)',
      'I  = Inconsistent (evidence difficult to reconcile with hypothesis) — 1 pt',
      'II = Strongly inconsistent (evidence directly contradicts hypothesis) — 2 pts',
      'Highest inconsistency count = least supported hypothesis.',
    ];
    for (const row of rows) addLine(row, 8, false, [200, 210, 240], 3);
    y += 2;
  };

  // Build project markdown then render section-by-section through the PDF
  // (rather than rendering markdown lines, we render the same data directly
  // to have full control over formatting and avoid the markdown pipe issue)

  const { cbef, ach, auditLog, title, author } = project;
  const cMap = constraintLabelMap(project);
  const allEvidence = [...(cbef.step6.evidenceItems || []), ...(ach.step8.additionalEvidence || [])];
  const hypotheses = ach.step7.hypotheses || [];

  // Title
  addLine(title, 20, true, [60, 80, 200]);
  addLine(`Author: ${author || 'Unknown'}   |   Domain: ${cbef.step1.domain}`, 9, false, [120, 120, 160]);
  addLine(`Generated: ${new Date().toISOString()}`, 8, false, [100, 100, 100]);
  y += 2;

  addHRule();
  addLine('Methodology', 13, true, [50, 80, 180]);
  addLine(
    'Generated using the CBEF->ACH Double-Blind Constraint and Hypothesis Evaluator (DBCHE). ' +
    'Evidence was generated blind to hypotheses (Stage 1: CBEF), and hypotheses were evaluated blind to evidence source (Stage 2: ACH). ' +
    'See Copas (2026h, 2026k) for the underlying methodology.',
    9, false, [150, 150, 150]
  );

  // Stage 1
  addHRule();
  addLine('Stage 1: CBEF — Constraint-Based Evaluation Framework', 14, true, [60, 100, 200]);
  y += 2;

  addLine('Step 1: Problem Statement', 11, true, [80, 120, 200]);
  addLine(`Claim under evaluation: ${cbef.step1.claim}`, 9);
  addLine(`Scope (included): ${cbef.step1.scopeIncluded}`, 9);
  if (cbef.step1.scopeExcluded) addLine(`Scope (excluded): ${cbef.step1.scopeExcluded}`, 9);
  if (cbef.step1.sourceRestriction) addLine(`Source restriction: ${cbef.step1.sourceRestriction}`, 9);
  y += 2;

  addLine('Steps 2-3: Constraints and Parameters', 11, true, [80, 120, 200]);
  (cbef.step2.constraints || []).forEach((c, i) => {
    checkPage(20);
    addLine(`C${i + 1}: ${c.name} [${c.category}] — Unit: ${c.unit}`, 10, true);
    if (c.description) addLine(c.description, 9, false, [160, 160, 160]);
    // Bug 4: full source citation, no truncation
    addLine(`Conservative: ${c.conservative?.value || '—'}  |  Source: ${c.conservative?.source || '—'}`, 8, false, [180, 220, 180], 4);
    addLine(`Central:      ${c.central?.value || '—'}  |  Source: ${c.central?.source || '—'}`, 8, false, [180, 200, 255], 4);
    addLine(`Aggressive:   ${c.aggressive?.value || '—'}  |  Source: ${c.aggressive?.source || '—'}`, 8, false, [255, 180, 180], 4);
    y += 1;
  });

  addLine('Step 4: Scenario Modelling', 11, true, [80, 120, 200]);
  addLine(cbef.step4.userNotes || 'No notes recorded.', 9);
  y += 2;

  addLine('Step 5: Bottleneck Identification', 11, true, [80, 120, 200]);
  if (cbef.step5.userNotes) addLine(cbef.step5.userNotes, 9);
  for (const b of cbef.step5.bottlenecks || []) {
    // Bug 2: human-readable label
    const label = cMap[b.constraintId] || b.constraintId;
    addLine(`[${b.scenario}] ${label}: deficit ${b.deficitMagnitude}${b.convergent ? ' [CONVERGENT]' : ''}`, 9, false, [255, 180, 100], 4);
  }
  y += 2;

  addLine('Step 6: CBEF Evidence Items', 11, true, [80, 120, 200]);
  for (const e of cbef.step6.evidenceItems || []) {
    checkPage(12);
    addLine(`${e.id}  [${e.category}] [${e.confidence} confidence]`, 9, true);
    addLine(e.description, 9, false, [200, 200, 200], 4);
    addLine(`Source: ${e.source}`, 8, false, [150, 150, 150], 4);
  }
  if (cbef.lockedHash) {
    y += 2;
    addLine(`Stage 1 lock hash: ${cbef.lockedHash}`, 7, false, [100, 100, 100]);
    if (integrity) addLine(`Stage 1 integrity at export: ${describeIntegrity(integrity)}`, 7, false, [100, 100, 100]);
  }

  // Stage 2
  addHRule();
  addLine('Stage 2: ACH — Analysis of Competing Hypotheses', 14, true, [100, 60, 200]);
  y += 2;

  addLine('Step 7: Hypotheses', 11, true, [120, 80, 200]);
  for (const h of hypotheses) {
    checkPage(16);
    addLine(`${h.id}: ${h.label}`, 10, true, [180, 160, 255]);
    addLine(h.description, 9, false, [200, 200, 200], 4);
    if (h.assumptions) addLine(`Assumptions: ${h.assumptions}`, 8, false, [150, 150, 150], 4);
    y += 1;
  }

  addLine('Step 8: Additional Evidence', 11, true, [120, 80, 200]);
  if ((ach.step8.additionalEvidence || []).length === 0) {
    addLine('No additional evidence items.', 9, false, [150, 150, 150]);
  }
  for (const e of ach.step8.additionalEvidence || []) {
    checkPage(12);
    addLine(`${e.id}  [${e.category}]${e.contested ? ' [CONTESTED]' : ''}`, 9, true);
    addLine(e.description, 9, false, [200, 200, 200], 4);
    addLine(`Source: ${e.source}`, 8, false, [150, 150, 150], 4);
  }
  y += 2;

  // Bug 1: scoring legend box before matrix
  addLine('Step 9: Scoring Matrix', 11, true, [120, 80, 200]);
  y += 2;
  addLegendBox();
  y += 2;

  // Matrix — render as text rows (tables are hard in jsPDF without plugins)
  if (hypotheses.length && allEvidence.length) {
    const hLabels = hypotheses.map(h => h.id).join('  |  ');
    addLine(`Evidence item             ${hLabels}`, 8, true, [180, 180, 255]);
    for (const e of allEvidence) {
      checkPage(8);
      const cells = hypotheses.map(h => {
        const cell = ach.step9.matrix?.[`${e.id}__${h.id}`];
        return (cell?.score || '—').padEnd(4);
      }).join('  ');
      addLine(`${e.id.padEnd(12)} ${cells}  ${e.description.slice(0, 60)}${e.description.length > 60 ? '…' : ''}`, 8);
    }
    y += 2;
    addLine('Cell rationales:', 9, true);
    for (const e of allEvidence) {
      for (const h of hypotheses) {
        const cell = ach.step9.matrix?.[`${e.id}__${h.id}`];
        if (cell?.rationale) {
          checkPage(10);
          addLine(`${e.id} x ${h.id} [${cell.score}]: ${cell.rationale}`, 8, false, [190, 190, 190], 4);
        }
      }
    }
  }
  y += 2;

  // Sensitivity analysis
  addLine('Step 11: Sensitivity Analysis', 11, true, [120, 80, 200]);
  if (ach.step11.results) {
    const sr = ach.step11.results;
    for (const key of ['testA', 'testB', 'testC', 'testD', 'testE', 'testF']) {
      const t = sr[key];
      if (!t) continue;
      checkPage(12);
      const robustStr = key === 'testD'
        ? (t.anyChangedRanking ? 'Some changed' : 'All preserved')
        : (t.preserved ? 'Robust' : 'Not robust');
      addLine(`${t.label}  —  ${robustStr}`, 9, true, t.preserved || (key === 'testD' && !t.anyChangedRanking) ? [100, 200, 120] : [220, 100, 100]);
      addLine(t.description, 8, false, [160, 160, 160], 4);
      if (key === 'testF' && t.margin !== null) {
        addLine(`Floor margin: ${t.margin} point(s)`, 8, false, [200, 200, 100], 4);
      }
    }
    // Test H runs
    const testHRuns = ach.step11?.testHRuns || [];
    if (testHRuns.length) {
      // Not-degradable runs (no numeric value) are excluded from the tested count.
      const isDegradable = (run) => (run.status ? run.status !== 'not_degradable' : true);
      const testedCount = testHRuns.filter(isDegradable).length;
      addLine(`Test H: Degrade Key Parameter — ${testedCount} tested, ${testHRuns.length} run(s) total`, 9, true, [200, 160, 80]);
      for (const run of testHRuns) {
        checkPage(20);
        addLine(`Parameter: ${run.constraintLabel} (${run.scenario})`, 8, true, [200, 180, 120], 4);
        if (!isDegradable(run)) {
          addLine(`Original value: ${run.originalValue || '(none)'}`, 8, false, [180, 180, 180], 8);
          addLine('Not degradable - no numeric value present; no robustness verdict applies.', 8, false, [150, 160, 175], 8);
          continue;
        }
        addLine(`${run.originalValue} -> ${run.degradedValue} (/${run.factor}x)`, 8, false, [180, 180, 180], 8);
        addLine(`Deficit persists: ${run.deficitPersists ? 'Yes' : 'No'}  |  Ranking preserved: ${run.preserved ? 'Yes' : 'No'}`, 8, false, run.preserved ? [100, 200, 120] : [220, 100, 100], 8);
        if (!run.deficitPersists && run.affectedItems.length) {
          addLine(`Affected items rescored to N: ${run.affectedItems.join(', ')}`, 8, false, [200, 180, 100], 8);
        }
      }
    }

    // Priority 3: margin interpretation note
    const testF = sr.testF;
    if (testF && testF.margin !== null) {
      y += 3;
      checkPage(20);
      doc.setFillColor(20, 30, 20);
      doc.setDrawColor(80, 130, 80);
      const noteY = y;
      doc.rect(margin, noteY, maxW, 22, 'FD');
      y = noteY + 3;
      addLine('Note on margin interpretation', 8, true, [150, 220, 150], 3);
      addLine(
        `A floor margin of ${testF.margin} pt(s) means the least supported hypothesis remains ` +
        `${testF.margin} pt(s) above the next under maximum adjustment. A margin that survives Test F ` +
        `is considered robust regardless of absolute size.`,
        8, false, [180, 220, 180], 3
      );
      y += 2;
    }
  } else {
    addLine('Sensitivity analysis not yet run.', 9, false, [150, 150, 150]);
  }

  // Audit trail
  addHRule();
  addLine('Audit Trail', 11, true, [100, 100, 150]);
  for (const entry of auditLog || []) {
    addLine(`${new Date(entry.ts).toISOString()}  |  ${entry.action}  |  ${entry.detail}`, 7, false, [120, 120, 120]);
  }

  return doc;
}

export async function downloadMarkdown(project) {
  const md = generateMarkdown(project, await verifyStage1(project));
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.title.replace(/\s+/g, '_')}_DBCHE.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadPDF(project) {
  const doc = generatePDF(project, await verifyStage1(project));
  doc.save(`${project.title.replace(/\s+/g, '_')}_DBCHE.pdf`);
}

export function exportJSON(project) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.title.replace(/\s+/g, '_')}_DBCHE.json`;
  a.click();
  URL.revokeObjectURL(url);
}
