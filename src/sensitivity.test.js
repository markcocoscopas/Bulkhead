// Tests for the Test H "Degrade Key Parameter" three-way status reporting.
// Run with: npm test  (Node's built-in test runner — no dependencies).
//
// Background: constraint tables deliberately leave cells unbound where no
// defensible published value exists. Those unbound cells must be reported as
// "not degradable", NOT silently as "robust/insensitive". These tests pin that
// behaviour so a later regex change can't quietly reroute the two categories.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDegradeParameterTest } from './sensitivity.js';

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
