// Tests for export formatting of Test H (Degrade Key Parameter) results.
// Run with: npm test  (Node's built-in test runner — no dependencies).
//
// Background: the degraded value is what a JOSS reviewer actually reads in the
// exported report. A comma-thousands value ("5,600 g") is classified correctly
// as degradable, but before the fix its *rendered* degraded value came back
// identical to the original because the substitution ran against the comma
// string. The unit tests in sensitivity.test.js pin the computed field; this
// pins the export string that consumes it, so a regression in either the
// compute or the export template is caught.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMarkdown } from './export.js';
import { runDegradeParameterTest } from './sensitivity.js';

// A report-complete fixture: enough of every step populated that
// generateMarkdown renders without throwing, with a comma-thousands constraint
// wired through to a real Test H run. `step11.results` is set truthy because the
// export gates its Step 11 block (including Test H) on the standard-test results
// object being present, exactly as it is after Tests A–F have run.
function makeProject() {
  const project = {
    title: 'Export Formatting Fixture',
    author: 'test',
    cbef: {
      lockedHash: null,
      lockedAt: null,
      step1: { domain: 'test', claim: 'c', scopeIncluded: '', scopeExcluded: '', sourceRestriction: '' },
      step2: {
        constraints: [
          {
            id: 'c1',
            name: 'Payload mass ceiling',
            category: 'physical',
            unit: 'g',
            conservative: { value: '5,600 g', source: 'ref-a' },
            central: { value: '5,600 g', source: 'ref-b' },
            aggressive: { value: '5,600 g', source: 'ref-c' },
          },
        ],
      },
      step4: { userNotes: '' },
      step5: { userNotes: '', bottlenecks: [] },
      step6: { evidenceItems: [{ id: 'E1', description: 'evidence one', source: 's', category: 'x', confidence: 'high' }] },
    },
    ach: {
      step7: { hypotheses: [{ id: 'H1', label: 'h one', description: '' }, { id: 'H2', label: 'h two', description: '' }] },
      step8: { additionalEvidence: [] },
      step9: {
        matrix: {
          E1__H1: { score: 'II' },
          E1__H2: { score: 'N' },
        },
      },
      // Truthy so the export's Step 11 block renders (mirrors post-Tests-A–F state).
      step11: { results: { testA: { label: 'Test A', description: 'x', preserved: true } }, testHRuns: [] },
    },
    auditLog: [],
  };

  // Produce a real Test H run against the comma value, then attach it the way
  // Step11 does before saving (constraintLabel + scenario are added by the UI).
  const run = runDegradeParameterTest(project, 'c1', 'central', 10, true, []);
  run.constraintLabel = 'C1: Payload mass ceiling';
  run.scenario = 'central';
  project.ach.step11.testHRuns = [run];

  return project;
}

// The exported Markdown must show the degraded value actually reduced — the
// original keeps its comma, the degraded value reads "560 g", and the degraded
// line must not echo the original "5,600 g" (the pre-fix silent no-op).
test('Markdown export renders a comma-thousands degraded value as reduced', () => {
  const md = generateMarkdown(makeProject());

  assert.ok(md.includes('**Original value:** 5,600 g'), 'original value should retain its comma');
  assert.ok(md.includes('**Degraded value:** 560 g'), 'degraded value should be 560 g');
  assert.ok(
    !md.includes('**Degraded value:** 5,600 g'),
    'degraded value must not be left identical to the original',
  );
});
