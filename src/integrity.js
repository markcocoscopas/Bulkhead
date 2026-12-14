// Stage 1 integrity: canonical hashing and verification for THE WALL.
//
// THE WALL records a SHA-256 hash of everything Stage 1 produced. The hash is
// recomputed whenever a project is opened, imported or exported, so any edit to
// Stage 1 after the lock (in storage or in an exported JSON file) is detected.
//
// This module has no browser-only dependencies, so it runs under Node's test
// runner as well as in the app.

// Identifies what the stored hash covers. Projects locked before this scope
// existed carry no scope and are verified against the legacy evidence-only hash.
export const STAGE1_HASH_SCOPE = 'stage1-v2';

export async function hashString(str) {
  const buf = new TextEncoder().encode(str);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// JSON with object keys sorted recursively, so the hash does not depend on the
// order in which fields happened to be created. Undefined values are dropped,
// matching JSON.stringify.
export function canonicalJSON(value) {
  if (Array.isArray(value)) return `[${value.map(v => (v === undefined ? 'null' : canonicalJSON(v))).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalJSON(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function withoutLockFlag(step) {
  if (!step || typeof step !== 'object') return step ?? null;
  const rest = { ...step };
  delete rest.locked;
  return rest;
}

// Everything Stage 1 produced: problem bounding, constraints and parameters,
// scenario notes, bottlenecks and the evidence items themselves. Lock flags are
// excluded because they change as steps are confirmed.
export function stage1Payload(project) {
  const c = project.cbef || {};
  return {
    step1: withoutLockFlag(c.step1),
    step2: withoutLockFlag(c.step2),
    step3: withoutLockFlag(c.step3),
    step4: c.step4 ?? null,
    step5: c.step5 ?? null,
    evidenceItems: c.step6?.evidenceItems ?? [],
  };
}

export async function computeStage1Hash(project) {
  return hashString(canonicalJSON(stage1Payload(project)));
}

// Hash used before THE WALL covered all of Stage 1: evidence items only.
export async function computeLegacyEvidenceHash(project) {
  return hashString(JSON.stringify(project.cbef?.step6?.evidenceItems ?? []));
}

// Result statuses:
//   not_locked      Stage 1 has not been locked yet; nothing to verify
//   verified        stored hash matches the full Stage 1 content
//   legacy_verified stored hash matches, but it only covers the evidence items
//   missing_hash    locked, but no hash was recorded
//   failed          Stage 1 content no longer matches the stored hash
export async function verifyStage1(project) {
  const cbef = project?.cbef;
  if (!cbef?.locked) return { status: 'not_locked', scope: null, expected: null, actual: null };
  const expected = cbef.lockedHash || null;
  if (!expected) return { status: 'missing_hash', scope: cbef.lockedHashScope || null, expected: null, actual: null };

  if (cbef.lockedHashScope === STAGE1_HASH_SCOPE) {
    const actual = await computeStage1Hash(project);
    return { status: actual === expected ? 'verified' : 'failed', scope: STAGE1_HASH_SCOPE, expected, actual };
  }
  const actual = await computeLegacyEvidenceHash(project);
  return { status: actual === expected ? 'legacy_verified' : 'failed', scope: 'evidence-only', expected, actual };
}

export function describeIntegrity(result) {
  switch (result?.status) {
    case 'verified': return 'VERIFIED: Stage 1 matches the hash recorded at THE WALL.';
    case 'legacy_verified': return 'VERIFIED (evidence items only): locked before the hash covered all of Stage 1.';
    case 'missing_hash': return 'NOT VERIFIABLE: Stage 1 is locked but no hash was recorded.';
    case 'failed': return 'FAILED: Stage 1 has changed since THE WALL was crossed.';
    default: return 'Not applicable: Stage 1 is not locked.';
  }
}
