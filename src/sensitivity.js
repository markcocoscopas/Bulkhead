// Sensitivity analysis engine (Step 11)
// Scores: CC=0, C=0, N=0, I=1, II=2 (inconsistency counts)

const SCORE_WEIGHTS = { CC: 0, C: 0, N: 0, I: 1, II: 2 };

export function scoreVal(score) {
  return SCORE_WEIGHTS[score] ?? 0;
}

export function computeTotals(matrix, evidenceIds, hypothesisIds) {
  const totals = {};
  for (const hId of hypothesisIds) {
    totals[hId] = 0;
    for (const eId of evidenceIds) {
      const cell = matrix[`${eId}__${hId}`];
      if (cell) totals[hId] += scoreVal(cell.score);
    }
  }
  return totals;
}

export function rankHypotheses(totals) {
  const sorted = Object.entries(totals)
    .sort((a, b) => a[1] - b[1])
    .map(([id, score]) => ({ id, score }));

  // Dense ranking: tied scores share the same rank number.
  // e.g. scores [0, 0, 2, 3] → ranks [1, 1, 2, 3]
  for (let i = 0; i < sorted.length; i++) {
    sorted[i].rank = (i === 0 || sorted[i].score !== sorted[i - 1].score)
      ? (i === 0 ? 1 : sorted[i - 1].rank + 1)
      : sorted[i - 1].rank;
  }

  return sorted;
}

function runMatrix(matrix, evidenceIds, hypothesisIds) {
  const totals = computeTotals(matrix, evidenceIds, hypothesisIds);
  return rankHypotheses(totals);
}

// Three-way ranking comparison — tie-aware.
// Returns 'preserved' | 'changed' | 'collapsed_to_tie'.
// 'collapsed_to_tie': hypotheses that had distinct ranks now share one,
// meaning the test created ambiguity the original ranking did not have.
export function compareRankings(before, after) {
  if (before.length !== after.length) return 'changed';

  // Build ordered lists of sorted-ID groups by rank
  const groupIds = (ranking) => {
    const groups = {};
    for (const h of ranking) (groups[h.rank] ??= []).push(h.id);
    for (const r in groups) groups[r].sort();
    return Object.values(groups);
  };

  if (JSON.stringify(groupIds(before)) === JSON.stringify(groupIds(after))) {
    return 'preserved';
  }

  // Did any previously-distinct pair merge into one rank?
  for (let i = 0; i < after.length; i++) {
    for (let j = i + 1; j < after.length; j++) {
      if (after[i].rank === after[j].rank) {
        const bi = before.find(h => h.id === after[i].id);
        const bj = before.find(h => h.id === after[j].id);
        if (bi && bj && bi.rank !== bj.rank) return 'collapsed_to_tie';
      }
    }
  }

  return 'changed';
}

function cloneMatrix(matrix) {
  return JSON.parse(JSON.stringify(matrix));
}

export function runAllSensitivityTests(project) {
  const { step6, step8, step9, step7 } = {
    step6: project.cbef.step6,
    step8: project.ach.step8,
    step9: project.ach.step9,
    step7: project.ach.step7,
  };

  const cbefItems = step6.evidenceItems || [];
  const additionalItems = step8.additionalEvidence || [];
  const allEvidence = [...cbefItems, ...additionalItems];
  const contestedIds = new Set(additionalItems.filter(e => e.contested).map(e => e.id));
  const hypothesisIds = step7.hypotheses.map(h => h.id);
  const allEvidenceIds = allEvidence.map(e => e.id);

  const baseMatrix = step9.matrix || {};
  const baseRanking = runMatrix(baseMatrix, allEvidenceIds, hypothesisIds);

  const clusters = step8.correlationClusters || [];

  const results = {};

  // Test A: remove contested items
  {
    const filteredIds = allEvidenceIds.filter(id => !contestedIds.has(id));
    const after = runMatrix(baseMatrix, filteredIds, hypothesisIds);
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    const totalsA = computeTotals(baseMatrix, filteredIds, hypothesisIds);
    const outcomeA = compareRankings(baseRanking, after);
    results.testA = {
      label: 'Test A: Remove contested items',
      description: `Removed ${contestedIds.size} contested evidence item(s).`,
      before: baseRanking,
      after,
      rankOutcome: outcomeA,
      preserved: outcomeA === 'preserved',
      scoresBefore: totalsB,
      scoresAfter: totalsA,
    };
  }

  // Test B: collapse correlated clusters
  {
    const mB = cloneMatrix(baseMatrix);
    const clusterItemIds = new Set();
    for (const cluster of clusters) {
      if (!cluster.items || cluster.items.length < 2) continue;
      const [keep, ...rest] = cluster.items;
      for (const eId of rest) clusterItemIds.add(eId);
      // worst score per hypothesis for the kept item
      for (const hId of hypothesisIds) {
        const scores = cluster.items.map(eId => {
          const cell = baseMatrix[`${eId}__${hId}`];
          return cell ? scoreVal(cell.score) : 0;
        });
        const worstVal = Math.max(...scores);
        const worstScore = Object.entries(SCORE_WEIGHTS).find(([, v]) => v === worstVal)?.[0] || 'N';
        const origCell = mB[`${keep}__${hId}`] || {};
        mB[`${keep}__${hId}`] = { ...origCell, score: worstScore };
      }
    }
    const filteredIds = allEvidenceIds.filter(id => !clusterItemIds.has(id));
    const after = runMatrix(mB, filteredIds, hypothesisIds);
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    const totalsA = computeTotals(mB, filteredIds, hypothesisIds);
    const outcomeB = compareRankings(baseRanking, after);
    results.testB = {
      label: 'Test B: Collapse correlated clusters',
      description: `Collapsed ${clusters.length} cluster(s); removed ${clusterItemIds.size} redundant item(s).`,
      before: baseRanking,
      after,
      rankOutcome: outcomeB,
      preserved: outcomeB === 'preserved',
      scoresBefore: totalsB,
      scoresAfter: totalsA,
    };
  }

  // Test C: most generous to highest-inconsistency hypothesis
  {
    const topH = baseRanking[baseRanking.length - 1]; // worst supported
    const mC = cloneMatrix(baseMatrix);
    for (const eId of allEvidenceIds) {
      const key = `${eId}__${topH.id}`;
      if (mC[key] && mC[key].score === 'I') {
        mC[key] = { ...mC[key], score: 'N' };
      }
    }
    const after = runMatrix(mC, allEvidenceIds, hypothesisIds);
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    const totalsA = computeTotals(mC, allEvidenceIds, hypothesisIds);
    const outcomeC = compareRankings(baseRanking, after);
    results.testC = {
      label: 'Test C: Most generous to leading hypothesis',
      description: `Rescored all I→N for hypothesis "${topH.id}" (highest inconsistency).`,
      before: baseRanking,
      after,
      rankOutcome: outcomeC,
      preserved: outcomeC === 'preserved',
      scoresBefore: totalsB,
      scoresAfter: totalsA,
    };
  }

  // Test D: most generous to each hypothesis
  {
    const perHyp = {};
    for (const hId of hypothesisIds) {
      const mD = cloneMatrix(baseMatrix);
      for (const eId of allEvidenceIds) {
        const key = `${eId}__${hId}`;
        if (mD[key] && mD[key].score === 'I') {
          mD[key] = { ...mD[key], score: 'N' };
        }
      }
      const after = runMatrix(mD, allEvidenceIds, hypothesisIds);
      const totalsA = computeTotals(mD, allEvidenceIds, hypothesisIds);
      const outcomeD = compareRankings(baseRanking, after);
      perHyp[hId] = { after, rankOutcome: outcomeD, preserved: outcomeD === 'preserved', scoresAfter: totalsA };
    }
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    results.testD = {
      label: 'Test D: Most generous to each hypothesis',
      description: 'Rescored I→N independently for each hypothesis.',
      before: baseRanking,
      perHypothesis: perHyp,
      scoresBefore: totalsB,
      anyChangedRanking: Object.values(perHyp).some(r => !r.preserved),
    };
  }

  // Test E: A + B combined
  {
    const mE = cloneMatrix(baseMatrix);
    const clusterItemIds = new Set();
    for (const cluster of clusters) {
      if (!cluster.items || cluster.items.length < 2) continue;
      const [keep, ...rest] = cluster.items;
      for (const eId of rest) clusterItemIds.add(eId);
      for (const hId of hypothesisIds) {
        const scores = cluster.items.map(eId => {
          const cell = baseMatrix[`${eId}__${hId}`];
          return cell ? scoreVal(cell.score) : 0;
        });
        const worstVal = Math.max(...scores);
        const worstScore = Object.entries(SCORE_WEIGHTS).find(([, v]) => v === worstVal)?.[0] || 'N';
        const origCell = mE[`${keep}__${hId}`] || {};
        mE[`${keep}__${hId}`] = { ...origCell, score: worstScore };
      }
    }
    const filteredIds = allEvidenceIds.filter(id => !contestedIds.has(id) && !clusterItemIds.has(id));
    const after = runMatrix(mE, filteredIds, hypothesisIds);
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    const totalsA = computeTotals(mE, filteredIds, hypothesisIds);
    const outcomeE = compareRankings(baseRanking, after);
    results.testE = {
      label: 'Test E: Combined stress test (A + B)',
      description: 'Remove contested items AND collapse correlated clusters simultaneously.',
      before: baseRanking,
      after,
      rankOutcome: outcomeE,
      preserved: outcomeE === 'preserved',
      scoresBefore: totalsB,
      scoresAfter: totalsA,
    };
  }

  // Test F: Extreme stress (A + B + C)
  {
    const mF = cloneMatrix(baseMatrix);
    const clusterItemIds = new Set();
    for (const cluster of clusters) {
      if (!cluster.items || cluster.items.length < 2) continue;
      const [keep, ...rest] = cluster.items;
      for (const eId of rest) clusterItemIds.add(eId);
      for (const hId of hypothesisIds) {
        const scores = cluster.items.map(eId => {
          const cell = baseMatrix[`${eId}__${hId}`];
          return cell ? scoreVal(cell.score) : 0;
        });
        const worstVal = Math.max(...scores);
        const worstScore = Object.entries(SCORE_WEIGHTS).find(([, v]) => v === worstVal)?.[0] || 'N';
        const origCell = mF[`${keep}__${hId}`] || {};
        mF[`${keep}__${hId}`] = { ...origCell, score: worstScore };
      }
    }
    const filteredIds = allEvidenceIds.filter(id => !contestedIds.has(id) && !clusterItemIds.has(id));
    const topH = baseRanking[baseRanking.length - 1];
    for (const eId of filteredIds) {
      const key = `${eId}__${topH.id}`;
      if (mF[key] && mF[key].score === 'I') {
        mF[key] = { ...mF[key], score: 'N' };
      }
    }
    const after = runMatrix(mF, filteredIds, hypothesisIds);
    const totalsB = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);
    const totalsA = computeTotals(mF, filteredIds, hypothesisIds);
    const ranked = rankHypotheses(totalsA);
    const least = ranked[0];
    const second = ranked.find(h => h.rank === 2);
    const margin = second ? second.score - least.score : null;
    const outcomeF = compareRankings(baseRanking, after);
    results.testF = {
      label: 'Test F: Extreme stress test (A + B + C)',
      description: 'Maximum adjustment: remove contested, collapse clusters, rescore I→N for most-inconsistent hypothesis.',
      before: baseRanking,
      after,
      rankOutcome: outcomeF,
      preserved: outcomeF === 'preserved',
      scoresBefore: totalsB,
      scoresAfter: totalsA,
      margin,
      floorScore: least?.score,
    };
  }

  return results;
}

// Test H: Degrade Key Parameter
// Tries to extract a leading number from the value string, applies /factor,
// then reruns the matrix with affectedItemIds rescored to N.
export function runDegradeParameterTest(project, constraintId, scenario, factor, deficitPersists, affectedItemIds) {
  const constraint = (project.cbef.step2.constraints || []).find(c => c.id === constraintId);
  if (!constraint) return null;

  const param = constraint[scenario] || {};
  const originalValue = param.value || '';

  // Attempt numeric parse of leading number (handles "5,600g", "150 blocks/day", "1.2e4 m/s").
  // Thousands separators are stripped before matching, so numMatch[1] has no commas;
  // the substitution must therefore run against the same comma-normalized string.
  // Replacing into the original (which still contains the comma) would find no match
  // and silently leave the degraded value identical to the original.
  const normalizedValue = originalValue.replace(/,/g, '');
  const numMatch = normalizedValue.match(/^([+-]?\d+\.?\d*(?:e[+-]?\d+)?)/i);
  let degradedValue = originalValue;
  if (numMatch && factor > 0) {
    const original = parseFloat(numMatch[1]);
    const degraded = original / factor;
    // Format: keep same decimal places as original
    const decimals = (numMatch[1].split('.')[1] || '').length;
    const degradedStr = degraded.toLocaleString('en-US', {
      maximumFractionDigits: Math.max(decimals, 2),
      minimumFractionDigits: 0,
    });
    degradedValue = normalizedValue.replace(numMatch[1], degradedStr);
  }

  const hypothesisIds = project.ach.step7.hypotheses.map(h => h.id);
  const cbefItems = project.cbef.step6.evidenceItems || [];
  const additionalItems = project.ach.step8.additionalEvidence || [];
  const allEvidence = [...cbefItems, ...additionalItems];
  const allEvidenceIds = allEvidence.map(e => e.id);
  const baseMatrix = project.ach.step9.matrix || {};

  const baseRanking = rankHypotheses(computeTotals(baseMatrix, allEvidenceIds, hypothesisIds));

  let newRanking = baseRanking;
  // NOTE: `preserved` and `rankOutcome` are only meaningful when
  // `status !== 'not_degradable'`. For a not-degradable parameter (no numeric
  // value) they retain these defaults but carry no analytical meaning —
  // consumers must branch on `status` first. See the `status` field below.
  let preserved = true;
  let rankOutcome = 'preserved';
  let scoresAfter = computeTotals(baseMatrix, allEvidenceIds, hypothesisIds);

  // If deficit disappears, rescore affected items to N in a temp matrix
  if (!deficitPersists && affectedItemIds.length > 0) {
    const mH = JSON.parse(JSON.stringify(baseMatrix));
    for (const eId of affectedItemIds) {
      for (const hId of hypothesisIds) {
        const key = `${eId}__${hId}`;
        if (mH[key] && (mH[key].score === 'I' || mH[key].score === 'II')) {
          mH[key] = { ...mH[key], score: 'N' };
        }
      }
    }
    scoresAfter = computeTotals(mH, allEvidenceIds, hypothesisIds);
    newRanking = rankHypotheses(scoresAfter);
    rankOutcome = compareRankings(baseRanking, newRanking);
    preserved = rankOutcome === 'preserved';
  }

  const constraintIdx = (project.cbef.step2.constraints || []).findIndex(c => c.id === constraintId);
  const constraintLabel = `C${constraintIdx + 1} — ${constraint.name}`;

  // Three-way outcome. A missing numeric value (numMatch === null, which includes
  // an empty cell) is NOT degradable and must never be reported as "robust" — its
  // absence is itself the analytical finding. Only when a value is present does the
  // held/shifted distinction apply.
  const status = !numMatch
    ? 'not_degradable'
    : (preserved ? 'degraded_held' : 'degraded_shifted');

  return {
    constraintId,
    constraintLabel,
    scenario,
    factor,
    originalValue,
    degradedValue,
    deficitPersists,
    affectedItems: affectedItemIds,
    before: baseRanking,
    newRanking: deficitPersists ? null : newRanking,
    preserved,
    rankOutcome,
    status,
    scoresBefore: computeTotals(baseMatrix, allEvidenceIds, hypothesisIds),
    scoresAfter,
  };
}

export function computeDiagnosticity(matrix, allEvidence, hypothesisIds) {
  return allEvidence.map(e => {
    const scores = hypothesisIds.map(hId => {
      const cell = matrix[`${e.id}__${hId}`];
      return cell ? scoreVal(cell.score) : 0;
    });
    const max = Math.max(...scores);
    const min = Math.min(...scores);
    const variance = scores.reduce((acc, s) => acc + Math.pow(s - (scores.reduce((a, b) => a + b, 0) / scores.length), 2), 0) / scores.length;
    return { id: e.id, description: e.description, range: max - min, variance, scores };
  }).sort((a, b) => b.variance - a.variance);
}
