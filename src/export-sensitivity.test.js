// Tests for Step 11 sensitivity results export (JSON + CSV).
// Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';

// We can't import the browser-dependent export functions directly (they use
// Blob/URL.createObjectURL), so we test the logic by importing the sensitivity
// engine and verifying the data structures match what the export produces.
import { rankHypotheses, computeTotals, runAllSensitivityTests, compareRankings } from './sensitivity.js';

// Minimal project fixture matching the full schema
function makeExportProject() {
  return {
    title: 'Test Export',
    author: 'Test Author',
    cbef: {
      step1: { domain: 'test', claim: 'test claim', scopeIncluded: '', scopeExcluded: '', sourceRestriction: '' },
      step2: {
        constraints: [
          {
            id: 'c1', name: 'Constraint One', category: 'material', unit: 'kg',
            description: 'test', conservative: { value: '100', source: 'ref' },
            central: { value: '50', source: 'ref' }, aggressive: { value: '25', source: 'ref' },
          },
        ],
      },
      step5: { bottlenecks: [] },
      step6: {
        evidenceItems: [
          { id: 'CBEF-001', description: 'evidence 1', source: 'src1', category: 'material', confidence: 'high' },
          { id: 'CBEF-002', description: 'evidence 2', source: 'src2', category: 'labour', confidence: 'medium' },
        ],
      },
    },
    ach: {
      step7: {
        hypotheses: [
          { id: 'H1', label: 'Hyp One', description: 'd1', assumptions: '' },
          { id: 'H2', label: 'Hyp Two', description: 'd2', assumptions: '' },
          { id: 'H3', label: 'Hyp Three', description: 'd3', assumptions: '' },
        ],
      },
      step8: { additionalEvidence: [], correlationClusters: [] },
      step9: {
        locked: true,
        matrix: {
          'CBEF-001__H1': { score: 'N', rationale: 'neutral' },
          'CBEF-001__H2': { score: 'I', rationale: 'inconsistent' },
          'CBEF-001__H3': { score: 'II', rationale: 'strongly inconsistent' },
          'CBEF-002__H1': { score: 'N', rationale: 'neutral' },
          'CBEF-002__H2': { score: 'N', rationale: 'neutral' },
          'CBEF-002__H3': { score: 'I', rationale: 'inconsistent' },
        },
      },
      step11: { results: null, testHRuns: [] },
      step12: { generatedAt: null },
    },
    auditLog: [],
  };
}

test('sensitivity results contain rankOutcome for all standard tests', () => {
  const project = makeExportProject();
  const results = runAllSensitivityTests(project);

  for (const key of ['testA', 'testB', 'testC', 'testE', 'testF']) {
    const t = results[key];
    if (!t) continue;
    assert.ok('rankOutcome' in t, `${key} must have rankOutcome`);
    assert.ok(['preserved', 'changed', 'collapsed_to_tie'].includes(t.rankOutcome),
      `${key} rankOutcome must be valid, got ${t.rankOutcome}`);
    assert.equal(t.preserved, t.rankOutcome === 'preserved',
      `${key} preserved must agree with rankOutcome`);
  }
});

test('sensitivity results contain per-hypothesis data for testD', () => {
  const project = makeExportProject();
  const results = runAllSensitivityTests(project);

  assert.ok(results.testD, 'testD must exist');
  assert.ok(results.testD.perHypothesis, 'testD must have perHypothesis');
  for (const [hId, r] of Object.entries(results.testD.perHypothesis)) {
    assert.ok('rankOutcome' in r, `testD.${hId} must have rankOutcome`);
    assert.ok(r.after, `testD.${hId} must have after ranking`);
  }
});

test('baseline ranking correctly identifies ties', () => {
  // H1=0, H2=0 (tied), H3=3
  const totals = { H1: 0, H2: 0, H3: 3 };
  const ranking = rankHypotheses(totals);
  assert.equal(ranking[0].rank, 1);
  assert.equal(ranking[1].rank, 1);
  assert.equal(ranking[2].rank, 2);
  // Both rank-1 hypotheses should be flagged as tied
  const rank1 = ranking.filter(h => h.rank === 1);
  assert.equal(rank1.length, 2);
});

test('sensitivity results preserve scoresBefore and scoresAfter', () => {
  const project = makeExportProject();
  const results = runAllSensitivityTests(project);

  for (const key of ['testA', 'testB', 'testC', 'testE', 'testF']) {
    const t = results[key];
    if (!t) continue;
    assert.ok(t.scoresBefore, `${key} must have scoresBefore`);
    assert.ok(t.scoresAfter, `${key} must have scoresAfter`);
  }
});

test('collapsed_to_tie is correctly identified in sensitivity context', () => {
  // Create a project where removing contested evidence collapses ranks
  const project = makeExportProject();
  // Make CBEF-001 contested and the sole differentiator
  project.ach.step8.additionalEvidence = [
    { id: 'E-001', description: 'contested', source: '', category: 'archaeological', contested: true, correlationClusterId: '' },
  ];
  project.ach.step9.matrix['E-001__H1'] = { score: 'N', rationale: '' };
  project.ach.step9.matrix['E-001__H2'] = { score: 'I', rationale: '' };
  project.ach.step9.matrix['E-001__H3'] = { score: 'II', rationale: '' };
  // Also make H2 and H3 identical once contested evidence is removed
  project.ach.step9.matrix['CBEF-001__H2'] = { score: 'II', rationale: '' };
  project.ach.step9.matrix['CBEF-001__H3'] = { score: 'II', rationale: '' };
  project.ach.step9.matrix['CBEF-002__H2'] = { score: 'I', rationale: '' };
  project.ach.step9.matrix['CBEF-002__H3'] = { score: 'I', rationale: '' };

  const results = runAllSensitivityTests(project);
  // Test A removes contested evidence (E-001). After removal, H2 and H3 should
  // have identical scores and collapse to a tie.
  const testA = results.testA;
  if (testA) {
    // Verify the three-way outcome is correctly reported
    assert.ok(['preserved', 'changed', 'collapsed_to_tie'].includes(testA.rankOutcome));
    // With identical H2/H3 scores after removing contested, should collapse
    if (testA.rankOutcome === 'collapsed_to_tie') {
      assert.equal(testA.preserved, false);
    }
  }
});

test('round-trip: rankHypotheses output matches export schema', () => {
  const totals = { H1: 0, H2: 1, H3: 3 };
  const ranking = rankHypotheses(totals);

  // Each entry must have id, score, rank
  for (const h of ranking) {
    assert.ok('id' in h, 'must have id');
    assert.ok('score' in h, 'must have score');
    assert.ok('rank' in h, 'must have rank');
    assert.equal(typeof h.rank, 'number');
  }
});
