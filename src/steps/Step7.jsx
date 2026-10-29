import { useState } from 'react';
import { Card, Button, Input, Textarea, StepHeader, Alert, Badge } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { downloadStep7Template, importStep7 } from '../importEngine';
import { exportStep7CSV } from '../export';

function emptyH(n) {
  return { id: `H${n}`, label: '', description: '', assumptions: '' };
}

export default function Step7({ project, onUpdate }) {
  const s = project.ach.step7;
  const locked = s.locked;
  const cbefLocked = project.cbef.locked;
  const [editing, setEditing] = useState(null);

  const setHypotheses = (hypotheses) => {
    onUpdate({ ...project, ach: { ...project.ach, step7: { ...s, hypotheses } } });
  };

  const add = () => {
    const h = emptyH(s.hypotheses.length + 1);
    setHypotheses([...s.hypotheses, h]);
    setEditing(h.id);
  };

  const update = (id, field, val) => {
    setHypotheses(s.hypotheses.map(h => h.id === id ? { ...h, [field]: val } : h));
  };

  const remove = (id) => {
    setHypotheses(s.hypotheses.filter(h => h.id !== id));
    if (editing === id) setEditing(null);
  };

  const handleLock = () => {
    const now = Date.now();
    onUpdate({
      ...project,
      ach: { ...project.ach, step7: { ...s, locked: true } },
      auditLog: [...project.auditLog, { ts: now, action: 'Step 7 locked', detail: `${s.hypotheses.length} hypotheses` }],
    });
  };

  const allComplete = s.hypotheses.length >= 3 && s.hypotheses.every(h => h.label.trim() && h.description.trim());

  const hasOrthodox = s.hypotheses.some(h =>
    /orthodox|consensus|mainstream|conventional|standard/i.test(h.label + h.description)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <StepHeader number={7} title="Hypothesis Generation" locked={locked} stage={2} />
        <div className="flex items-center gap-2">
          {s.hypotheses.length > 0 && (
            <button
              onClick={() => { try { exportStep7CSV(project); } catch (e) { alert(e.message); } }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-emerald-700/30 border border-emerald-600/60 text-emerald-300 hover:bg-emerald-700/60 hover:border-emerald-500 hover:text-emerald-100 transition-colors"
            >
              <span className="text-base leading-none">↓</span> Export CSV
            </button>
          )}
          {!locked && (
            <ImportPanel
              label="hypotheses"
              onDownloadTemplate={downloadStep7Template}
              onParse={importStep7}
              onConfirm={imported => setHypotheses(imported)}
              preview={d => (
                <ul className="text-xs text-gray-300 space-y-0.5">
                  {d.map((h, i) => <li key={i}><span className="text-violet-400">{h.id}</span> {h.label}</li>)}
                </ul>
              )}
            />
          )}
        </div>
      </div>

      {!cbefLocked && <Alert type="warn">Stage 1 must be locked before generating hypotheses.</Alert>}

      {cbefLocked && (
        <>
          {locked && <Alert type="success">Step 7 locked. {s.hypotheses.length} hypotheses recorded.</Alert>}

          {!locked && (
            <Alert type="info">
              Generate between 3 and 8 competing hypotheses. Include the orthodox/consensus position. Include at least one hypothesis you personally disagree with. Do not review evidence items while generating hypotheses.
            </Alert>
          )}

          <div className="space-y-3">
            {s.hypotheses.map((h, i) => (
              <Card key={h.id} className={editing === h.id ? 'border-violet-600' : ''}>
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <Badge color="purple">{h.id}</Badge>
                      <span className="font-medium text-gray-100">{h.label || <span className="italic text-gray-500">Unlabelled</span>}</span>
                    </div>
                    {h.description && <p className="text-sm text-gray-300 truncate">{h.description}</p>}
                  </div>
                  {!locked && (
                    <div className="flex gap-2 ml-3 shrink-0">
                      <button onClick={() => setEditing(editing === h.id ? null : h.id)} className="text-gray-400 hover:text-white text-sm">
                        {editing === h.id ? 'Done' : 'Edit'}
                      </button>
                      <button onClick={() => remove(h.id)} className="text-red-400 hover:text-red-300 text-sm">✕</button>
                    </div>
                  )}
                </div>

                {editing === h.id && (
                  <div className="mt-4 pt-4 border-t border-gray-700 space-y-3">
                    <Input label="Label (short)" value={h.label} onChange={v => update(h.id, 'label', v)} placeholder="e.g. Orthodox construction hypothesis" required />
                    <Textarea label="Full description" value={h.description} onChange={v => update(h.id, 'description', v)} rows={3} required placeholder="Describe the hypothesis in full…" />
                    <Textarea label="Key assumptions" value={h.assumptions} onChange={v => update(h.id, 'assumptions', v)} rows={2} placeholder="What must be true for this hypothesis to hold?" />
                  </div>
                )}
              </Card>
            ))}
          </div>

          {!locked && (
            <Button onClick={add} variant="secondary">+ Add Hypothesis</Button>
          )}
          {!locked && s.hypotheses.length >= 3 && !hasOrthodox && (
            <Alert type="warn">Have you included the orthodox/consensus position?</Alert>
          )}

          {!locked && s.hypotheses.length > 0 && (
            <Alert type="info">Have you included at least one hypothesis you personally disagree with?</Alert>
          )}

          {!locked && s.hypotheses.length >= 3 && (
            <div className="flex justify-between items-center pt-4 border-t border-gray-700">
              {!allComplete && <p className="text-sm text-amber-400">All hypotheses need a label and description.</p>}
              <div className="ml-auto">
                <Button onClick={handleLock} disabled={!allComplete}>
                  Lock Hypotheses →
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
