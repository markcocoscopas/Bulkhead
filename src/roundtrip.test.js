// Round-trip verification: export JSON → reimport → recalculate → compare.
// Confirms that the full-project JSON export produces identical analytical
// results when reimported, including tie-aware ranking outcomes.
//
// Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAllSensitivityTests, rankHypotheses, computeTotals, compareRankings, runDegradeParameterTest } from './sensitivity.js';

// Build a complete project with enough data to exercise all sensitivity tests.
function makeRoundtripProject() {
  return {
    title: 'Round-trip Verification',
    author: 'Test',
    cbef: {
      locked: true,
      lockedAt: 1700000000000,
      lockedHash: 'abc123',
      step1: {
        locked: true, domain: 'test', claim: 'test claim',
        scopeIncluded: 'everything', scopeExcluded: 'nothing',
        sourceRestriction: 'none', confirmedAt: 1700000000000,
      },
      step2: {
        locked: true,
        constraints: [
          {
            id: 'c1', name: 'Labour', category: 'labour', unit: 'workers',
            description: 'total workforce',
            conservative: { value: '25000', source: 'Smith 2020' },
            central: { value: '20000', source: 'Jones 2019' },
            aggressive: { value: '15000', source: 'Estimate' },
          },
          {
            id: 'c2', name: 'Material throughput', category: 'material', unit: 'blocks/day',
            description: 'quarry output',
            conservative: { value: '340', source: 'Auth 2021' },
            central: { value: '280', source: 'Mainstream' },
            aggressive: { value: '', source: '' }, // Not degradable
          },
        ],
      },
      step3: { locked: true },
      step4: { userNotes: 'scenario notes' },
      step5: {
        userNotes: 'bottleneck notes',
        bottlenecks: [
          { id: 'b1', constraintId: 'c1', deficitMagnitude: '18%', scenario: 'central', convergent: false, notes: '' },
        ],
      },
      step6: {
        locked: true,
        evidenceItems: [
          { id: 'CBEF-001', description: 'Block throughput deficit', source: 'Smith 2020', category: 'material', confidence: 'high' },
          { id: 'CBEF-002', description: 'Labour shortfall', source: 'Jones 2019', category: 'labour', confidence: 'medium' },
          { id: 'CBEF-003', description: 'Tool consumption rate', source: 'Auth 2021', category: 'technological', confidence: 'high' },
        ],
      },
    },
    ach: {
      step7: {
        locked: true,
        hypotheses: [
          { id: 'H1', label: 'Orthodox', description: 'Standard method', assumptions: 'ramp feasibility' },
          { id: 'H2', label: 'Extended time', description: 'Longer than one reign', assumptions: 'date uncertainty' },
          { id: 'H3', label: 'Advanced tech', description: 'Unknown techniques', assumptions: 'no trace' },
        ],
      },
      step8: {
        additionalEvidence: [
          { id: 'E-001', description: 'Workers Village archaeology', source: 'Lehner 2002', category: 'archaeological', contested: false, correlationClusterId: '' },
          { id: 'E-002', description: 'No ramp found', source: 'Hawass 2010', category: 'negative', contested: true, correlationClusterId: '' },
        ],
        correlationClusters: [{ items: ['CBEF-001', 'CBEF-002'] }],
      },
      step9: {
        locked: true,
        matrix: {
          'CBEF-001__H1': { score: 'I', rationale: 'deficit under orthodox' },
          'CBEF-001__H2': { score: 'N', rationale: 'neutral if extended' },
          'CBEF-001__H3': { score: 'N', rationale: 'neutral with tech' },
          'CBEF-002__H1': { score: 'I', rationale: 'labour gap' },
          'CBEF-002__H2': { score: 'N', rationale: 'spread over time' },
          'CBEF-002__H3': { score: 'N', rationale: 'reduced need' },
          'CBEF-003__H1': { score: 'II', rationale: 'unsustainable copper' },
          'CBEF-003__H2': { score: 'I', rationale: 'still problematic' },
          'CBEF-003__H3': { score: 'N', rationale: 'different tools' },
          'E-001__H1': { score: 'C', rationale: 'supports workforce' },
          'E-001__H2': { score: 'N', rationale: 'compatible' },
          'E-001__H3': { score: 'N', rationale: 'compatible' },
          'E-002__H1': { score: 'I', rationale: 'ramp expected but missing' },
          'E-002__H2': { score: 'I', rationale: 'also expected ramp' },
          'E-002__H3': { score: 'CC', rationale: 'predicted by no-ramp tech' },
        },
      },
      step10: { notes: '' },
      step11: { results: null, testHRuns: [] },
      step12: { generatedAt: null },
    },
    auditLog: [
      { ts: 1700000000000, action: 'Project created', detail: 'Round-trip Verification' },
    ],
  };
}

test('round-trip: JSON serialise → parse produces identical sensitivity results', () => {
  const original = makeRoundtripProject();

  // Run sensitivity on original
  const originalResults = runAllSensitivityTests(original);

  // Simulate export → reimport via JSON round-trip
  const exported = JSON.stringify(original);
  const reimported = JSON.parse(exported);

  // Strip id (as ProjectHome.jsx does on import)
  delete reimported.id;

  // Recalculate on reimported data
  const reimportedResults = runAllSensitivityTests(reimported);

  // Compare standard tests
  for (const key of ['testA', 'testB', 'testC', 'testE', 'testF']) {
    const orig = originalResults[key];
    const re = reimportedResults[key];
    if (!orig && !re) continue;
    assert.ok(orig && re, `${key} must exist in both`);
    assert.equal(re.rankOutcome, orig.rankOutcome, `${key} rankOutcome must match`);
    assert.equal(re.preserved, orig.preserved, `${key} preserved must match`);
    assert.deepEqual(re.scoresBefore, orig.scoresBefore, `${key} scoresBefore must match`);
    assert.deepEqual(re.scoresAfter, orig.scoresAfter, `${key} scoresAfter must match`);

    // Verify ranking arrays match
    assert.equal(re.before.length, orig.before.length, `${key} before ranking length`);
    for (let i = 0; i < orig.before.length; i++) {
      assert.equal(re.before[i].id, orig.before[i].id, `${key} before[${i}].id`);
      assert.equal(re.before[i].score, orig.before[i].score, `${key} before[${i}].score`);
      assert.equal(re.before[i].rank, orig.before[i].rank, `${key} before[${i}].rank`);
    }
    if (orig.after) {
      assert.equal(re.after.length, orig.after.length, `${key} after ranking length`);
      for (let i = 0; i < orig.after.length; i++) {
        assert.equal(re.after[i].id, orig.after[i].id, `${key} after[${i}].id`);
        assert.equal(re.after[i].score, orig.after[i].score, `${key} after[${i}].score`);
        assert.equal(re.after[i].rank, orig.after[i].rank, `${key} after[${i}].rank`);
      }
    }

    if (key === 'testF') {
      assert.equal(re.margin, orig.margin, 'testF margin must match');
      assert.equal(re.floorScore, orig.floorScore, 'testF floorScore must match');
    }
  }

  // Compare testD
  assert.equal(reimportedResults.testD.anyChangedRanking, originalResults.testD.anyChangedRanking, 'testD anyChangedRanking');
  for (const [hId, origR] of Object.entries(originalResults.testD.perHypothesis)) {
    const reR = reimportedResults.testD.perHypothesis[hId];
    assert.ok(reR, `testD.${hId} must exist in reimported`);
    assert.equal(reR.rankOutcome, origR.rankOutcome, `testD.${hId} rankOutcome`);
  }
});

test('round-trip: Test H produces identical results on reimported data', () => {
  const original = makeRoundtripProject();
  const reimported = JSON.parse(JSON.stringify(original));

  // Run Test H on both
  const origResult = runDegradeParameterTest(original, 'c1', 'central', 10, true, []);
  const reResult = runDegradeParameterTest(reimported, 'c1', 'central', 10, true, []);

  assert.equal(reResult.status, origResult.status, 'status must match');
  assert.equal(reResult.rankOutcome, origResult.rankOutcome, 'rankOutcome must match');
  assert.equal(reResult.preserved, origResult.preserved, 'preserved must match');
  assert.equal(reResult.originalValue, origResult.originalValue, 'originalValue');
  assert.equal(reResult.degradedValue, origResult.degradedValue, 'degradedValue');
});

test('round-trip: not-degradable parameter remains not-degradable after reimport', () => {
  const original = makeRoundtripProject();
  const reimported = JSON.parse(JSON.stringify(original));

  // c2 aggressive has empty value — not degradable
  const origResult = runDegradeParameterTest(original, 'c2', 'aggressive', 10, true, []);
  const reResult = runDegradeParameterTest(reimported, 'c2', 'aggressive', 10, true, []);

  assert.equal(origResult.status, 'not_degradable');
  assert.equal(reResult.status, 'not_degradable');
});

test('round-trip: tied rankings are preserved, not silently broken', () => {
  const project = makeRoundtripProject();
  // Force H2 and H3 to have identical scores
  project.ach.step9.matrix['CBEF-003__H2'] = { score: 'N', rationale: 'made neutral' };
  // Now H2: I(CBEF-002) + I(E-002) = 2 total if no contested removal, but let's check direct
  const allEv = [...project.cbef.step6.evidenceItems, ...project.ach.step8.additionalEvidence];
  const hIds = project.ach.step7.hypotheses.map(h => h.id);
  const eIds = allEv.map(e => e.id);

  const totals = computeTotals(project.ach.step9.matrix, eIds, hIds);
  const ranking = rankHypotheses(totals);

  // Serialise and deserialise
  const reimported = JSON.parse(JSON.stringify(project));
  const totals2 = computeTotals(reimported.ach.step9.matrix, eIds, hIds);
  const ranking2 = rankHypotheses(totals2);

  // Totals must be identical
  assert.deepEqual(totals2, totals, 'totals must be identical after round-trip');

  // Rankings must be identical, including rank numbers
  for (let i = 0; i < ranking.length; i++) {
    assert.equal(ranking2[i].id, ranking[i].id, `ranking[${i}].id`);
    assert.equal(ranking2[i].score, ranking[i].score, `ranking[${i}].score`);
    assert.equal(ranking2[i].rank, ranking[i].rank, `ranking[${i}].rank`);
  }

  // compareRankings must agree
  assert.equal(compareRankings(ranking, ranking2), 'preserved');
});

test('round-trip: sensitivity results with ties report collapsed_to_tie correctly', () => {
  const project = makeRoundtripProject();
  // Make all hypotheses score identically: all cells N
  for (const key of Object.keys(project.ach.step9.matrix)) {
    project.ach.step9.matrix[key] = { score: 'N', rationale: 'neutral' };
  }
  // Now add one contested I for H1 so baseline has H1 different
  project.ach.step9.matrix['E-002__H1'] = { score: 'I', rationale: 'contested' };

  const results = runAllSensitivityTests(project);

  // Test A removes contested E-002. After removal, H1 drops to 0 like the rest → collapse.
  assert.ok(results.testA, 'testA must exist');
  assert.equal(results.testA.rankOutcome, 'collapsed_to_tie',
    'removing the sole differentiator must report collapsed_to_tie');

  // Round-trip the results structure itself
  const serialised = JSON.stringify(results);
  const deserialised = JSON.parse(serialised);
  assert.equal(deserialised.testA.rankOutcome, 'collapsed_to_tie',
    'collapsed_to_tie must survive JSON serialisation');
});
