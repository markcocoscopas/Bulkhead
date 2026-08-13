import { Card, Button, StepHeader, Alert, Badge } from '../components/ui';
import { computeTotals, rankHypotheses, computeDiagnosticity } from '../sensitivity';
import { SCORE_COLORS } from '../components/ui';
import { downloadMarkdown, downloadPDF, exportJSON } from '../export';

export default function Step12({ project, onUpdate }) {
  const step9Locked = project.ach.step9.locked;
  const hypotheses = project.ach.step7.hypotheses || [];
  const allEvidence = [
    ...(project.cbef.step6.evidenceItems || []),
    ...(project.ach.step8.additionalEvidence || []),
  ];
  const matrix = project.ach.step9.matrix || {};

  const totals = computeTotals(matrix, allEvidence.map(e => e.id), hypotheses.map(h => h.id));
  const ranking = rankHypotheses(totals);
  const diagnosticity = step9Locked ? computeDiagnosticity(matrix, allEvidence, hypotheses.map(h => h.id)) : [];

  const sensitivityResults = project.ach.step11.results;
  const testHRuns = project.ach.step11.testHRuns || [];
  const tests = sensitivityResults ? ['testA', 'testB', 'testC', 'testE', 'testF'] : [];

  const bestH = ranking[0];
  const worstH = ranking[ranking.length - 1];
  const margin = ranking.length > 1 ? ranking[1].score - ranking[0].score : null;

  return (
    <div className="space-y-6">
      <StepHeader number={12} title="Results & Reporting" locked={false} stage={2} />

      {!step9Locked && <Alert type="warn">Complete and lock the scoring matrix in Step 9 before reviewing results.</Alert>}

      {step9Locked && (
        <>
          <Card className="border-violet-600 bg-violet-950/20">
            <h3 className="text-lg font-bold text-violet-300 mb-4">Summary Dashboard</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Most Supported</p>
                <p className="font-bold text-emerald-300">{hypotheses.find(h => h.id === bestH?.id)?.label || '—'}</p>
                <p className="text-sm text-gray-400 mt-1">Inconsistency score: <span className="font-mono text-emerald-400">{bestH?.score ?? '—'}</span></p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Least Supported</p>
                <p className="font-bold text-red-300">{hypotheses.find(h => h.id === worstH?.id)?.label || '—'}</p>
                <p className="text-sm text-gray-400 mt-1">Inconsistency score: <span className="font-mono text-red-400">{worstH?.score ?? '—'}</span></p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Margin (1st → 2nd)</p>
                <p className="font-bold text-gray-200 text-2xl">{margin ?? '—'}</p>
                <p className="text-xs text-gray-500 mt-1">points difference</p>
              </div>
            </div>

            <h4 className="text-sm font-semibold text-gray-300 mb-2">Full Ranking</h4>
            <div className="space-y-2 mb-6">
              {ranking.map((h, i) => {
                const hyp = hypotheses.find(hy => hy.id === h.id);
                return (
                  <div key={h.id} className="flex items-center gap-3 bg-gray-800 rounded-lg px-4 py-2">
                    <span className="text-sm font-bold text-gray-500 w-6">#{i + 1}</span>
                    <div className="flex-1">
                      <span className="text-sm font-medium text-gray-200">{hyp?.label}</span>
                      <Badge color="purple" className="ml-2">{h.id}</Badge>
                    </div>
                    <span className={`font-bold text-lg ${i === 0 ? 'text-emerald-400' : i === ranking.length - 1 ? 'text-red-400' : 'text-gray-300'}`}>
                      {h.score}
                    </span>
                  </div>
                );
              })}
            </div>

            {sensitivityResults && (
              <>
                <h4 className="text-sm font-semibold text-gray-300 mb-2">Sensitivity Summary</h4>
                <div className="overflow-x-auto mb-6">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-gray-400 text-left">
                        <th className="pb-1 pr-4">Test</th>
                        <th className="pb-1 text-center">Ranking preserved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tests.map(key => {
                        const t = sensitivityResults[key];
                        if (!t) return null;
                        return (
                          <tr key={key} className="border-t border-gray-700/50">
                            <td className="py-1.5 pr-4 text-gray-300">{t.label}</td>
                            <td className="py-1.5 text-center">
                              <span className={`px-2 py-0.5 rounded text-xs font-bold ${t.preserved ? 'bg-emerald-900/60 text-emerald-300' : 'bg-red-900/60 text-red-300'}`}>
                                {t.preserved ? 'Yes' : 'No'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {sensitivityResults.testD && (
                        <tr className="border-t border-gray-700/50">
                          <td className="py-1.5 pr-4 text-gray-300">{sensitivityResults.testD.label}</td>
                          <td className="py-1.5 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-bold ${!sensitivityResults.testD.anyChangedRanking ? 'bg-emerald-900/60 text-emerald-300' : 'bg-amber-900/60 text-amber-300'}`}>
                              {!sensitivityResults.testD.anyChangedRanking ? 'All preserved' : 'Some changed'}
                            </span>
                          </td>
                        </tr>
                      )}
                      {testHRuns.map((run, idx) => {
                        // Not-degradable runs (no numeric value) carry no preserved
                        // verdict — render distinctly rather than as a Yes/No pass.
                        const degradable = run.status ? run.status !== 'not_degradable' : true;
                        return (
                          <tr key={idx} className="border-t border-gray-700/50">
                            <td className="py-1.5 pr-4 text-gray-300">
                              Test H run {idx + 1}: {run.constraintLabel} ÷{run.factor}x
                            </td>
                            <td className="py-1.5 text-center">
                              {degradable ? (
                                <span className={`px-2 py-0.5 rounded text-xs font-bold ${run.preserved ? 'bg-emerald-900/60 text-emerald-300' : 'bg-red-900/60 text-red-300'}`}>
                                  {run.preserved ? 'Yes' : 'No'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-700/60 text-slate-300">
                                  Not degradable
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Priority 3: Margin interpretation note */}
                {sensitivityResults.testF && sensitivityResults.testF.margin !== null && (
                  <div className="bg-gray-800/60 border border-gray-600 rounded-lg px-4 py-3 text-sm text-gray-300 mb-4">
                    <span className="font-semibold text-gray-200">Note on margin interpretation: </span>
                    A floor margin of <span className="font-bold text-amber-300">{sensitivityResults.testF.margin}</span> point(s)
                    means that even under the most extreme adjustments (Test F), the least supported hypothesis
                    remains {sensitivityResults.testF.margin} point(s) above the next hypothesis.
                    Whether this margin is analytically significant depends on the total number of evidence items and
                    the domain. As a general guideline, a margin that survives Test F is considered robust regardless
                    of absolute size, since Test F applies the maximum possible adjustment.
                  </div>
                )}
              </>
            )}

            <h4 className="text-sm font-semibold text-gray-300 mb-2">Top 5 Most Diagnostic Items</h4>
            <div className="space-y-2">
              {diagnosticity.slice(0, 5).map((d, i) => (
                <div key={d.id} className="flex items-center gap-2 text-sm">
                  <span className="text-gray-500 w-4">#{i + 1}</span>
                  <span className="font-mono text-xs text-indigo-400 w-20 shrink-0">{d.id}</span>
                  <span className="text-gray-200 flex-1 truncate">{d.description}</span>
                  <span className="text-xs text-emerald-400 font-bold">range: {d.range}</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Irreducible core */}
          <Card>
            <h3 className="font-semibold text-gray-200 mb-2">Irreducible Core</h3>
            <p className="text-sm text-gray-400 mb-3">Evidence items that, if removed, change the ranking (based on sensitivity tests).</p>
            {sensitivityResults ? (
              <IrreducibleCore project={project} allEvidence={allEvidence} hypotheses={hypotheses} sensitivityResults={sensitivityResults} />
            ) : (
              <Alert type="warn">Run sensitivity analysis in Step 11 to identify the irreducible core.</Alert>
            )}
          </Card>

          {/* Export */}
          <Card className="border-gray-600">
            <h3 className="font-semibold text-gray-200 mb-4">Export Report</h3>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => downloadMarkdown(project)} variant="secondary">
                ↓ Download Markdown
              </Button>
              <Button onClick={() => downloadPDF(project)} variant="secondary">
                ↓ Download PDF
              </Button>
              <Button onClick={() => exportJSON(project)} variant="ghost">
                ↓ Export JSON (backup)
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-3">
              The Markdown and PDF reports include the full methodology description, constraint inventory, evidence inventory, hypotheses, matrix with cell rationales, sensitivity analysis, and audit trail.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function IrreducibleCore({ project, allEvidence, hypotheses, sensitivityResults }) {
  const matrix = project.ach.step9.matrix || {};
  const hIds = hypotheses.map(h => h.id);
  const eIds = allEvidence.map(e => e.id);

  const baseRanking = rankHypotheses(computeTotals(matrix, eIds, hIds));
  const baseOrder = baseRanking.map(h => h.id).join(',');

  const core = allEvidence.filter(e => {
    const filteredIds = eIds.filter(id => id !== e.id);
    const afterTotals = computeTotals(matrix, filteredIds, hIds);
    const afterOrder = rankHypotheses(afterTotals).map(h => h.id).join(',');
    return afterOrder !== baseOrder;
  });

  if (core.length === 0) {
    return <p className="text-sm text-emerald-400">No single item removal changes the ranking. The finding is broadly robust.</p>;
  }

  return (
    <div className="space-y-2">
      {core.map(e => (
        <div key={e.id} className="flex items-center gap-2 text-sm border border-orange-800/50 rounded-lg px-3 py-2">
          <span className="font-mono text-xs text-indigo-400 shrink-0">{e.id}</span>
          <span className="text-orange-200 flex-1 truncate">{e.description}</span>
          <Badge color="amber">Core</Badge>
        </div>
      ))}
    </div>
  );
}
