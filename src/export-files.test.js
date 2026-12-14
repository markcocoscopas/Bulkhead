// Smoke test for every file-download export (CSV, JSON). Run with: npm test
//
// These functions build a file in the browser by way of a Blob and a temporary
// link. Here the browser pieces are replaced so the generated text can be read,
// which catches missing imports or helpers that a lint-clean build would not.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { emptyProject } from './db.js';
import { runAllSensitivityTests } from './sensitivity.js';
import {
  exportStep2CSV, exportStep5CSV, exportStep6CSV, exportStep7CSV, exportStep8CSV,
  exportStep9CSV, exportAuditLogCSV, exportSensitivityJSON, exportSensitivityCSV, exportJSON,
} from './export.js';

const original = {};
let downloads;

beforeEach(() => {
  downloads = [];
  for (const k of ['Blob', 'document']) original[k] = globalThis[k];
  original.create = URL.createObjectURL;
  original.revoke = URL.revokeObjectURL;
  globalThis.Blob = class { constructor(parts) { this.text = parts.join(''); } };
  URL.createObjectURL = blob => blob;
  URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement: () => {
      const a = { click() { downloads.push({ name: a.download, text: a.href.text }); } };
      return a;
    },
  };
});

afterEach(() => {
  globalThis.Blob = original.Blob;
  globalThis.document = original.document;
  URL.createObjectURL = original.create;
  URL.revokeObjectURL = original.revoke;
});

function makeProject() {
  const p = emptyProject({ title: 'Export Smoke Test', author: 'tester' });
  p.cbef.step2.constraints = [{
    id: 'c1', name: 'Mass', category: 'material', unit: 'kg', description: 'd',
    conservative: { value: '1', source: 'a' }, central: { value: '2', source: 'b' }, aggressive: { value: '3', source: 'c' },
  }];
  p.cbef.step5.bottlenecks = [{ id: 'b1', constraintId: 'c1', deficitMagnitude: '-4', scenario: 'central', convergent: false, notes: '' }];
  p.cbef.step6.evidenceItems = [
    { id: 'E1', description: 'one, with a comma', source: 's', category: 'material', confidence: 'high' },
    { id: 'E2', description: 'two', source: 's', category: 'labour', confidence: 'low' },
  ];
  p.ach.step7.hypotheses = [{ id: 'H1', label: 'First', description: 'd', assumptions: '' }, { id: 'H2', label: 'Second', description: 'd', assumptions: '' }];
  p.ach.step8.additionalEvidence = [{ id: 'A1', description: 'extra', source: 's', category: 'other', contested: false }];
  p.ach.step9.matrix = {
    E1__H1: { score: 'C', rationale: 'r' }, E1__H2: { score: 'I', rationale: 'r' },
    E2__H1: { score: 'N', rationale: 'r' }, E2__H2: { score: 'II', rationale: 'r' },
    A1__H1: { score: 'N', rationale: 'r' }, A1__H2: { score: 'N', rationale: 'r' },
  };
  p.ach.step11.results = runAllSensitivityTests(p);
  p.auditLog = [{ ts: 1700000000000, action: 'Step 1 locked', detail: 'x' }];
  return p;
}

const cases = [
  ['exportStep2CSV', exportStep2CSV, 'Mass'],
  ['exportStep5CSV', exportStep5CSV, 'Mass'],
  ['exportStep6CSV', exportStep6CSV, '"one, with a comma"'],
  ['exportStep7CSV', exportStep7CSV, 'First'],
  ['exportStep8CSV', exportStep8CSV, 'extra'],
  ['exportStep9CSV', exportStep9CSV, 'E1'],
  ['exportAuditLogCSV', exportAuditLogCSV, 'Step 1 locked'],
  ['exportSensitivityJSON', exportSensitivityJSON, 'Export Smoke Test'],
  ['exportSensitivityCSV', exportSensitivityCSV, 'Baseline'],
  ['exportJSON', exportJSON, 'Export Smoke Test'],
];

for (const [name, fn, expected] of cases) {
  test(`${name} produces a file containing the project data`, () => {
    fn(makeProject());
    assert.equal(downloads.length, 1);
    assert.ok(downloads[0].name.includes('Export_Smoke_Test'), `file name: ${downloads[0].name}`);
    assert.ok(downloads[0].text.includes(expected), `expected ${expected} in output`);
  });
}

test('step exports refuse to produce an empty file', () => {
  const p = emptyProject({ title: 'Empty' });
  assert.throws(() => exportStep6CSV(p), /No CBEF evidence items/);
  assert.throws(() => exportAuditLogCSV(p), /No audit log entries/);
  assert.equal(downloads.length, 0);
});
