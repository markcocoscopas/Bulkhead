import { useState } from 'react';
import { Card, Button, Input, Select, StepHeader, Alert, Badge } from '../components/ui';
import { runAllSensitivityTests, runDegradeParameterTest, computeTotals, rankHypotheses, compareRankings } from '../sensitivity';
import { exportSensitivityJSON, exportSensitivityCSV } from '../export';

const DEGRADE_DEFAULTS = { constraintId: '', scenario: 'central', factor: '10', deficitPersists: true, affectedItems: [], result: null };

// Resolve three-way outcome from new `rankOutcome` field or legacy `preserved` boolean.
// Returns { outcome, label, badgeClass, textClass }
function resolveOutcome(result) {
  const outcome = result.rankOutcome || (result.preserved ? 'preserved' : 'changed');
  switch (outcome) {
    case 'preserved':
      return { outcome, label: 'Robust', badgeClass: 'bg-emerald-900/60 text-emerald-300', textClass: 'text-emerald-400', borderClass: 'border-emerald-600' };
    case 'collapsed_to_tie':
      return { outcome, label: 'Collapsed to tie', badgeClass: 'bg-amber-900/60 text-amber-300', textClass: 'text-amber-400', borderClass: 'border-amber-600' };
    case 'changed':
    default:
      return { outcome, label: 'Not robust', badgeClass: 'bg-red-900/60 text-red-300', textClass: 'text-red-400', borderClass: 'border-red-600' };
  }
}

// A run is "degradable" iff a numeric value was present. Not-degradable runs carry
// no robust/not-robust verdict — the absence of a value is the finding, not an
// insensitivity result. Legacy runs saved before the `status` field existed fall
// back to their `preserved` flag.
const isDegradable = (run) => (run.status ? run.status !== 'not_degradable' : true);

export default function Step11({ project, onUpdate }) {
  const s = project.ach.step11;
  const step9Locked = project.ach.step9.locked;
  const [running, setRunning] = useState(false);
  const [customTest, setCustomTest] = useState({ items: [], label: '', run: false, result: null });
  const [degrade, setDegrade] = useState(DEGRADE_DEFAULTS);

  const hypotheses = project.ach.step7.hypotheses || [];
  const allEvidence = [
    ...(project.cbef.step6.evidenceItems || []),
    ...(project.ach.step8.additionalEvidence || []),
  ];

  const runTests = () => {
    setRunning(true);
    setTimeout(() => {
      const results = runAllSensitivityTests(project);
      onUpdate({
        ...project,
        ach: { ...project.ach, step11: { results } },
        auditLog: [...project.auditLog, { ts: Date.now(), action: 'Step 11: Sensitivity analysis run', detail: Object.keys(results).join(', ') }],
      });
      setRunning(false);
    }, 100);
  };

  const runCustomTest = () => {
    if (customTest.items.length === 0) return;
    const matrix = project.ach.step9.matrix || {};
    const filteredIds = allEvidence.map(e => e.id).filter(id => !customTest.items.includes(id));
    const hIds = hypotheses.map(h => h.id);
    const before = rankHypotheses(computeTotals(matrix, allEvidence.map(e => e.id), hIds));
    const after = rankHypotheses(computeTotals(matrix, filteredIds, hIds));
    const rankOutcome = compareRankings(before, after);
    setCustomTest({ ...customTest, run: true, result: { before, after, rankOutcome, preserved: rankOutcome === 'preserved' } });
  };

  const results = s.results;

  return (
    <div className="space-y-6">
      <StepHeader number={11} title="Sensitivity Analysis" locked={false} stage={2} />

      {!step9Locked && <Alert type="warn">Lock the matrix in Step 9 before running sensitivity analysis.</Alert>}

      {step9Locked && (
        <>
          <Alert type="info">
            Automated sensitivity tests check whether the ranking of hypotheses is robust to removing contested evidence, collapsing correlated clusters, and applying generous rescoring. Tests A–F run automatically.
          </Alert>

          <div className="flex gap-3 flex-wrap">
            <Button onClick={runTests} disabled={running}>
              {running ? 'Running…' : results ? '↺ Re-run All Tests' : '▶ Run All Sensitivity Tests'}
            </Button>
            {results && (
              <>
                <Button onClick={() => { try { exportSensitivityJSON(project); } catch (e) { alert(e.message); } }} variant="secondary" size="sm">
                  ↓ Export JSON
                </Button>
                <Button onClick={() => { try { exportSensitivityCSV(project); } catch (e) { alert(e.message); } }} variant="secondary" size="sm">
                  ↓ Export CSV
                </Button>
              </>
            )}
          </div>

          {results && (
            <div className="space-y-4">
              {['testA', 'testB', 'testC', 'testE', 'testF'].map(key => {
                const t = results[key];
                if (!t) return null;
                return (
                  <TestResult key={key} test={t} hypotheses={hypotheses} testKey={key} />
                );
              })}

              {results.testD && (
                <Card>
                  <h3 className="font-semibold text-gray-200 mb-1">{results.testD.label}</h3>
                  <p className="text-sm text-gray-400 mb-3">{results.testD.description}</p>
                  <div className="space-y-2">
                    {Object.entries(results.testD.perHypothesis).map(([hId, r]) => {
                      const h = hypotheses.find(hy => hy.id === hId);
                      const { label: oLabel, textClass } = resolveOutcome(r);
                      return (
                        <div key={hId} className="flex items-center gap-3 text-sm">
                          <Badge color="purple">{hId}</Badge>
                          <span className="text-gray-300 truncate">{h?.label}</span>
                          <span className={`ml-auto font-medium ${textClass}`}>
                            {oLabel === 'Robust' ? 'Ranking preserved' : oLabel === 'Collapsed to tie' ? 'Collapsed to tie' : 'Ranking changed'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {!results.testD.anyChangedRanking && (
                    <Alert type="success" className="mt-3">No per-hypothesis rescoring changes the ranking.</Alert>
                  )}
                </Card>
              )}
            </div>
          )}

          {/* Test G: Custom */}
          <Card className="border border-gray-600">
            <h3 className="font-semibold text-gray-200 mb-1">Test G: Custom Sensitivity Test</h3>
            <p className="text-sm text-gray-400 mb-3">Select specific evidence items to remove and see whether the ranking changes.</p>
            <div className="space-y-2 max-h-48 overflow-y-auto mb-3">
              {allEvidence.map(e => (
                <label key={e.id} className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={customTest.items.includes(e.id)}
                    onChange={() => setCustomTest({ ...customTest, items: customTest.items.includes(e.id) ? customTest.items.filter(i => i !== e.id) : [...customTest.items, e.id], run: false, result: null })}
                    className="w-4 h-4 accent-violet-500"
                  />
                  <span className="font-mono text-xs text-indigo-400 w-20 shrink-0">{e.id}</span>
                  <span className="truncate">{e.description}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-3 items-center">
              <Button onClick={runCustomTest} disabled={customTest.items.length === 0} variant="secondary" size="sm">
                Run Custom Test
              </Button>
              {customTest.run && customTest.result && (() => {
                const { label: oLabel, textClass } = resolveOutcome(customTest.result);
                const icon = oLabel === 'Robust' ? '✓' : '⚠';
                return (
                  <span className={`text-sm font-medium ${textClass}`}>
                    {icon} {oLabel === 'Robust' ? 'Ranking preserved' : oLabel === 'Collapsed to tie' ? 'Collapsed to tie' : 'Ranking changed'}
                  </span>
                );
              })()}
            </div>
            {customTest.run && customTest.result && (
              <RankingTable before={customTest.result.before} after={customTest.result.after} hypotheses={hypotheses} />
            )}
          </Card>

          {/* Test H: Degrade Key Parameter */}
          <TestH
            project={project}
            allEvidence={allEvidence}
            hypotheses={hypotheses}
            degrade={degrade}
            setDegrade={setDegrade}
            onSaveRun={(run) => {
              const now = Date.now();
              const updated = {
                ...project,
                ach: {
                  ...project.ach,
                  step11: {
                    ...s,
                    testHRuns: [...(s.testHRuns || []), run],
                  },
                },
                auditLog: [...project.auditLog, { ts: now, action: 'Test H run', detail: `${run.constraintLabel} /${run.factor}x — status: ${run.status}` }],
              };
              onUpdate(updated);
              setDegrade(DEGRADE_DEFAULTS);
            }}
            savedRuns={s.testHRuns || []}
            onDeleteRun={(idx) => {
              const runs = [...(s.testHRuns || [])];
              runs.splice(idx, 1);
              onUpdate({ ...project, ach: { ...project.ach, step11: { ...s, testHRuns: runs } } });
            }}
          />
        </>
      )}
    </div>
  );
}

function TestResult({ test, hypotheses, testKey }) {
  const [open, setOpen] = useState(false);
  const { label: outcomeLabel, badgeClass, borderClass } = resolveOutcome(test);

  return (
    <Card className={`border-l-4 ${borderClass}`}>
      <div className="flex items-start justify-between cursor-pointer" onClick={() => setOpen(!open)}>
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-1">
            <h3 className="font-semibold text-gray-200">{test.label}</h3>
            <span className={`px-2 py-0.5 rounded text-xs font-bold ${badgeClass}`}>
              {outcomeLabel}
            </span>
            {testKey === 'testF' && test.margin !== null && (
              <span className="text-xs text-gray-400">Floor margin: {test.margin}</span>
            )}
          </div>
          <p className="text-sm text-gray-400">{test.description}</p>
        </div>
        <span className="text-gray-500 ml-4">{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div className="mt-4 pt-4 border-t border-gray-700">
          <RankingTable before={test.before} after={test.after || test.before} hypotheses={hypotheses} scoresBefore={test.scoresBefore} scoresAfter={test.scoresAfter} />
          {testKey === 'testF' && (
            <Alert type="info" className="mt-3">
              The absolute floor: the most-inconsistent hypothesis scores {test.floorScore ?? '—'} under maximum adjustment, with a margin of {test.margin ?? '—'} over the second-least supported.
            </Alert>
          )}
        </div>
      )}
    </Card>
  );
}

const SCENARIO_OPTIONS = [
  { value: 'conservative', label: 'Conservative' },
  { value: 'central', label: 'Central' },
  { value: 'aggressive', label: 'Aggressive' },
];

function TestH({ project, allEvidence, hypotheses, degrade, setDegrade, onSaveRun, savedRuns, onDeleteRun }) {
  const constraints = project.cbef.step2.constraints || [];
  const constraintOptions = [
    { value: '', label: '— select constraint —' },
    ...constraints.map((c, i) => ({ value: c.id, label: `C${i + 1}: ${c.name}` })),
  ];

  const selectedConstraint = constraints.find(c => c.id === degrade.constraintId);
  const selectedParam = selectedConstraint?.[degrade.scenario];
  const rawValue = selectedParam?.value || '';

  // Preview degraded value. Mirrors runDegradeParameterTest: commas are stripped
  // before matching, so the substitution must run against the normalized string —
  // replacing into rawValue (with its comma) would leave the preview unchanged.
  const normalizedRaw = rawValue.replace(/,/g, '');
  const numMatch = normalizedRaw.match(/^([+-]?\d+\.?\d*(?:e[+-]?\d+)?)/i);
  let previewDegraded = rawValue;
  if (numMatch && parseFloat(degrade.factor) > 0) {
    const orig = parseFloat(numMatch[1]);
    const deg = orig / parseFloat(degrade.factor);
    previewDegraded = normalizedRaw.replace(numMatch[1], deg.toLocaleString('en-US', { maximumFractionDigits: 4 }));
  }

  const canRun = degrade.constraintId && parseFloat(degrade.factor) > 0;

  const runTest = () => {
    if (!canRun) return;
    const result = runDegradeParameterTest(
      project,
      degrade.constraintId,
      degrade.scenario,
      parseFloat(degrade.factor),
      degrade.deficitPersists,
      degrade.affectedItems,
    );
    if (result) onSaveRun(result);
  };

  const cbefItems = project.cbef.step6.evidenceItems || [];

  return (
    <Card className="border border-amber-700/50">
      <h3 className="font-semibold text-amber-300 mb-1">Test H: Degrade Key Parameter</h3>
      <p className="text-sm text-gray-400 mb-4">
        Artificially reduce a constraint parameter value and observe whether the matrix ranking is robust to that reduction.
        This is a read-only "what if" — Stage 1 is not modified.
      </p>

      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Select
            label="Constraint"
            value={degrade.constraintId}
            onChange={v => setDegrade({ ...degrade, constraintId: v, affectedItems: [], result: null })}
            options={constraintOptions}
          />
          <Select
            label="Scenario to degrade"
            value={degrade.scenario}
            onChange={v => setDegrade({ ...degrade, scenario: v })}
            options={SCENARIO_OPTIONS}
          />
          <Input
            label="Degradation factor (÷)"
            value={degrade.factor}
            onChange={v => setDegrade({ ...degrade, factor: v })}
            placeholder="e.g. 10"
            type="number"
          />
        </div>

        {selectedConstraint && (
          <div className="bg-gray-800 rounded-lg p-3 text-sm space-y-1">
            <div className="flex items-center gap-4">
              <span className="text-gray-400">Original value:</span>
              <span className="font-mono text-amber-300">{rawValue || '—'}</span>
              {selectedParam?.source && <span className="text-xs text-gray-500">({selectedParam.source})</span>}
            </div>
            {numMatch ? (
              <div className="flex items-center gap-4">
                <span className="text-gray-400">Degraded value (÷{degrade.factor}):</span>
                <span className="font-mono text-orange-300">{previewDegraded || '—'}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-slate-400">
                <span className="inline-block px-2 py-0.5 rounded bg-slate-700/60 text-slate-300 text-xs font-semibold">Not degradable</span>
                <span className="text-xs">No numeric value present — this parameter cannot be degraded.</span>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="text-sm font-medium text-gray-300 block mb-2">
            Does the deficit persist with the degraded value?
          </label>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
              <input type="radio" checked={degrade.deficitPersists === true}
                onChange={() => setDegrade({ ...degrade, deficitPersists: true, affectedItems: [] })}
                className="accent-orange-500" />
              Yes — deficit persists (ranking unaffected)
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
              <input type="radio" checked={degrade.deficitPersists === false}
                onChange={() => setDegrade({ ...degrade, deficitPersists: false })}
                className="accent-emerald-500" />
              No — deficit disappears at this value
            </label>
          </div>
        </div>

        {!degrade.deficitPersists && (
          <div>
            <label className="text-sm font-medium text-gray-300 block mb-2">
              Select CBEF evidence items derived from this constraint (will be rescored N):
            </label>
            <div className="space-y-1 max-h-40 overflow-y-auto bg-gray-800 rounded-lg p-3">
              {cbefItems.map(e => (
                <label key={e.id} className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={degrade.affectedItems.includes(e.id)}
                    onChange={() => {
                      const items = degrade.affectedItems.includes(e.id)
                        ? degrade.affectedItems.filter(i => i !== e.id)
                        : [...degrade.affectedItems, e.id];
                      setDegrade({ ...degrade, affectedItems: items });
                    }}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="font-mono text-xs text-indigo-400 w-24 shrink-0">{e.id}</span>
                  <span className="truncate">{e.description}</span>
                </label>
              ))}
              {cbefItems.length === 0 && <p className="text-gray-500 text-sm italic">No CBEF items available.</p>}
            </div>
          </div>
        )}

        <Button onClick={runTest} disabled={!canRun} variant="secondary">
          Run Test H
        </Button>
      </div>

      {/* Saved Test H runs — degradable runs and not-degradable parameters are
          kept in separate lists with distinct styling. Not-degradable parameters
          carry no robust/not-robust verdict and are excluded from the tested count. */}
      {savedRuns.length > 0 && (() => {
        const withIdx = savedRuns.map((run, idx) => ({ run, idx }));
        const degraded = withIdx.filter(({ run }) => isDegradable(run));
        const notDegradable = withIdx.filter(({ run }) => !isDegradable(run));
        return (
          <div className="mt-6 pt-4 border-t border-gray-700 space-y-5">
            {degraded.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-gray-300">
                  Previous Test H Runs <span className="text-gray-500 font-normal">({degraded.length} parameter{degraded.length === 1 ? '' : 's'} tested)</span>
                </h4>
                {degraded.map(({ run, idx }) => {
                  const { label: oLabel, textClass, borderClass } = resolveOutcome(run);
                  const icon = oLabel === 'Robust' ? '✓' : '⚠';
                  return (
                  <div key={idx} className={`border-l-4 ${borderClass} pl-3 py-2`}>
                    <div className="flex justify-between items-start">
                      <div className="space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-amber-300">{run.constraintLabel}</span>
                          <Badge color="amber">{run.scenario}</Badge>
                          <span className="text-gray-400">÷{run.factor}x</span>
                          <span className={`font-bold ${textClass}`}>
                            {icon} {oLabel}
                          </span>
                        </div>
                        <div className="text-gray-400 font-mono text-xs">
                          {run.originalValue} → {run.degradedValue}
                        </div>
                        <div className="text-gray-400 text-xs">
                          Deficit: <span className={run.deficitPersists ? 'text-orange-400' : 'text-emerald-400'}>
                            {run.deficitPersists ? 'persists' : 'disappears'}
                          </span>
                          {!run.deficitPersists && run.affectedItems.length > 0 && (
                            <span className="ml-2 text-amber-400">Rescored: {run.affectedItems.join(', ')}</span>
                          )}
                        </div>
                        {run.newRanking && (
                          <div className="text-xs text-gray-400">
                            New ranking: {run.newRanking.map((h, i) => `#${h.rank ?? i + 1} ${h.id}(${h.score})`).join(' > ')}
                          </div>
                        )}
                      </div>
                      <button onClick={() => onDeleteRun(idx)} className="text-gray-600 hover:text-red-400 text-xs ml-3 shrink-0">✕</button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            {notDegradable.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-400">
                  Not degradable — no numeric value <span className="text-slate-500 font-normal">(excluded from tested count)</span>
                </h4>
                {notDegradable.map(({ run, idx }) => (
                  <div key={idx} className="border-l-4 border-slate-600 bg-slate-800/30 pl-3 py-2 rounded-r">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-300">{run.constraintLabel}</span>
                          <Badge color="amber">{run.scenario}</Badge>
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-700/60 text-slate-300 text-xs font-semibold">Not degradable</span>
                        </div>
                        <div className="text-slate-500 text-xs">
                          No numeric value present — this parameter cannot be degraded, so no robustness verdict applies. The absence of a defensible value is itself the finding.
                        </div>
                      </div>
                      <button onClick={() => onDeleteRun(idx)} className="text-gray-600 hover:text-red-400 text-xs ml-3 shrink-0">✕</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </Card>
  );
}

function RankingTable({ before, after, hypotheses, scoresBefore, scoresAfter }) {
  // Detect ties in after ranking
  const afterTiedRanks = new Set();
  if (after) {
    const rankCounts = {};
    for (const h of after) {
      rankCounts[h.rank] = (rankCounts[h.rank] || 0) + 1;
    }
    for (const [rank, count] of Object.entries(rankCounts)) {
      if (count > 1) afterTiedRanks.add(Number(rank));
    }
  }

  return (
    <div className="overflow-x-auto mt-2">
      <table className="text-sm w-full">
        <thead>
          <tr className="text-xs text-gray-400 text-left">
            <th className="pb-1 pr-4">Hypothesis</th>
            <th className="pb-1 pr-4 text-center">Score before</th>
            <th className="pb-1 pr-4 text-center">Score after</th>
            <th className="pb-1 pr-4 text-center">Rank before</th>
            <th className="pb-1 pr-4 text-center">Rank after</th>
            <th className="pb-1 text-center">Change</th>
          </tr>
        </thead>
        <tbody>
          {hypotheses.map(h => {
            const b = before.find(r => r.id === h.id);
            const a = after?.find(r => r.id === h.id);
            const bRank = b?.rank ?? '—';
            const aRank = a?.rank ?? '—';
            const isTied = typeof aRank === 'number' && afterTiedRanks.has(aRank);
            const rankDiff = (typeof bRank === 'number' && typeof aRank === 'number') ? aRank - bRank : null;
            return (
              <tr key={h.id} className={`border-t border-gray-700/50 ${isTied ? 'bg-amber-900/10' : ''}`}>
                <td className="py-1.5 pr-4">
                  <div className="flex items-center gap-2">
                    <Badge color="purple">{h.id}</Badge>
                    <span className="text-gray-200 truncate max-w-40">{h.label}</span>
                  </div>
                </td>
                <td className="py-1.5 pr-4 text-center font-mono text-gray-300">
                  {scoresBefore?.[h.id] ?? b?.score ?? '—'}
                </td>
                <td className="py-1.5 pr-4 text-center font-mono text-gray-300">
                  {scoresAfter?.[h.id] ?? a?.score ?? '—'}
                </td>
                <td className="py-1.5 pr-4 text-center font-mono text-gray-400">
                  #{bRank}
                </td>
                <td className={`py-1.5 pr-4 text-center font-mono ${isTied ? 'text-amber-300 font-bold' : 'text-gray-400'}`}>
                  #{aRank}{isTied ? ' (tied)' : ''}
                </td>
                <td className="py-1.5 text-center">
                  {rankDiff !== null && rankDiff !== 0 ? (
                    <span className={rankDiff > 0 ? 'text-red-400' : 'text-emerald-400'}>
                      {rankDiff > 0 ? `▼ ${rankDiff}` : `▲ ${Math.abs(rankDiff)}`}
                    </span>
                  ) : isTied ? (
                    <span className="text-amber-400">⚠ tie</span>
                  ) : <span className="text-gray-500">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
