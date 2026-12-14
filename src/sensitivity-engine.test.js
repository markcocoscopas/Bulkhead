// Tests for the standard sensitivity engine (Tests A-F), scoring totals,
// ranking and diagnosticity. Run with: npm test
//
// Fixture (inconsistency weights: I = 1, II = 2, CC/C/N = 0):
//   E1 (CBEF):                H1=C   H2=I   H3=II
//   E2 (CBEF):                H1=N   H2=II  H3=II
//   A1 (additional, contested): H1=II  H2=N   H3=I
// Base totals: H1 = 2, H2 = 3, H3 = 5 (lowest total = best supported).
// E1 and E2 form one correlation cluster.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  scoreVal,
  computeTotals,
  rankHypotheses,
  computeDiagnosticity,
  runAllSensitivityTests,
} from './sensitivity.js';

const H = ['H1', 'H2', 'H3'];

function cell(score) { return { score }; }

function makeMatrix() {
  return {
    E1__H1: cell('C'), E1__H2: cell('I'), E1__H3: cell('II'),
    E2__H1: cell('N'), E2__H2: cell('II'), E2__H3: cell('II'),
    A1__H1: cell('II'), A1__H2: cell('N'), A1__H3: cell('I'),
  };
}

function makeProject() {
  return {
    cbef: { step6: { evidenceItems: [{ id: 'E1', description: 'e1' }, { id: 'E2', description: 'e2' }] } },
    ach: {
      step7: { hypotheses: H.map(id => ({ id })) },
      step8: {
        additionalEvidence: [{ id: 'A1', description: 'a1', contested: true }],
        correlationClusters: [{ items: ['E1', 'E2'] }],
      },
      step9: { matrix: makeMatrix() },
    },
  };
}

test('scoreVal weights inconsistency only', () => {
  assert.deepEqual(['CC', 'C', 'N', 'I', 'II'].map(scoreVal), [0, 0, 0, 1, 2]);
  assert.equal(scoreVal(undefined), 0);
});

test('computeTotals sums inconsistency per hypothesis and ignores unscored cells', () => {
  assert.deepEqual(computeTotals(makeMatrix(), ['E1', 'E2', 'A1'], H), { H1: 2, H2: 3, H3: 5 });
  assert.deepEqual(computeTotals({}, ['E1'], H), { H1: 0, H2: 0, H3: 0 });
});

test('rankHypotheses puts the least inconsistent hypothesis first', () => {
  assert.deepEqual(rankHypotheses({ H1: 5, H2: 1, H3: 3 }).map(r => r.id), ['H2', 'H3', 'H1']);
});

test('Test A removes contested items only', () => {
  const r = runAllSensitivityTests(makeProject()).testA;
  assert.deepEqual(r.scoresBefore, { H1: 2, H2: 3, H3: 5 });
  assert.deepEqual(r.scoresAfter, { H1: 0, H2: 3, H3: 4 });
  assert.equal(r.preserved, true);
});

test('Test B collapses a cluster to its worst score per hypothesis', () => {
  const r = runAllSensitivityTests(makeProject()).testB;
  // E2 is dropped; E1 takes the worst of E1/E2 for each hypothesis (CC-equivalent, II, II).
  assert.deepEqual(r.scoresAfter, { H1: 2, H2: 2, H3: 3 });
});

test('Test C rescores I to N for the worst-ranked hypothesis only', () => {
  const r = runAllSensitivityTests(makeProject()).testC;
  assert.deepEqual(r.scoresAfter, { H1: 2, H2: 3, H3: 4 });
  assert.equal(r.preserved, true);
});

test('Test D reports a result for every hypothesis', () => {
  const r = runAllSensitivityTests(makeProject()).testD;
  assert.deepEqual(Object.keys(r.perHypothesis), H);
  assert.deepEqual(r.perHypothesis.H2.scoresAfter, { H1: 2, H2: 2, H3: 5 });
});

test('Test D reports a rank collapse into a tie as a change, not as preserved', () => {
  const r = runAllSensitivityTests(makeProject()).testD;
  // Being generous to H2 ties it with H1: distinct ranks merge, so the ranking is no longer preserved.
  assert.equal(r.perHypothesis.H2.rankOutcome, 'collapsed_to_tie');
  assert.equal(r.perHypothesis.H2.preserved, false);
  assert.equal(r.anyChangedRanking, true);
});

test('Test E equals tests A and B applied together', () => {
  const r = runAllSensitivityTests(makeProject()).testE;
  assert.deepEqual(r.scoresAfter, { H1: 0, H2: 2, H3: 2 });
});

test('Test F reports the margin between the two best hypotheses', () => {
  const r = runAllSensitivityTests(makeProject()).testF;
  assert.equal(r.floorScore, 0);
  assert.equal(r.margin, 2);
});

test('running the sensitivity tests does not modify the project matrix', () => {
  const p = makeProject();
  const before = JSON.stringify(p);
  runAllSensitivityTests(p);
  assert.equal(JSON.stringify(p), before);
});

test('computeDiagnosticity orders evidence by variance and reports range', () => {
  const all = [{ id: 'E1', description: 'e1' }, { id: 'E2', description: 'e2' }, { id: 'A1', description: 'a1' }];
  const d = computeDiagnosticity(makeMatrix(), all, H);
  assert.equal(d[0].id, 'E2');
  assert.ok(d.every(x => x.range === 2));
  assert.ok(d[0].variance >= d[1].variance && d[1].variance >= d[2].variance);
});
