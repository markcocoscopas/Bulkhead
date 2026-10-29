// Tests for the Test H "Degrade Key Parameter" three-way status reporting.
// Run with: npm test  (Node's built-in test runner — no dependencies).
//
// Background: constraint tables deliberately leave cells unbound where no
// defensible published value exists. Those unbound cells must be reported as
// "not degradable", NOT silently as "robust/insensitive". These tests pin that
// behaviour so a later regex change can't quietly reroute the two categories.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDegradeParameterTest, rankHypotheses, compareRankings } from './sensitivity.js';

// Minimal project fixture. `aggressiveValue` is injected so each test can vary
// only the cell under scrutiny while everything else stays valid.
function makeProject(aggressiveValue) {
  return {
    cbef: {
      step2: {
        constraints: [
          {
            id: 'c1',
            name: 'Payload mass ceiling',
            conservative: { value: '100', source: 'ref-a' },
            central: { value: '150', source: 'ref-b' },
            aggressive: { value: aggressiveValue, source: aggressiveValue ? 'ref-c' : '' },
          },
        ],
      },
      step6: { evidenceItems: [{ id: 'E1', description: 'evidence one' }] },
    },
    ach: {
      step7: { hypotheses: [{ id: 'H1', label: 'h one' }, { id: 'H2', label: 'h two' }] },
      step8: { additionalEvidence: [] },
      step9: {
        matrix: {
          E1__H1: { score: 'II' },
          E1__H2: { score: 'N' },
        },
      },
    },
  };
}

// Required case: an empty aggressive_value must report not-degradable, never a
// robustness verdict — and the empty string must survive uncoerced (no 0, no null).
test('empty aggressive_value reports not_degradable, not a robustness verdict', () => {
  const project = makeProject('');
  const result = runDegradeParameterTest(project, 'c1', 'aggressive', 10, true, []);

  assert.equal(result.status, 'not_degradable');
  assert.notEqual(result.status, 'degraded_held');
  assert.notEqual(result.status, 'degraded_shifted');

  // No coercion: an absent value stays an empty string.
  assert.equal(result.originalValue, '');
  assert.equal(result.degradedValue, '');
});

// Guard against a future regex change accidentally routing a valid, populated
// value into the not_degradable branch — the silent failure that would look
// like a genuine "unbound parameter" finding.
test('populated aggressive_value never reports not_degradable', () => {
  const project = makeProject('5600 g');
  const result = runDegradeParameterTest(project, 'c1', 'aggressive', 10, true, []);

  assert.notEqual(result.status, 'not_degradable');
  assert.ok(
    result.status === 'degraded_held' || result.status === 'degraded_shifted',
    `expected a degraded_* status, got ${result.status}`,
  );
  // The leading number was extracted and divided (5600 / 10 -> 560).
  assert.match(result.degradedValue, /560/);
});

// A value with a thousands separator must actually be degraded in the output.
// Before the fix, numMatch was computed on the comma-stripped string but the
// substitution ran against the original, so "5,600 g" came back unchanged.
test('thousands-separated value is degraded, not left unchanged', () => {
  const project = makeProject('5,600 g');
  const result = runDegradeParameterTest(project, 'c1', 'aggressive', 10, true, []);

  assert.notEqual(result.status, 'not_degradable');
  // 5,600 / 10 -> 560. The degraded value must differ from the original.
  assert.notEqual(result.degradedValue, result.originalValue);
  assert.match(result.degradedValue, /560/);
});

// ── rankHypotheses: dense ranking with ties ─────────────────────────────

test('rankHypotheses assigns dense ranks — no ties', () => {
  const result = rankHypotheses({ H1: 0, H2: 1, H3: 3 });
  assert.deepEqual(result.map(h => ({ id: h.id, rank: h.rank })), [
    { id: 'H1', rank: 1 },
    { id: 'H2', rank: 2 },
    { id: 'H3', rank: 3 },
  ]);
});

test('rankHypotheses groups tied scores under the same rank', () => {
  const result = rankHypotheses({ H1: 0, H2: 0, H3: 2, H4: 2 });
  assert.deepEqual(result.map(h => ({ id: h.id, rank: h.rank })), [
    { id: 'H1', rank: 1 },
    { id: 'H2', rank: 1 },
    { id: 'H3', rank: 2 },
    { id: 'H4', rank: 2 },
  ]);
});

test('rankHypotheses: all tied → all rank 1', () => {
  const result = rankHypotheses({ H1: 0, H2: 0, H3: 0 });
  assert.ok(result.every(h => h.rank === 1));
});

// ── compareRankings: three-way outcome ──────────────────────────────────

test('compareRankings returns preserved when rank groups match', () => {
  const before = rankHypotheses({ H1: 0, H2: 1, H3: 3 });
  const after  = rankHypotheses({ H1: 0, H2: 1, H3: 3 });
  assert.equal(compareRankings(before, after), 'preserved');
});

test('compareRankings returns preserved when ties exist in both and match', () => {
  const before = rankHypotheses({ H1: 0, H2: 0, H3: 3 });
  const after  = rankHypotheses({ H1: 0, H2: 0, H3: 3 });
  assert.equal(compareRankings(before, after), 'preserved');
});

test('compareRankings returns collapsed_to_tie when distinct ranks merge', () => {
  // Before: H1=0(rank 1), H2=1(rank 2), H3=3(rank 3)
  // After:  H1=0(rank 1), H2=0(rank 1), H3=3(rank 2)
  // H1 and H2 had distinct ranks (1 vs 2), now share rank 1.
  const before = rankHypotheses({ H1: 0, H2: 1, H3: 3 });
  const after  = rankHypotheses({ H1: 0, H2: 0, H3: 3 });
  assert.equal(compareRankings(before, after), 'collapsed_to_tie');
});

test('compareRankings returns collapsed_to_tie for full collapse to zero', () => {
  // The Test C scenario: worst hypothesis drops to 0, tying with everything.
  const before = rankHypotheses({ H1: 0, H2: 1, H3: 2, H4: 3 });
  const after  = rankHypotheses({ H1: 0, H2: 0, H3: 0, H4: 0 });
  assert.equal(compareRankings(before, after), 'collapsed_to_tie');
});

test('compareRankings returns changed when ranking order shifts without new ties', () => {
  const before = rankHypotheses({ H1: 0, H2: 1, H3: 3 });
  const after  = rankHypotheses({ H1: 2, H2: 1, H3: 0 });
  assert.equal(compareRankings(before, after), 'changed');
});

test('compareRankings returns changed when different-length rankings', () => {
  const before = rankHypotheses({ H1: 0, H2: 1 });
  const after  = rankHypotheses({ H1: 0, H2: 1, H3: 2 });
  assert.equal(compareRankings(before, after), 'changed');
});

// ── Test H with rankOutcome ─────────────────────────────────────────────

test('Test H reports rankOutcome alongside preserved', () => {
  const project = makeProject('5600 g');
  const result = runDegradeParameterTest(project, 'c1', 'aggressive', 10, true, []);
  assert.ok('rankOutcome' in result, 'result must include rankOutcome field');
  assert.ok(
    ['preserved', 'changed', 'collapsed_to_tie'].includes(result.rankOutcome),
    `rankOutcome must be one of the three valid values, got ${result.rankOutcome}`,
  );
  // preserved and rankOutcome must agree
  assert.equal(result.preserved, result.rankOutcome === 'preserved');
});
