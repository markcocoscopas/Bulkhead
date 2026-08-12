// Import engine: CSV/JSON parsers and downloadable template generators

// ---------- CSV parser ----------
// Handles quoted fields, commas or semicolons as delimiters, escaped quotes ("")
// Auto-detects delimiter from first non-empty line.
function detectDelimiter(text) {
  const firstLine = text.replace(/\r\n/g, '\n').split('\n').find(l => l.trim());
  if (!firstLine) return ',';
  // Count unquoted occurrences of ; vs ,
  let commas = 0, semis = 0, inQuote = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuote = !inQuote;
    else if (!inQuote) { if (ch === ',') commas++; else if (ch === ';') semis++; }
  }
  return semis > commas ? ';' : ',';
}

export function parseCSV(text) {
  const delim = detectDelimiter(text);
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    rows.push(parseCSVRow(line, delim));
  }
  return rows;
}

function parseCSVRow(line, delim = ',') {
  const cells = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      i++;
      let val = '';
      while (i < line.length) {
        if (line[i] === '"' && line[i + 1] === '"') { val += '"'; i += 2; }
        else if (line[i] === '"') { i++; break; }
        else { val += line[i++]; }
      }
      cells.push(val);
      if (line[i] === delim) i++;
    } else {
      const end = line.indexOf(delim, i);
      if (end === -1) { cells.push(line.slice(i).trim()); break; }
      cells.push(line.slice(i, end).trim());
      i = end + 1;
    }
  }
  return cells;
}

// Convert rows array (with header row) to array of objects.
// Skips any leading title/comment rows by finding the first row that contains
// at least one of the expected column names.
export function csvToObjects(rows, expectedCols = []) {
  if (rows.length < 2) return [];
  // Find header row index: first row where any cell matches an expected col name
  let headerIdx = 0;
  if (expectedCols.length > 0) {
    for (let i = 0; i < rows.length - 1; i++) {
      const lower = rows[i].map(c => c.trim().toLowerCase().replace(/\s+/g, '_'));
      if (expectedCols.some(col => lower.includes(col.toLowerCase()))) {
        headerIdx = i;
        break;
      }
    }
  }
  const headers = rows[headerIdx].map(h => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  return rows.slice(headerIdx + 1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (row[i] ?? '').trim(); });
    return obj;
  });
}

// ---------- Template download helper ----------
function downloadText(text, filename, mime = 'text/csv') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function csvRow(cells) {
  return cells.map(c => {
    const s = String(c ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  }).join(',');
}

// ---------- Step 1: Problem statement ----------
export function downloadStep1Template() {
  const json = {
    domain: 'e.g. Fourth Dynasty pyramid construction',
    claim: 'e.g. The Great Pyramid was built within Khufu\'s 23-year reign using documented methods and estimated workforce',
    scopeIncluded: 'e.g. Construction of the main pyramid structure within the 23-year reign',
    scopeExcluded: 'e.g. Interior chambers, subsidiary pyramids, associated temples',
    sourceRestriction: 'e.g. Orthodox published sources only',
  };
  downloadText(JSON.stringify(json, null, 2), 'DBCHE_Step1_template.json', 'application/json');
}

export function importStep1(text) {
  const data = JSON.parse(text);
  const required = ['domain', 'claim'];
  for (const f of required) {
    if (!data[f]?.trim()) throw new Error(`Missing required field: "${f}"`);
  }
  return {
    domain: data.domain?.trim() || '',
    claim: data.claim?.trim() || '',
    scopeIncluded: data.scopeIncluded?.trim() || data.scope_included?.trim() || '',
    scopeExcluded: data.scopeExcluded?.trim() || data.scope_excluded?.trim() || '',
    sourceRestriction: data.sourceRestriction?.trim() || data.source_restriction?.trim() || '',
  };
}

// ---------- Step 2: Constraints ----------
const STEP2_HEADERS = [
  'name', 'category', 'unit', 'description',
  'conservative_value', 'conservative_source',
  'central_value', 'central_source',
  'aggressive_value', 'aggressive_source',
];

const VALID_CATEGORIES = ['material', 'labour', 'time', 'logistical', 'environmental', 'technological'];

export function downloadStep2Template() {
  const lines = [
    csvRow(STEP2_HEADERS),
    csvRow([
      'Labour availability', 'labour', 'workers × days/year',
      'Total available workforce capacity per year',
      '25000', 'Smith 2020 p.45',
      '20000', 'Jones 2019 p.12',
      '15000', 'Conservative field estimate',
    ]),
    csvRow([
      'Material throughput', 'material', 'blocks/day',
      'Number of limestone blocks that can be quarried and transported per day',
      '340', 'Author 2021 p.88',
      '280', 'Mainstream estimate',
      '200', 'Minimum viable rate',
    ]),
  ];
  downloadText(lines.join('\n'), 'DBCHE_Step2_constraints_template.csv');
}

export function importStep2(text) {
  const rows = parseCSV(text);
  const objects = csvToObjects(rows, STEP2_HEADERS);
  if (objects.length === 0) throw new Error('No data rows found. Check the CSV has a header row and at least one data row.');

  return objects.map((o, i) => {
    if (!o.name?.trim()) throw new Error(`Row ${i + 2}: "name" is required`);
    if (!o.unit?.trim()) throw new Error(`Row ${i + 2}: "unit" is required`);
    const cat = o.category?.trim().toLowerCase();
    return {
      id: crypto.randomUUID(),
      name: o.name.trim(),
      category: VALID_CATEGORIES.includes(cat) ? cat : 'material',
      unit: o.unit.trim(),
      description: o.description?.trim() || '',
      conservative: { value: o.conservative_value?.trim() || '', source: o.conservative_source?.trim() || '' },
      central:      { value: o.central_value?.trim()      || '', source: o.central_source?.trim()      || '' },
      aggressive:   { value: o.aggressive_value?.trim()   || '', source: o.aggressive_source?.trim()   || '' },
    };
  });
}

// ---------- Step 5: Bottleneck Identification ----------
const STEP5_HEADERS = ['constraint_name', 'deficit_magnitude', 'scenario', 'convergent', 'notes'];
const VALID_SCENARIOS = ['conservative', 'central', 'aggressive'];

export function downloadStep5Template(constraints) {
  const lines = [
    csvRow(STEP5_HEADERS),
    // One example row per constraint so the user just fills in the deficit columns
    ...constraints.map(c => csvRow([c.name, '', 'central', 'no', ''])),
  ];
  downloadText(lines.join('\n'), 'DBCHE_Step5_bottlenecks_template.csv');
}

export function importStep5(text, constraints) {
  const rows = parseCSV(text);
  const objects = csvToObjects(rows, STEP5_HEADERS);
  if (objects.length === 0) throw new Error('No data rows found.');

  // Build name→id lookup (case-insensitive)
  const nameMap = {};
  for (const c of constraints) nameMap[c.name.trim().toLowerCase()] = c.id;

  const bottlenecks = [];
  for (let i = 0; i < objects.length; i++) {
    const o = objects[i];
    const name = o.constraint_name?.trim();
    if (!name) continue; // skip completely empty rows
    if (!o.deficit_magnitude?.trim()) continue; // no deficit = not a bottleneck, skip
    const constraintId = nameMap[name.toLowerCase()];
    if (!constraintId) throw new Error(`Row ${i + 2}: constraint "${name}" not found in Step 2. Check spelling matches exactly.`);
    const scenario = o.scenario?.trim().toLowerCase();
    const convergent = o.convergent?.trim().toLowerCase();
    bottlenecks.push({
      id: crypto.randomUUID(),
      constraintId,
      deficitMagnitude: o.deficit_magnitude.trim(),
      scenario: VALID_SCENARIOS.includes(scenario) ? scenario : 'central',
      convergent: convergent === 'yes' || convergent === 'true' || convergent === '1',
      notes: o.notes?.trim() || '',
    });
  }
  if (bottlenecks.length === 0) throw new Error('No bottleneck rows found. Fill in "deficit_magnitude" for constraints that are bottlenecks.');
  return bottlenecks;
}

// ---------- Step 6: CBEF Evidence Items ----------
const STEP6_HEADERS = ['id', 'description', 'source', 'category', 'confidence'];
const VALID_CONFIDENCE = ['high', 'medium', 'low'];
const VALID_EVIDENCE_CATS = ['material', 'labour', 'time', 'logistical', 'environmental', 'technological', 'negative', 'convergent', 'other'];

export function downloadStep6Template() {
  const lines = [
    csvRow(STEP6_HEADERS),
    csvRow(['CBEF-001', 'Block throughput deficit under central scenario exceeds available working days by 18%', 'Smith 2020 p.45; own calculation', 'material', 'high']),
    csvRow(['CBEF-002', 'Labour requirement under aggressive scenario exceeds documented workforce estimates by 2.3x', 'Jones 2019 p.12', 'labour', 'medium']),
    csvRow(['CBEF-003', 'Copper chisel consumption rate implies logistically impossible supply volume', 'Author 2021 p.88', 'technological', 'high']),
  ];
  downloadText(lines.join('\n'), 'DBCHE_Step6_evidence_template.csv');
}

export function importStep6(text, existingCount = 0) {
  const rows = parseCSV(text);
  const objects = csvToObjects(rows, STEP6_HEADERS);
  if (objects.length === 0) throw new Error('No data rows found.');

  return objects.map((o, i) => {
    if (!o.description?.trim()) throw new Error(`Row ${i + 2}: "description" is required`);
    const conf = o.confidence?.trim().toLowerCase();
    const cat = o.category?.trim().toLowerCase();
    const autoId = `CBEF-${String(existingCount + i + 1).padStart(3, '0')}`;
    return {
      id: o.id?.trim() || autoId,
      description: o.description.trim(),
      source: o.source?.trim() || '',
      category: VALID_EVIDENCE_CATS.includes(cat) ? cat : 'other',
      confidence: VALID_CONFIDENCE.includes(conf) ? conf : 'medium',
    };
  });
}

// ---------- Step 7: Hypotheses ----------
const STEP7_HEADERS = ['id', 'label', 'description', 'assumptions'];

export function downloadStep7Template() {
  const lines = [
    csvRow(STEP7_HEADERS),
    csvRow(['H1', 'Orthodox construction hypothesis', 'The Great Pyramid was built within Khufu\'s reign using documented ramp/sledge methods with workforce of ~20,000', 'Workforce estimates from village archaeology; ramp feasibility studies']),
    csvRow(['H2', 'Extended timeframe hypothesis', 'Construction required significantly more time than Khufu\'s 23-year reign, implying pre- or post-reign work', 'Prior pharaoh contributed substantially; reign dates uncertain']),
    csvRow(['H3', 'Advanced technique hypothesis', 'Construction employed techniques not yet archaeologically attested, reducing workforce requirement', 'Techniques existed but left no archaeological trace']),
  ];
  downloadText(lines.join('\n'), 'DBCHE_Step7_hypotheses_template.csv');
}

export function importStep7(text) {
  const rows = parseCSV(text);
  const objects = csvToObjects(rows, STEP7_HEADERS);
  if (objects.length === 0) throw new Error('No data rows found.');
  if (objects.length < 3) throw new Error(`Minimum 3 hypotheses required (found ${objects.length}).`);

  return objects.map((o, i) => {
    if (!o.label?.trim()) throw new Error(`Row ${i + 2}: "label" is required`);
    if (!o.description?.trim()) throw new Error(`Row ${i + 2}: "description" is required`);
    const autoId = `H${i + 1}`;
    return {
      id: o.id?.trim() || autoId,
      label: o.label.trim(),
      description: o.description.trim(),
      assumptions: o.assumptions?.trim() || '',
    };
  });
}

// ---------- Step 8: Additional Evidence ----------
const STEP8_HEADERS = ['id', 'description', 'source', 'category', 'contested', 'correlation_cluster_id'];
const VALID_STEP8_CATS = ['empirical', 'archaeological', 'negative', 'textual', 'contested', 'comparative', 'other'];

export function downloadStep8Template() {
  const lines = [
    csvRow(STEP8_HEADERS),
    csvRow(['E-001', 'Workers Village archaeology indicates sustained population of ~10,000–20,000 at Giza', 'Lehner 2002 p.34', 'archaeological', 'no', '']),
    csvRow(['E-002', 'No ramp structure of sufficient scale has been found archaeologically', 'Hawass 2010 p.78', 'negative', 'no', '']),
    csvRow(['E-003', 'Alternative ramp reconstruction proposes internal spiral — contested by majority', 'Houdin 2006', 'archaeological', 'yes', 'CL-1']),
  ];
  downloadText(lines.join('\n'), 'DBCHE_Step8_additional_evidence_template.csv');
}

export function importStep8(text, existingCount = 0) {
  const rows = parseCSV(text);
  const objects = csvToObjects(rows, STEP8_HEADERS);
  if (objects.length === 0) throw new Error('No data rows found.');

  return objects.map((o, i) => {
    if (!o.description?.trim()) throw new Error(`Row ${i + 2}: "description" is required`);
    const cat = o.category?.trim().toLowerCase();
    const autoId = `E-${String(existingCount + i + 1).padStart(3, '0')}`;
    const contested = o.contested?.trim().toLowerCase();
    return {
      id: o.id?.trim() || autoId,
      description: o.description.trim(),
      source: o.source?.trim() || '',
      category: VALID_STEP8_CATS.includes(cat) ? cat : 'other',
      contested: contested === 'yes' || contested === 'true' || contested === '1',
      correlationClusterId: o.correlation_cluster_id?.trim() || '',
    };
  });
}

// ---------- Step 9: Matrix ----------
// Format: evidence_id, H1, H1_rationale, H2, H2_rationale, ...
// Rationale columns are optional — if absent, cells are imported with empty rationale
const VALID_SCORES = ['CC', 'C', 'N', 'I', 'II'];

export function downloadStep9Template(evidenceItems, hypotheses) {
  if (!evidenceItems.length || !hypotheses.length) {
    throw new Error('Complete Steps 6/8 (evidence) and Step 7 (hypotheses) before downloading the matrix template.');
  }
  const hCols = hypotheses.flatMap(h => [`${h.id}`, `${h.id}_rationale`]);
  const header = csvRow(['evidence_id', 'evidence_description', ...hCols]);
  const rows = evidenceItems.map(e => {
    const cells = [e.id, e.description];
    for (const h of hypotheses) {
      cells.push('N'); // default score
      cells.push('');  // empty rationale placeholder
    }
    return csvRow(cells);
  });
  const legend = [
    '# Scoring key: CC = Strongly consistent | C = Consistent | N = Neutral | I = Inconsistent | II = Strongly inconsistent',
    '# Fill in each score and rationale column. Rationale is required for every cell before the matrix can be locked.',
    '# Delete comment lines (starting with #) before importing.',
  ].join('\n');
  downloadText(legend + '\n' + header + '\n' + rows.join('\n'), 'DBCHE_Step9_matrix_template.csv');
}

export function importStep9(text, evidenceItems, hypotheses) {
  // Strip comment lines
  const stripped = text.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  const rows = parseCSV(stripped);
  if (rows.length < 2) throw new Error('No data rows found.');

  // Find header row: first row containing 'evidence_id' or a known hypothesis id
  const hIdsLower = hypotheses.map(h => h.id.toLowerCase());
  let headerIdx = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    const lower = rows[i].map(c => c.trim().toLowerCase());
    if (lower.includes('evidence_id') || hIdsLower.some(id => lower.includes(id))) {
      headerIdx = i; break;
    }
  }
  const rawHeaders = rows[headerIdx].map(h => h.trim().toLowerCase());
  // Detect hypothesis columns: look for hypothesis IDs in headers
  const hIds = hypotheses.map(h => h.id.toLowerCase());
  const matrix = {};
  let importedCount = 0;
  let skippedCount = 0;

  for (const row of rows.slice(headerIdx + 1)) {
    if (row.length < 2) continue;
    const eId = row[0]?.trim();
    if (!eId) continue;

    // Verify evidence item exists
    const evidenceExists = evidenceItems.some(e => e.id === eId);
    if (!evidenceExists) { skippedCount++; continue; }

    for (let hi = 0; hi < hypotheses.length; hi++) {
      const h = hypotheses[hi];
      const hIdLower = h.id.toLowerCase();
      // Find score column: look for exact hypothesis id
      const scoreColIdx = rawHeaders.findIndex(hdr => hdr === hIdLower);
      const rationaleColIdx = rawHeaders.findIndex(hdr => hdr === `${hIdLower}_rationale`);

      let score = 'N';
      let rationale = '';

      if (scoreColIdx !== -1) {
        const raw = (row[scoreColIdx] || '').trim().toUpperCase();
        score = VALID_SCORES.includes(raw) ? raw : 'N';
      }
      if (rationaleColIdx !== -1) {
        rationale = (row[rationaleColIdx] || '').trim();
      }

      matrix[`${eId}__${h.id}`] = { score, rationale };
      importedCount++;
    }
  }

  return { matrix, importedCount, skippedCount };
}
