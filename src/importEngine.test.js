// Tests for the CSV parser and the import validators. Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, csvToObjects, importStep6 } from './importEngine.js';

test('parseCSV handles quoted fields containing delimiters and escaped quotes', () => {
  const rows = parseCSV('id,description\nE1,"a, b and ""c"""\n');
  assert.deepEqual(rows[1], ['E1', 'a, b and "c"']);
});

test('parseCSV detects semicolon delimiters', () => {
  assert.deepEqual(parseCSV('a;b;c\n1;2;3'), [['a', 'b', 'c'], ['1', '2', '3']]);
});

test('parseCSV accepts Windows and old Mac line endings and skips blank lines', () => {
  assert.equal(parseCSV('a,b\r\n\r\n1,2\r\n').length, 2);
  assert.equal(parseCSV('a,b\r1,2').length, 2);
});

test('csvToObjects skips title rows before the header', () => {
  const rows = parseCSV('My template\nid,description,source\nE1,desc,src');
  assert.deepEqual(csvToObjects(rows, ['id', 'description']), [{ id: 'E1', description: 'desc', source: 'src' }]);
});

test('csvToObjects normalises header names', () => {
  const rows = parseCSV('Scope Included,Source-Restriction\nx,y');
  assert.deepEqual(csvToObjects(rows), [{ scope_included: 'x', source_restriction: 'y' }]);
});

test('importStep6 assigns ids, defaults and validates required fields', () => {
  const out = importStep6('description,source,category,confidence\nfirst,s1,material,HIGH\nsecond,,bogus,nonsense\n', 2);
  assert.equal(out[0].id, 'CBEF-003');
  assert.equal(out[0].confidence, 'high');
  assert.equal(out[1].category, 'other');
  assert.equal(out[1].confidence, 'medium');
  assert.throws(() => importStep6('description,source\n,s\n'), /description/);
  assert.throws(() => importStep6('description,source\n'), /No data rows/);
});
