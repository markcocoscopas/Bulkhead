// Tests for project migration and import validation. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db, emptyProject, migrateProject, validateProjectFile, SCHEMA_VERSION } from './db.js';

test('new projects carry the current schema version', () => {
  assert.equal(emptyProject().schemaVersion, SCHEMA_VERSION);
});

test('migrateProject fills missing fields without changing existing values', () => {
  const old = { title: 'Old', cbef: { locked: true, lockedHash: 'abc', step1: { claim: 'keep me' } }, ach: {} };
  const m = migrateProject(old);
  assert.equal(m.schemaVersion, SCHEMA_VERSION);
  assert.equal(m.title, 'Old');
  assert.equal(m.cbef.lockedHash, 'abc');
  assert.equal(m.cbef.step1.claim, 'keep me');
  assert.ok(Array.isArray(m.auditLog));
  assert.ok(Array.isArray(m.cbef.step6.evidenceItems));
  assert.ok(Array.isArray(m.ach.step7.hypotheses));
});

test('migrateProject does not alter the evidence items of a locked project', () => {
  const items = [{ id: 'CBEF-001', description: 'x' }];
  const m = migrateProject({ cbef: { locked: true, step6: { evidenceItems: items } }, ach: {} });
  assert.deepEqual(m.cbef.step6.evidenceItems, items);
});

test('validateProjectFile accepts a well-formed project', () => {
  assert.doesNotThrow(() => validateProjectFile(emptyProject()));
});

test('validateProjectFile rejects malformed or foreign files', () => {
  assert.throws(() => validateProjectFile(null), /Invalid Bulkhead/);
  assert.throws(() => validateProjectFile([]), /Invalid Bulkhead/);
  assert.throws(() => validateProjectFile({ cbef: {} }), /Invalid Bulkhead/);
  assert.throws(() => validateProjectFile({ cbef: { step6: { evidenceItems: 'x' } }, ach: {} }), /evidence items/);
  assert.throws(() => validateProjectFile({ cbef: {}, ach: {}, auditLog: 'x' }), /audit log/);
});

test('validateProjectFile rejects projects from a newer schema', () => {
  assert.throws(() => validateProjectFile({ ...emptyProject(), schemaVersion: SCHEMA_VERSION + 1 }), /newer version/);
});

test('a project locked by the previous release still opens and verifies after migration', async () => {
  const { hashString, verifyStage1 } = await import('./integrity.js');
  const items = [{ id: 'CBEF-001', description: 'x', source: 's', category: 'material', confidence: 'high' }];
  // Shape written by the previous release: no schemaVersion, no lockedHashScope,
  // hash taken over the evidence items only.
  const saved = {
    title: 'Saved before this release',
    cbef: { locked: true, lockedAt: 1, lockedHash: await hashString(JSON.stringify(items)), step6: { locked: true, evidenceItems: items } },
    ach: {},
  };
  const before = JSON.stringify(saved);
  const migrated = migrateProject(saved);
  assert.equal(JSON.stringify(saved), before, 'migration must not mutate the stored object');
  assert.equal((await verifyStage1(migrated)).status, 'legacy_verified');
  assert.deepEqual(migrated.cbef.step6.evidenceItems, items);
});

test('the browser database keeps its original name so saved projects stay visible', () => {
  // The tool was renamed from DBCHE to Bulkhead, but projects already saved in
  // users' browsers live in a database called 'dbche'. Do not rename it without
  // writing a migration that copies the data across.
  assert.equal(db.name, 'dbche');
  assert.equal(db.verno, 1);
});
