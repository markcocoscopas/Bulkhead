import { useState } from 'react';
import { Card, Button, StepHeader, Alert, Badge } from '../components/ui';
import { SCORE_COLORS, SCORES, SCORE_DESCRIPTIONS } from '../components/ui';
import { scoreVal, computeTotals, rankHypotheses } from '../sensitivity';
import ImportPanel from '../components/ImportPanel';
import { downloadStep9Template, importStep9 } from '../importEngine';
import { exportStep9CSV } from '../export';

export default function Step9({ project, onUpdate }) {
  const s = project.ach.step9;
  const locked = s.locked;
  const step7Locked = project.ach.step7.locked;
  const [activeCell, setActiveCell] = useState(null);
  const [rationale, setRationale] = useState('');

  const allEvidence = [
    ...(project.cbef.step6.evidenceItems || []),
    ...(project.ach.step8.additionalEvidence || []),
  ];
  const hypotheses = project.ach.step7.hypotheses || [];

  const getCell = (eId, hId) => s.matrix?.[`${eId}__${hId}`] || null;

  const setScore = (eId, hId, score) => {
    if (locked) return;
    const key = `${eId}__${hId}`;
    const existing = s.matrix?.[key] || {};
    onUpdate({
      ...project,
      ach: {
        ...project.ach,
        step9: {
          ...s,
          matrix: {
            ...s.matrix,
            [key]: { ...existing, score },
          },
        },
      },
    });
    if (!existing.rationale) {
      setActiveCell({ eId, hId });
      setRationale('');
    }
  };

  const saveRationale = () => {
    if (!activeCell) return;
    const key = `${activeCell.eId}__${activeCell.hId}`;
    const existing = s.matrix?.[key] || {};
    onUpdate({
      ...project,
      ach: {
        ...project.ach,
        step9: {
          ...s,
          matrix: {
            ...s.matrix,
            [key]: { ...existing, rationale },
          },
        },
      },
    });
    setActiveCell(null);
    setRationale('');
  };

  const openRationale = (eId, hId) => {
    const cell = getCell(eId, hId);
    setActiveCell({ eId, hId });
    setRationale(cell?.rationale || '');
  };

  const totals = computeTotals(s.matrix || {}, allEvidence.map(e => e.id), hypotheses.map(h => h.id));
  const ranking = rankHypotheses(totals);

  const allCellsScored = allEvidence.length > 0 && hypotheses.length > 0 &&
    allEvidence.every(e => hypotheses.every(h => {
      const cell = getCell(e.id, h.id);
      return cell?.score && cell?.rationale?.length >= 10;
    }));

  const completionPct = allEvidence.length > 0 && hypotheses.length > 0
    ? Math.round(
        (allEvidence.reduce((acc, e) => acc + hypotheses.filter(h => {
          const c = getCell(e.id, h.id);
          return c?.score && c?.rationale?.length >= 10;
        }).length, 0) / (allEvidence.length * hypotheses.length)) * 100
      )
    : 0;

  const handleLock = () => {
    const now = Date.now();
    onUpdate({
      ...project,
      ach: { ...project.ach, step9: { ...s, locked: true } },
      auditLog: [...project.auditLog, { ts: now, action: 'Step 9 locked', detail: 'Matrix scoring complete' }],
    });
  };

  const confirmMatrixImport = ({ matrix: importedMatrix, importedCount }) => {
    onUpdate({
      ...project,
      ach: {
        ...project.ach,
        step9: { ...s, matrix: { ...(s.matrix || {}), ...importedMatrix } },
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={9} title="Matrix Construction & Scoring" locked={locked} stage={2} />
        <div className="flex items-center gap-2">
          {Object.keys(s.matrix || {}).length > 0 && (
            <button
              onClick={() => { try { exportStep9CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          {!locked && (
            <ImportPanel
              label="matrix scores"
              onDownloadTemplate={() => downloadStep9Template(allEvidence, hypotheses)}
              onParse={text => importStep9(text, allEvidence, hypotheses)}
              onConfirm={confirmMatrixImport}
              preview={d => (
                <p className="text-xs text-gray-300">
                  <span className="text-violet-400 font-bold">{d.importedCount}</span> cells imported
                  across <span className="text-violet-400">{allEvidence.length}</span> evidence items
                  × <span className="text-violet-400">{hypotheses.length}</span> hypotheses
                  {d.skippedCount > 0 && <span className="text-amber-400 ml-1">({d.skippedCount} rows skipped — unknown IDs)</span>}
                </p>
              )}
            />
          )}
        </div>
      </div>

      {!step7Locked && <Alert type="warn">Lock Step 7 before scoring the matrix.</Alert>}

      {step7Locked && (
        <>
          {/* Score key */}
          <Card>
            <div className="flex flex-wrap gap-3 text-sm">
              {SCORES.map(s => (
                <div key={s} className="flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${SCORE_COLORS[s]}`}>{s}</span>
                  <span className="text-gray-400">{SCORE_DESCRIPTIONS[s]}</span>
                </div>
              ))}
            </div>
          </Card>

          {/* Progress */}
          <div className="flex items-center gap-3">
            <div className="flex-1 bg-gray-800 rounded-full h-2">
              <div className="bg-violet-600 h-2 rounded-full transition-all" style={{ width: `${completionPct}%` }} />
            </div>
            <span className="text-sm text-gray-400">{completionPct}% scored with rationale</span>
          </div>

          {/* Matrix */}
          <div className="overflow-x-auto">
            <table className="text-sm border-collapse min-w-full">
              <thead>
                <tr>
                  <th className="text-left text-gray-400 font-medium text-xs pb-2 pr-3 w-48">Evidence Item</th>
                  {hypotheses.map(h => (
                    <th key={h.id} className="text-center text-violet-300 font-medium text-xs pb-2 px-2 min-w-28">
                      <div>{h.id}</div>
                      <div className="text-gray-400 font-normal truncate max-w-28">{h.label}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allEvidence.map(e => (
                  <tr key={e.id} className="border-t border-gray-700/50">
                    <td className="py-2 pr-3 align-top">
                      <div className="flex items-start gap-1.5">
                        <span className="font-mono text-xs text-indigo-400 shrink-0 mt-0.5">{e.id}</span>
                        <span className="text-gray-200 text-xs leading-tight">{e.description}</span>
                      </div>
                    </td>
                    {hypotheses.map(h => {
                      const cell = getCell(e.id, h.id);
                      const hasRationale = cell?.rationale?.length >= 10;
                      return (
                        <td key={h.id} className="py-2 px-2 text-center align-middle">
                          <div className="flex flex-col gap-1 items-center">
                            <div className="flex gap-0.5 flex-wrap justify-center">
                              {SCORES.map(sc => (
                                <button
                                  key={sc}
                                  disabled={locked}
                                  onClick={() => setScore(e.id, h.id, sc)}
                                  className={`px-1.5 py-0.5 rounded text-xs font-bold transition-all ${cell?.score === sc ? SCORE_COLORS[sc] : 'bg-gray-800 text-gray-500 hover:bg-gray-700 hover:text-gray-300'} ${locked ? 'cursor-default' : 'cursor-pointer'}`}
                                >
                                  {sc}
                                </button>
                              ))}
                            </div>
                            {cell?.score && (
                              <button
                                onClick={() => !locked && openRationale(e.id, h.id)}
                                className={`text-xs px-1 rounded ${hasRationale ? 'text-gray-400 hover:text-gray-200' : 'text-orange-400 hover:text-orange-200'} ${locked ? 'cursor-default' : 'cursor-pointer'}`}
                                title={cell.rationale || 'No rationale yet'}
                              >
                                {hasRationale ? '✓ rationale' : '⚠ add rationale'}
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-600">
                  <td className="py-2 pr-3 text-xs font-semibold text-gray-400">Inconsistency count</td>
                  {hypotheses.map(h => (
                    <td key={h.id} className="py-2 px-2 text-center">
                      <span className={`font-bold text-sm ${totals[h.id] === 0 ? 'text-emerald-400' : totals[h.id] <= 2 ? 'text-yellow-400' : totals[h.id] <= 5 ? 'text-orange-400' : 'text-red-400'}`}>
                        {totals[h.id] ?? 0}
                      </span>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Ranking */}
          {hypotheses.length > 0 && (
            <Card>
              <h3 className="text-sm font-semibold text-gray-300 mb-3">Current Ranking (least inconsistency = most supported)</h3>
              <div className="flex flex-wrap gap-2">
                {ranking.map((h, i) => (
                  <div key={h.id} className="flex items-center gap-2 bg-gray-800 rounded-lg px-3 py-2">
                    <span className="text-xs font-bold text-gray-500">#{i + 1}</span>
                    <span className="text-sm text-gray-200">{hypotheses.find(hy => hy.id === h.id)?.label || h.id}</span>
                    <span className={`text-sm font-bold ${i === 0 ? 'text-emerald-400' : i === ranking.length - 1 ? 'text-red-400' : 'text-gray-300'}`}>{h.score}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {!locked && (
            <div className="flex justify-between items-center pt-4 border-t border-gray-700">
              {!allCellsScored && (
                <p className="text-sm text-amber-400">All cells must be scored with a rationale (min 10 chars) before locking.</p>
              )}
              <div className="ml-auto">
                <Button onClick={handleLock} disabled={!allCellsScored}>
                  Lock Matrix →
                </Button>
              </div>
            </div>
          )}

          {/* Rationale modal */}
          {activeCell && (
            <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
              <div className="bg-gray-900 border border-gray-600 rounded-xl p-6 w-full max-w-lg shadow-2xl">
                <h3 className="font-semibold text-white mb-1">Scoring rationale</h3>
                <p className="text-sm text-gray-400 mb-3">
                  Evidence: <span className="text-indigo-300">{activeCell.eId}</span> ×{' '}
                  Hypothesis: <span className="text-violet-300">{activeCell.hId}</span>{' '}
                  — Score: <span className={`font-bold px-1.5 py-0.5 rounded text-xs ${SCORE_COLORS[getCell(activeCell.eId, activeCell.hId)?.score]}`}>
                    {getCell(activeCell.eId, activeCell.hId)?.score}
                  </span>
                </p>
                <textarea
                  value={rationale}
                  onChange={e => setRationale(e.target.value)}
                  rows={4}
                  autoFocus
                  placeholder="Explain why you scored this cell this way (minimum 10 characters)…"
                  className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-y mb-3"
                />
                <div className="flex justify-between items-center">
                  <span className="text-xs text-gray-500">{rationale.length} chars</span>
                  <div className="flex gap-3">
                    <Button variant="ghost" onClick={() => { setActiveCell(null); setRationale(''); }}>Cancel</Button>
                    <Button onClick={saveRationale} disabled={rationale.length < 10}>Save Rationale</Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
