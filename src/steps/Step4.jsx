import { Card, StepHeader, Alert, Textarea, Badge } from '../components/ui';

export default function Step4({ project, onUpdate }) {
  const s = project.cbef.step4;
  const step3Locked = project.cbef.step3.locked;
  // Stage 1 is sealed at THE WALL, so these notes are read-only from then on.
  const frozen = !!project.cbef.locked;
  const constraints = project.cbef.step2.constraints || [];

  const updateNotes = (v) => {
    if (frozen) return;
    onUpdate({ ...project, cbef: { ...project.cbef, step4: { ...s, userNotes: v } } });
  };

  return (
    <div className="space-y-6">
      <StepHeader number={4} title="Bounded Scenario Modelling" locked={frozen} stage={1} />

      {frozen && <Alert type="success">Step 4 is sealed with the rest of Stage 1 at THE WALL and can no longer be edited.</Alert>}

      {!step3Locked && <Alert type="warn">Complete and lock Step 3 before scenario modelling.</Alert>}

      {step3Locked && (
        <>
          <Alert type="info">
            Review your three parameter scenarios (Conservative / Central / Aggressive) below. For each constraint, assess whether the claim's requirements can be met within the stated bounds. Record your analysis and any surplus/deficit observations in the notes.
          </Alert>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-gray-400 text-xs uppercase tracking-wide">
                  <th className="py-2 pr-4">Constraint</th>
                  <th className="py-2 pr-4">Unit</th>
                  <th className="py-2 pr-4 text-emerald-400">Conservative</th>
                  <th className="py-2 pr-4 text-blue-400">Central</th>
                  <th className="py-2 text-red-400">Aggressive</th>
                </tr>
              </thead>
              <tbody>
                {constraints.map(c => (
                  <tr key={c.id} className="border-t border-gray-700">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-gray-100">{c.name}</div>
                      <Badge color="blue">{c.category}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-gray-400">{c.unit}</td>
                    <td className="py-3 pr-4">
                      <div className="font-mono text-emerald-300">{c.conservative?.value || '—'}</div>
                      <div className="text-xs text-gray-500">{c.conservative?.source}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-mono text-blue-300">{c.central?.value || '—'}</div>
                      <div className="text-xs text-gray-500">{c.central?.source}</div>
                    </td>
                    <td className="py-3">
                      <div className="font-mono text-red-300">{c.aggressive?.value || '—'}</div>
                      <div className="text-xs text-gray-500">{c.aggressive?.source}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Card>
            <Textarea
              label="Scenario modelling notes"
              value={s.userNotes}
              onChange={updateNotes}
              placeholder="Record your analysis: which constraints show surpluses or deficits under each scenario? Which scenarios make the claim feasible / infeasible?"
              rows={6}
              disabled={frozen}
            />
          </Card>

          {!frozen && (
            <Alert type="info">
              Step 4 does not lock on its own; it is sealed with the rest of Stage 1 at THE WALL. Proceed to Step 5 when your analysis is complete. Your notes will be included in the export.
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
