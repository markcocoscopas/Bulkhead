import { useState } from 'react';
import { Card, Button, Input, Select, StepHeader, Alert, Textarea, Badge } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { downloadStep5Template, importStep5 } from '../importEngine';
import { exportStep5CSV } from '../export';

const SCENARIOS = [
  { value: 'conservative', label: 'Conservative' },
  { value: 'central', label: 'Central' },
  { value: 'aggressive', label: 'Aggressive' },
];

function emptyBottleneck(constraints) {
  return {
    id: crypto.randomUUID(),
    constraintId: constraints[0]?.id || '',
    deficitMagnitude: '',
    scenario: 'central',
    convergent: false,
    notes: '',
  };
}

export default function Step5({ project, onUpdate }) {
  const s = project.cbef.step5;
  const step3Locked = project.cbef.step3.locked;
  // Stage 1 is sealed at THE WALL, so bottlenecks are read-only from then on.
  const frozen = !!project.cbef.locked;
  const constraints = project.cbef.step2.constraints || [];
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(null);

  const constraintOptions = constraints.map(c => ({ value: c.id, label: c.name }));

  const setBottlenecks = (bottlenecks) => {
    if (frozen) return;
    onUpdate({ ...project, cbef: { ...project.cbef, step5: { ...s, bottlenecks } } });
  };

  const startAdd = () => {
    setDraft(emptyBottleneck(constraints));
    setShowForm(true);
  };

  const saveDraft = () => {
    if (!draft.constraintId || !draft.deficitMagnitude) return;
    const updated = draft.editing
      ? s.bottlenecks.map(b => b.id === draft.id ? draft : b)
      : [...(s.bottlenecks || []), draft];
    setBottlenecks(updated);
    setDraft(null);
    setShowForm(false);
  };

  const removeBottleneck = (id) => setBottlenecks((s.bottlenecks || []).filter(b => b.id !== id));

  const getConstraintName = (id) => constraints.find(c => c.id === id)?.name || id;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={5} title="Bottleneck Identification" locked={frozen} stage={1} />
        <div className="flex items-center gap-2">
          {(s.bottlenecks || []).length > 0 && (
            <button
              onClick={() => { try { exportStep5CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          {!frozen && <ImportPanel
          label="bottlenecks"
          onDownloadTemplate={() => {
            if (!constraints.length) throw new Error('Add constraints in Step 2 before downloading the bottleneck template.');
            downloadStep5Template(constraints);
          }}
          onParse={text => importStep5(text, constraints)}
          onConfirm={imported => setBottlenecks(imported)}
          preview={d => (
            <ul className="text-xs text-gray-300 space-y-0.5">
              {d.slice(0, 5).map((b, i) => (
                <li key={i}>
                  <span className="text-orange-400">{constraints.find(c => c.id === b.constraintId)?.name || b.constraintId}</span>
                  {' '}<span className="text-gray-400">[{b.scenario}]</span>
                  {' '}{b.deficitMagnitude}
                  {b.convergent && <span className="text-red-400 ml-1">[convergent]</span>}
                </li>
              ))}
              {d.length > 5 && <li className="text-gray-500">…and {d.length - 5} more</li>}
            </ul>
          )}
        />}
        </div>
      </div>

      {frozen && <Alert type="success">Step 5 is sealed with the rest of Stage 1 at THE WALL and can no longer be edited.</Alert>}

      {!step3Locked && <Alert type="warn">Complete Steps 3 and 4 before identifying bottlenecks.</Alert>}

      {step3Locked && (
        <>
          <Alert type="info">
            Identify which constraints show deficits (requirements exceed capacity). Note whether failures occur in the Conservative scenario (strongest finding) or only in the Aggressive scenario (weaker). Flag convergent failures — multiple independent constraints failing simultaneously.
          </Alert>

          <Card>
            <Textarea
              label="Bottleneck analysis notes"
              value={s.userNotes}
              onChange={v => onUpdate({ ...project, cbef: { ...project.cbef, step5: { ...s, userNotes: v } } })}
              placeholder="Summarise which constraints are bottlenecks and why…"
              rows={4}
              disabled={frozen}
            />
          </Card>

          <div className="space-y-3">
            {(s.bottlenecks || []).map(b => (
              <Card key={b.id} className="border-l-4 border-orange-600">
                <div className="flex justify-between items-start">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-orange-300">{getConstraintName(b.constraintId)}</span>
                      {b.convergent && <Badge color="red">Convergent</Badge>}
                      <Badge color="amber">{b.scenario}</Badge>
                    </div>
                    <p className="text-sm text-gray-300">Deficit magnitude: <span className="font-mono text-orange-200">{b.deficitMagnitude}</span></p>
                    {b.notes && <p className="text-xs text-gray-400">{b.notes}</p>}
                  </div>
                  {!frozen && (
                    <div className="flex gap-2">
                      <button onClick={() => { setDraft({ ...b, editing: true }); setShowForm(true); }} className="text-gray-400 hover:text-white text-sm">Edit</button>
                      <button onClick={() => removeBottleneck(b.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {!frozen && <Button onClick={startAdd} variant="secondary">+ Add Bottleneck</Button>}

          {!frozen && showForm && draft && (
            <Card className="border border-orange-700">
              <h3 className="font-semibold text-orange-300 mb-4">{draft.editing ? 'Edit Bottleneck' : 'New Bottleneck'}</h3>
              <div className="space-y-3">
                <Select
                  label="Constraint"
                  value={draft.constraintId}
                  onChange={v => setDraft({ ...draft, constraintId: v })}
                  options={constraintOptions}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Deficit magnitude"
                    value={draft.deficitMagnitude}
                    onChange={v => setDraft({ ...draft, deficitMagnitude: v })}
                    placeholder="e.g. −12,000 blocks/year"
                  />
                  <Select
                    label="Scenario where deficit occurs"
                    value={draft.scenario}
                    onChange={v => setDraft({ ...draft, scenario: v })}
                    options={SCENARIOS}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.convergent}
                    onChange={e => setDraft({ ...draft, convergent: e.target.checked })}
                    className="w-4 h-4 accent-red-500"
                  />
                  Convergent failure (multiple independent constraints fail together)
                </label>
                <Input label="Notes (optional)" value={draft.notes || ''} onChange={v => setDraft({ ...draft, notes: v })} placeholder="Additional observations…" />
                <div className="flex gap-3 pt-2">
                  <Button onClick={saveDraft}>Save</Button>
                  <Button variant="ghost" onClick={() => { setShowForm(false); setDraft(null); }}>Cancel</Button>
                </div>
              </div>
            </Card>
          )}

          {!frozen && <Alert type="info">Step 5 does not lock on its own; it is sealed with the rest of Stage 1 at THE WALL. Proceed to Step 6 when your analysis is ready.</Alert>}
        </>
      )}
    </div>
  );
}
