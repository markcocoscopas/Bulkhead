import Dexie from 'dexie';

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
  return db.projects.get(id);
}

export async function saveProject(project) {
  await db.projects.put({ ...project, updatedAt: Date.now() });
}

export async function listProjects() {
  return db.projects.orderBy('updatedAt').reverse().toArray();
}

export async function deleteProject(id) {
  await db.projects.delete(id);
}

// --- empty project structure ---

export function emptyProject(meta = {}) {
  return {
    title: meta.title || 'Untitled Project',
    author: meta.author || '',
    domain: '',
    // CBEF
    cbef: {
      locked: false,
      lockedAt: null,
      lockedHash: null,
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

// --- hash ---

export async function hashString(str) {
  const buf = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function computeStage1Hash(project) {
  const payload = JSON.stringify(project.cbef.step6.evidenceItems);
  return hashString(payload);
}
