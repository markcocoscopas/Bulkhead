import { Card, StepHeader, Alert, Textarea, Badge } from '../components/ui';
import { computeDiagnosticity, scoreVal } from '../sensitivity';
import { SCORE_COLORS } from '../components/ui';

export default function Step10({ project, onUpdate }) {
  const s = project.ach.step10;
  const step9Locked = project.ach.step9.locked;
  const allEvidence = [
    ...(project.cbef.step6.evidenceItems || []),
    ...(project.ach.step8.additionalEvidence || []),
  ];
  const hypotheses = project.ach.step7.hypotheses || [];
  const matrix = project.ach.step9.matrix || {};

  const diagnosticity = step9Locked
    ? computeDiagnosticity(matrix, allEvidence, hypotheses.map(h => h.id))
    : [];

  const top = diagnosticity.slice(0, 3);
  const bottom = diagnosticity.slice(-3).reverse();

  const highDiagnosticItems = diagnosticity.filter(d => d.range > 0).slice(0, 5);

  const mostDiagnosticAreReliable = highDiagnosticItems.every(d => {
    const item = allEvidence.find(e => e.id === d.id);
    return item && !item.contested && (item.confidence === 'high' || item.confidence === 'medium');
  });

  return (
    <div className="space-y-6">
      <StepHeader number={10} title="Diagnosticity Analysis" locked={false} stage={2} />

      {!step9Locked && <Alert type="warn">Lock the scoring matrix in Step 9 before running diagnosticity analysis.</Alert>}

      {step9Locked && (
        <>
          <Alert type="info">
            Diagnostic evidence items are those with the greatest score divergence across hypotheses — they are doing the most analytical work. Least diagnostic items score similarly across all hypotheses.
          </Alert>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <h3 className="font-semibold text-emerald-300 mb-3">Most Diagnostic (highest variance)</h3>
              <div className="space-y-3">
                {top.map((d, i) => (
                  <DiagItem key={d.id} d={d} rank={i + 1} hypotheses={hypotheses} allEvidence={allEvidence} type="top" />
                ))}
              </div>
            </Card>

            <Card>
              <h3 className="font-semibold text-gray-400 mb-3">Least Diagnostic (uniform scores)</h3>
              <div className="space-y-3">
                {bottom.map((d, i) => (
                  <DiagItem key={d.id} d={d} rank={diagnosticity.length - i} hypotheses={hypotheses} allEvidence={allEvidence} type="bottom" />
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <h3 className="font-semibold text-gray-200 mb-3">All Evidence by Diagnostic Power</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-400 text-xs uppercase tracking-wide">
                    <th className="pb-2 pr-3">#</th>
                    <th className="pb-2 pr-3">ID</th>
                    <th className="pb-2 pr-3">Description</th>
                    <th className="pb-2 pr-3">Range</th>
                    <th className="pb-2">Scores per hypothesis</th>
                  </tr>
                </thead>
                <tbody>
                  {diagnosticity.map((d, i) => (
                    <tr key={d.id} className="border-t border-gray-700/50">
                      <td className="py-1.5 pr-3 text-gray-500">{i + 1}</td>
                      <td className="py-1.5 pr-3 font-mono text-xs text-indigo-400">{d.id}</td>
                      <td className="py-1.5 pr-3 text-gray-200 max-w-xs truncate">{d.description}</td>
                      <td className="py-1.5 pr-3">
                        <span className={`font-bold ${d.range > 1 ? 'text-emerald-400' : d.range === 1 ? 'text-yellow-400' : 'text-gray-500'}`}>{d.range}</span>
                      </td>
                      <td className="py-1.5">
                        <div className="flex gap-1">
                          {hypotheses.map((h, hi) => {
                            const sv = d.scores[hi];
                            const scoreKey = sv === 0 ? 'N' : sv === 1 ? 'I' : 'II';
                            const cell = matrix[`${d.id}__${h.id}`];
                            const displayScore = cell?.score || '—';
                            return (
                              <span key={h.id} className={`text-xs px-1.5 py-0.5 rounded font-bold ${displayScore !== '—' ? SCORE_COLORS[displayScore] : 'bg-gray-700 text-gray-500'}`} title={h.label}>
                                {displayScore}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {highDiagnosticItems.length > 0 && !mostDiagnosticAreReliable && (
            <Alert type="warn">
              <strong>Reliability check:</strong> The most diagnostic items include contested or low-confidence evidence. The finding may be fragile — these items are doing the most analytical work but may be least reliable.
            </Alert>
          )}

          <Card>
            <Textarea
              label="Diagnosticity analysis notes"
              value={s.notes || ''}
              onChange={v => onUpdate({ ...project, ach: { ...project.ach, step10: { ...s, notes: v } } })}
              placeholder="Record observations about which evidence is doing the most analytical work, and whether those items are the most reliable…"
              rows={4}
            />
          </Card>
        </>
      )}
    </div>
  );
}

function DiagItem({ d, rank, hypotheses, allEvidence, type }) {
  const item = allEvidence.find(e => e.id === d.id);
  return (
    <div className="border border-gray-700 rounded-lg p-3">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xs font-bold text-gray-500">#{rank}</span>
        <span className="font-mono text-xs text-indigo-400">{d.id}</span>
        {item?.contested && <Badge color="red">Contested</Badge>}
        {item?.confidence && <Badge color={item.confidence === 'high' ? 'green' : item.confidence === 'medium' ? 'amber' : 'red'}>{item.confidence}</Badge>}
        <span className={`text-xs font-bold ml-auto ${type === 'top' ? 'text-emerald-400' : 'text-gray-500'}`}>
          range: {d.range}
        </span>
      </div>
      <p className="text-xs text-gray-300 truncate">{d.description}</p>
    </div>
  );
}
