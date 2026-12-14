import Dexie from 'dexie';

export { hashString, computeStage1Hash } from './integrity.js';

// Bump when the shape of a stored project changes. Projects without a
// schemaVersion were saved by an earlier release and are treated as version 1.
export const SCHEMA_VERSION = 2;

// The database name is deliberately still 'dbche' (the tool's former name).
// Changing it would hide every project already saved in users' browsers.
export const db = new Dexie('dbche');

db.version(1).stores({
  projects: '++id, title, createdAt, updatedAt',
});

// --- helpers ---

export async function createProject(meta) {
  const now = Date.now();
  const id = await db.projects.add({
    ...emptyProject(meta),
    createdAt: now,
    updatedAt: now,
  });
  return db.projects.get(id);
}

export async function loadProject(id) {
  const p = await db.projects.get(id);
  return p ? migrateProject(p) : p;
}

export async function saveProject(project) {
  await db.projects.put({ ...project, updatedAt: Date.now() });
}

export async function listProjects() {
  const all = await db.projects.orderBy('updatedAt').reverse().toArray();
  return all.map(migrateProject);
}

export async function deleteProject(id) {
  await db.projects.delete(id);
}

// --- empty project structure ---

export function emptyProject(meta = {}) {
  return {
    schemaVersion: SCHEMA_VERSION,
    title: meta.title || 'Untitled Project',
    author: meta.author || '',
    domain: '',
    // CBEF
    cbef: {
      locked: false,
      lockedAt: null,
      lockedHash: null,
      lockedHashScope: null,
      step1: {
        locked: false,
        domain: '',
        claim: '',
        scopeIncluded: '',
        scopeExcluded: '',
        sourceRestriction: '',
        confirmedAt: null,
      },
      step2: {
        locked: false,
        constraints: [],
      },
      step3: {
        locked: false,
      },
      step4: {
        userNotes: '',
        scenarios: {
          conservative: {},
          central: {},
          aggressive: {},
        },
      },
      step5: {
        userNotes: '',
        bottlenecks: [],
      },
      step6: {
        locked: false,
        evidenceItems: [],
      },
    },
    // ACH
    ach: {
      step7: {
        locked: false,
        hypotheses: [],
      },
      step8: {
        additionalEvidence: [],
        correlationClusters: [],
      },
      step9: {
        locked: false,
        matrix: {},
      },
      step10: {
        notes: '',
      },
      step11: {
        results: null,
        testHRuns: [],
      },
      step12: {
        generatedAt: null,
      },
    },
    auditLog: [],
  };
}

// --- audit ---

export function addAuditEntry(project, action, detail = '') {
  return {
    ...project,
    auditLog: [
      ...project.auditLog,
      { ts: Date.now(), action, detail },
    ],
  };
}

// --- migration and import validation ---

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Fill in any fields a project saved by an earlier release lacks, without
// changing values that are already present.
function fillDefaults(target, defaults) {
  const out = { ...target };
  for (const [k, d] of Object.entries(defaults)) {
    if (out[k] === undefined) out[k] = d;
    else if (isPlainObject(d) && isPlainObject(out[k])) out[k] = fillDefaults(out[k], d);
  }
  return out;
}

export function migrateProject(project) {
  const migrated = fillDefaults(project, emptyProject());
  // A project that predates schemaVersion is version 1; it now has every
  // current field, so it can be marked current.
  migrated.schemaVersion = SCHEMA_VERSION;
  return migrated;
}

// Throws an Error with a user-readable message if `data` cannot be a Bulkhead
// project. Does not check Stage 1 integrity: that is reported by verifyStage1.
export function validateProjectFile(data) {
  if (!isPlainObject(data) || !isPlainObject(data.cbef) || !isPlainObject(data.ach)) {
    throw new Error('Invalid Bulkhead project file');
  }
  if (typeof data.schemaVersion === 'number' && data.schemaVersion > SCHEMA_VERSION) {
    throw new Error(`This project was saved by a newer version of Bulkhead (schema ${data.schemaVersion}). Update Bulkhead to open it.`);
  }
  if (!Array.isArray(data.cbef.step6?.evidenceItems ?? [])) {
    throw new Error('Invalid Bulkhead project file: evidence items are malformed');
  }
  if (!Array.isArray(data.auditLog ?? [])) {
    throw new Error('Invalid Bulkhead project file: audit log is malformed');
  }
}
