// Tests for Stage 1 integrity: canonical hashing and verification at THE WALL.
// Run with: npm test  (Node's built-in test runner, no dependencies).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalJSON,
  computeStage1Hash,
  computeLegacyEvidenceHash,
  verifyStage1,
  describeIntegrity,
  STAGE1_HASH_SCOPE,
} from './integrity.js';

function makeProject() {
  return {
    cbef: {
      locked: false,
      lockedAt: null,
      lockedHash: null,
      lockedHashScope: null,
      step1: { locked: true, domain: 'd', claim: 'c', scopeIncluded: 'in', scopeExcluded: 'out', sourceRestriction: '', confirmedAt: 1 },
      step2: { locked: true, constraints: [{ id: 'c1', name: 'Mass', conservative: { value: '100' } }] },
      step3: { locked: true },
      step4: { userNotes: 'scenario notes', scenarios: { conservative: {}, central: {}, aggressive: {} } },
      step5: { userNotes: 'bottleneck notes', bottlenecks: [{ id: 'b1', constraintId: 'c1', deficitMagnitude: '-5' }] },
      step6: { locked: false, evidenceItems: [{ id: 'CBEF-001', description: 'x', source: 's', category: 'material', confidence: 'high' }] },
    },
  };
}

async function lock(project, scope = STAGE1_HASH_SCOPE) {
  const hash = scope === STAGE1_HASH_SCOPE ? await computeStage1Hash(project) : await computeLegacyEvidenceHash(project);
  return {
    ...project,
    cbef: {
      ...project.cbef,
      step6: { ...project.cbef.step6, locked: true },
      locked: true,
      lockedAt: 1,
      lockedHash: hash,
      lockedHashScope: scope === STAGE1_HASH_SCOPE ? scope : null,
    },
  };
}

test('canonicalJSON is independent of key order', () => {
  assert.equal(canonicalJSON({ b: 1, a: { d: 2, c: [1, { z: 1, y: 2 }] } }), canonicalJSON({ a: { c: [1, { y: 2, z: 1 }], d: 2 }, b: 1 }));
});

test('canonicalJSON distinguishes different content', () => {
  assert.notEqual(canonicalJSON({ a: 1 }), canonicalJSON({ a: 2 }));
  assert.notEqual(canonicalJSON({ a: [1, 2] }), canonicalJSON({ a: [2, 1] }));
});

test('an unlocked project has nothing to verify', async () => {
  assert.equal((await verifyStage1(makeProject())).status, 'not_locked');
});

test('a freshly locked project verifies', async () => {
  const r = await verifyStage1(await lock(makeProject()));
  assert.equal(r.status, 'verified');
  assert.equal(r.scope, STAGE1_HASH_SCOPE);
});

test('the hash does not depend on key creation order', async () => {
  const a = makeProject();
  const b = makeProject();
  b.cbef.step5 = { bottlenecks: b.cbef.step5.bottlenecks, userNotes: b.cbef.step5.userNotes };
  assert.equal(await computeStage1Hash(a), await computeStage1Hash(b));
});

test('lock flags and step 6 lock state do not change the hash', async () => {
  const a = makeProject();
  const b = makeProject();
  b.cbef.step1.locked = false;
  b.cbef.step6.locked = true;
  assert.equal(await computeStage1Hash(a), await computeStage1Hash(b));
});

test('editing an evidence item after the lock fails verification', async () => {
  const p = await lock(makeProject());
  p.cbef.step6.evidenceItems[0].description = 'changed';
  assert.equal((await verifyStage1(p)).status, 'failed');
});

test('editing a constraint after the lock fails verification', async () => {
  const p = await lock(makeProject());
  p.cbef.step2.constraints[0].conservative.value = '999';
  assert.equal((await verifyStage1(p)).status, 'failed');
});

test('editing the problem statement after the lock fails verification', async () => {
  const p = await lock(makeProject());
  p.cbef.step1.claim = 'a different claim';
  assert.equal((await verifyStage1(p)).status, 'failed');
});

test('editing bottlenecks or scenario notes after the lock fails verification', async () => {
  const a = await lock(makeProject());
  a.cbef.step5.bottlenecks[0].deficitMagnitude = '-50';
  assert.equal((await verifyStage1(a)).status, 'failed');
  const b = await lock(makeProject());
  b.cbef.step4.userNotes = 'rewritten after the fact';
  assert.equal((await verifyStage1(b)).status, 'failed');
});

test('reordering or deleting evidence items fails verification', async () => {
  const base = makeProject();
  base.cbef.step6.evidenceItems.push({ id: 'CBEF-002', description: 'y', source: 's', category: 'material', confidence: 'low' });
  const reordered = await lock(base);
  reordered.cbef.step6.evidenceItems.reverse();
  assert.equal((await verifyStage1(reordered)).status, 'failed');
  const deleted = await lock(base);
  deleted.cbef.step6.evidenceItems.pop();
  assert.equal((await verifyStage1(deleted)).status, 'failed');
});

test('a forged hash value fails verification', async () => {
  const p = await lock(makeProject());
  p.cbef.lockedHash = '0'.repeat(64);
  assert.equal((await verifyStage1(p)).status, 'failed');
});

test('a locked project with no recorded hash is reported as not verifiable', async () => {
  const p = await lock(makeProject());
  p.cbef.lockedHash = null;
  assert.equal((await verifyStage1(p)).status, 'missing_hash');
});

test('a project locked before the scope existed verifies against the evidence-only hash', async () => {
  const p = await lock(makeProject(), 'legacy');
  const r = await verifyStage1(p);
  assert.equal(r.status, 'legacy_verified');
  assert.equal(r.scope, 'evidence-only');
});

test('a legacy lock still fails if evidence items are edited', async () => {
  const p = await lock(makeProject(), 'legacy');
  p.cbef.step6.evidenceItems[0].source = 'tampered';
  assert.equal((await verifyStage1(p)).status, 'failed');
});

test('describeIntegrity gives a message for every status', () => {
  for (const status of ['verified', 'legacy_verified', 'missing_hash', 'failed', 'not_locked']) {
    assert.ok(describeIntegrity({ status }).length > 0);
  }
  assert.match(describeIntegrity({ status: 'failed' }), /FAILED/);
});
